import { useEffect, useState } from 'react'
import { AccessibilityInfo, ActivityIndicator, AppState, View } from 'react-native'
import { focusManager, QueryClientProvider } from '@tanstack/react-query'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import { useAuthListener, useSession } from '@mapsy/core/auth'
import { getSupabase, isSupabaseConfigured } from '@mapsy/core/supabase'
import { useExchangeDeliveredCallback, useForgetOnSignOut } from '@/auth/signIn'
import { queryClient } from '@/lib/queryClient'
import { setupSupabase } from '@/lib/supabase'
import { EmptyState } from '@/ui/EmptyState'

export { ErrorBoundary } from 'expo-router'

// 딥링크로 상세 화면에서 콜드 스타트해도 그 아래에 옷장이 깔린다 — 없으면 뒤로 갈 곳이 없다.
export const unstable_settings = { anchor: 'index' }

setupSupabase()

// 저장된 세션을 읽는 동안 로그인 화면이 한 프레임 비치지 않도록 스플래시를 붙들어 둔다.
void SplashScreen.preventAutoHideAsync()

/**
 * 스플래시를 붙드는 한도. 저장된 토큰이 살아 있으면 세션은 거의 즉시 읽힌다. 만료됐으면
 * auth-js가 먼저 갱신을 서버에 묻는데, 오프라인이면 재시도를 거쳐 25초쯤 걸린다 — 그동안
 * 멈춘 스플래시는 앱이 죽은 것처럼 보인다. 이 시간이 지나면 스피너로 바꾼다.
 */
const SPLASH_LIMIT_MS = 1000

/**
 * 웹의 `refetchOnWindowFocus`를 앱에 잇는다. react-query는 React Native에서 포커스를 모른다.
 *
 * 썸네일은 네 시간짜리 서명 URL이다(`@mapsy/core/storage`). 이게 없으면 백그라운드에 오래
 * 있던 앱이 다시 서명하지 않은 채 돌아와, 캐시에 없는 사진이 전부 깨진다.
 */
focusManager.setEventListener((setFocused) => {
  const subscription = AppState.addEventListener('change', (state) =>
    setFocused(state === 'active'),
  )
  return () => subscription.remove()
})

export default function RootLayout() {
  return (
    // 사진 순서를 끄는 제스처(`item-form/PhotoPicker`)가 이 뿌리 아래에서만 잡힌다.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <SessionSync />
        <RootStack />
      </QueryClientProvider>
    </GestureHandlerRootView>
  )
}

/**
 * 세션 캐시를 최신으로 두는 것 넷 — 인증 이벤트 리스너, 로그아웃 때 남의 것을 치우는 것,
 * 시트 밖으로 들어온 로그인 콜백의 교환, 그리고 토큰 자동 갱신을 앱이 앞에 있을 때만 돌리는
 * 것. 마지막은 Supabase의 React Native 가이드 그대로다. 백그라운드에서는 타이머가 믿을 수 없고,
 * 돌아왔을 때 다시 켜야 만료 직전의 토큰이 갱신된다.
 */
function SessionSync() {
  useAuthListener()
  useForgetOnSignOut()
  useExchangeDeliveredCallback()

  useEffect(() => {
    if (!isSupabaseConfigured()) return
    const { auth } = getSupabase()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void auth.startAutoRefresh()
      else void auth.stopAutoRefresh()
    })
    return () => subscription.remove()
  }, [])

  return null
}

/**
 * 인증 게이트. 세션이 바뀌면 `Stack.Protected`가 화면을 바꾼다 — 로그인하면 옷장으로,
 * 로그아웃하면 로그인으로, 뒤로 가기 기록 없이.
 *
 * 미리보기 모드(`unconfigured`)는 로그인 없이 들어간다. 웹과 같다 — Supabase 프로젝트가
 * 없어도 화면을 둘러볼 수 있어야 한다.
 */
function RootStack() {
  const session = useSession()
  const { theme, rt } = useUnistyles()
  const loading = session.status === 'loading'
  const canEnter = session.status === 'authenticated' || session.status === 'unconfigured'
  const [waitedLong, setWaitedLong] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setWaitedLong(true), SPLASH_LIMIT_MS)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!loading || waitedLong) SplashScreen.hide()
  }, [loading, waitedLong])

  // 스피너가 이 화면으로 바뀌는 것은 보는 사람에게만 보인다.
  const offline = session.status === 'offline'
  useEffect(() => {
    if (offline)
      AccessibilityInfo.announceForAccessibility('서버에 연결하지 못했어요. 로그인은 그대로예요.')
  }, [offline])

  // 처음에는 스피너가 아니라 스플래시를 그대로 둔다 — 대개 거의 즉시 끝나서, 한 프레임
  // 깜빡이는 스피너는 덜컹거림으로 읽힌다. 길어질 때만 스피너다(`SPLASH_LIMIT_MS`).
  if (loading) {
    return waitedLong ? (
      <View style={styles.loading} accessible accessibilityLabel="로그인 정보를 확인하는 중이에요.">
        <ActivityIndicator color={theme.colors.fg.muted} />
      </View>
    ) : null
  }

  // 로그인 화면이 아니다 — 로그아웃되지 않았다. 연결이 돌아와 토큰이 갱신되면 저절로 들어간다.
  // 다시 시도 버튼이 없는 이유는 `useSession`의 `offline`. 스택 밖에 그리는 것은 로딩과 같다 —
  // 들어갈 화면도, 로그인 화면도 아니다.
  if (session.status === 'offline') {
    return (
      <View style={styles.offline}>
        <EmptyState
          title="서버에 연결하지 못했어요"
          description="로그인은 그대로예요. 연결되면 저절로 옷장으로 돌아가요."
        />
      </View>
    )
  }

  const navigationTheme = rt.colorScheme === 'dark' ? DarkTheme : DefaultTheme

  return (
    <ThemeProvider
      value={{
        ...navigationTheme,
        colors: {
          ...navigationTheme.colors,
          primary: theme.colors.accent.text,
          background: theme.colors.bg.DEFAULT,
          card: theme.colors.bg.DEFAULT,
          text: theme.colors.fg.DEFAULT,
          border: theme.colors.border.subtle,
        },
      }}
    >
      {/* 헤더 배경을 페이지와 같은 색으로 못박는다. 비워 두면 iOS 26부터 expo-router가 시스템의 반투명
          유리 막대를 쓰고 화면을 그 밑(상태 표시줄까지)으로 올린다 — `contentInsetAdjustmentBehavior`가
          `automatic`인 스크롤 뷰만 비켜 가고, 옷장의 검색창이나 링크 등록의 웹뷰는 그 밑에 깔린다.
          웹과 같이 헤더와 페이지가 한 면이다. */}
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.colors.bg.DEFAULT },
        }}
      >
        <Stack.Protected guard={canEnter}>
          <Stack.Screen name="index" options={{ title: '내 옷장' }} />
          <Stack.Screen name="settings" options={{ title: '설정', headerBackTitle: '옷장' }} />
          <Stack.Screen name="items/new" options={{ title: '옷 등록', headerBackTitle: '옷장' }} />
          {/* 링크마다 따로 — id가 없거나 같으면 떠 있는 링크 화면의 링크만 바뀌어, 진행 중이던 앞
              링크의 상품이 새 페이지 위에서 폼으로 간다. 링크 없는 공유("찾지 못했어요")도 제 id. */}
          <Stack.Screen
            name="items/import"
            options={{ title: '링크로 등록', headerBackTitle: '취소' }}
            dangerouslySingular={(_name, params) =>
              typeof params.link === 'string' ? params.link : 'no-link'
            }
          />
          {/* 뒤로 가기 라벨을 정하지 않는다 — 옷장에서도, 설정의 처분한 옷에서도 열린다. */}
          <Stack.Screen name="items/[id]/index" options={{ title: '' }} />
          <Stack.Screen
            name="items/[id]/edit"
            options={{ title: '옷 편집', headerBackTitle: '취소' }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!canEnter}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  )
}

const styles = StyleSheet.create((theme) => ({
  offline: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: theme.colors.bg.DEFAULT,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.bg.DEFAULT,
  },
}))
