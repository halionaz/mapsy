import { useEffect, useState } from 'react'
import { AccessibilityInfo, Platform, Text, useWindowDimensions, View } from 'react-native'
import * as AppleAuthentication from 'expo-apple-authentication'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import { errorMessage } from '@mapsy/core/lib'
import { useAppleSignIn, useExchangeState, useSignIn } from '@/auth/signIn'
import { Button } from '@/ui/Button'

/**
 * 로그인 — 가입 폼 없이 버튼만 (PRD §3). 웹의 `pages/login`. iOS에는 Apple로 로그인이 함께 있다
 * (App Review 4.8 — 이메일을 숨길 수 있는 로그인). Android와 웹은 Google 하나다.
 *
 * 세션이 생기면 이 화면은 스스로 떠나지 않는다. 루트 레이아웃의 `Stack.Protected`가 세션을
 * 보고 옷장으로 바꾼다 — 이동이 한 곳에서만 일어난다.
 */
export default function LoginScreen() {
  const insets = useSafeAreaInsets()
  const { rt, theme } = useUnistyles()
  // Google 버튼(`Button`)은 최소 44에서 글자 크기를 따라 자란다. Apple 버튼은 높이를 직접 받아야
  // 하므로 같은 식으로 맞춘다 — HIG: 다른 로그인 버튼보다 작으면 안 된다. 2는 Button의 위아래 테두리.
  // 배율은 RN이 글자에 곱하는 것과 같은 `fontScale`이다. Unistyles의 `rt.fontScale`은 다른 표를 써
  // 큰 글자에서 작게 나온다.
  const { fontScale } = useWindowDimensions()
  const appleHeight = Math.max(44, Math.round(theme.text.bodyStrong.lineHeight * fontScale) + 2)
  const signIn = useSignIn()
  const appleSignIn = useAppleSignIn()
  // 시트 밖으로 들어온 콜백을 교환하는 중이거나 그것이 실패했을 때도 같은 버튼·같은 자리에
  // 보인다 — 사용자에게는 둘 다 "방금 한 로그인"이다.
  const delivered = useExchangeState()
  const pending = signIn.isPending || delivered.exchanging
  // 하나가 진행 중이면 다른 하나는 기다린다 — 두 로그인이 엇갈려 끝나면 나중 것이 세션을 덮는다.
  const busy = pending || appleSignIn.isPending
  // 시트 밖 콜백의 상태는 Google·Apple 어느 시도든 시작할 때 비워지므로, 있다면 그쪽이 더 나중 일이다.
  // 버튼 둘의 실패는 마지막으로 누른 것만 남도록 시작할 때 다른 쪽을 비운다(아래 `onPress`).
  const failure =
    delivered.error ??
    (signIn.error ? errorMessage(signIn.error, '로그인에 실패했어요.') : null) ??
    (appleSignIn.error ? errorMessage(appleSignIn.error, '로그인에 실패했어요.') : null)

  // `accessibilityRole="alert"`만으로는 어느 플랫폼도 읽어 주지 않는다(iOS는 특성 없음, Android는
  // 역할 이름뿐). 시트가 닫히고 초점이 버튼으로 돌아온 사람은 실패를 듣지 못한다.
  useEffect(() => {
    if (failure != null) AccessibilityInfo.announceForAccessibility(failure)
  }, [failure])

  // Apple 시트가 닫히고 세션을 만드는 동안. 시트가 떠 있는 동안은 시트가 말하므로 그때부터만 —
  // 누르는 순간부터 말하면 시트의 첫 안내에 묻히고, 시트를 그냥 닫는 사람에게는 틀린 말이다.
  // 아래 문구의 `accessibilityLiveRegion`은 Android만 읽는다.
  const [appleExchanging, setAppleExchanging] = useState(false)
  useEffect(() => {
    if (appleExchanging) AccessibilityInfo.announceForAccessibility('Apple로 로그인하는 중이에요.')
  }, [appleExchanging])

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.center}>
        <Text accessibilityRole="header" style={styles.wordmark}>
          mapsy
        </Text>
        <Text style={styles.tagline}>내가 가진 옷을 한눈에</Text>
      </View>

      <View style={styles.actions}>
        {Platform.OS === 'ios' && (
          // Apple이 그리는 버튼이다 — 색·글자·모양을 앱이 바꾸면 심사에서 거절된다(HIG). 고를 수 있는
          // 것은 스타일(검정·흰색)과 모서리뿐이라, 페이지와 반대 색으로 Google 버튼과 맞춘다. 끌 수
          // 있는 prop이 없어 진행 중에는 감싼 뷰가 터치를 받지 않는다. 화면 읽기에서는 숨기지 않는다 —
          // 시트가 닫히면 VoiceOver가 이 버튼으로 초점을 돌려보낸다.
          <View pointerEvents={busy ? 'none' : 'auto'}>
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={
                rt.colorScheme === 'dark'
                  ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                  : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
              }
              cornerRadius={theme.radii.field}
              style={[{ height: appleHeight }, busy && styles.dimmed]}
              onPress={() => {
                // 감싼 뷰의 `pointerEvents`가 막지만, 화면 읽기의 두 번 탭이 그 길을 거치는지는 확인하지
                // 못했다 — 한 번 더 막는다.
                if (busy) return
                signIn.reset()
                appleSignIn.mutate(() => setAppleExchanging(true), {
                  onSettled: () => setAppleExchanging(false),
                })
              }}
            />
          </View>
        )}
        <Button
          variant="inverted"
          label={pending ? '이동 중…' : 'Google로 계속하기'}
          loading={pending}
          disabled={appleSignIn.isPending}
          onPress={() => {
            appleSignIn.reset()
            signIn.mutate()
          }}
        />
        {/* Apple 시트가 닫힌 뒤 세션을 만드는 동안. Google 버튼은 스스로 "이동 중…"을 말한다. */}
        {appleExchanging && (
          <Text accessibilityLiveRegion="polite" style={styles.progress}>
            Apple로 로그인하는 중…
          </Text>
        )}
        {failure != null && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            {failure}
          </Text>
        )}
        <Text style={styles.footnote}>계속하면 옷장 데이터가 이 계정에 저장돼요</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    paddingHorizontal: theme.space(6),
    backgroundColor: theme.colors.bg.DEFAULT,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.space(2),
  },
  wordmark: {
    ...theme.text.display,
    // 웹과 같은 48px. 웹은 브랜드 주황 그라데이션으로 칠하는데, React Native의 글자에는
    // 그라데이션이 없어 그 가운데 색 하나로 칠한다.
    fontSize: 48,
    lineHeight: 55,
    letterSpacing: 48 * -0.035,
    color: theme.colors.accent.DEFAULT,
  },
  tagline: {
    ...theme.text.body,
    color: theme.colors.fg.muted,
  },
  dimmed: {
    opacity: 0.6,
  },
  actions: {
    gap: theme.space(3),
    paddingBottom: theme.space(6),
  },
  progress: {
    ...theme.text.caption,
    color: theme.colors.fg.muted,
    textAlign: 'center',
  },
  error: {
    ...theme.text.caption,
    color: theme.colors.danger.DEFAULT,
    textAlign: 'center',
  },
  footnote: {
    ...theme.text.caption,
    color: theme.colors.fg.subtle,
    textAlign: 'center',
  },
}))
