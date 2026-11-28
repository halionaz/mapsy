import { useEffect } from 'react'
import { AccessibilityInfo, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StyleSheet } from 'react-native-unistyles'

import { errorMessage } from '@mapsy/core/lib'
import { useExchangeState, useSignIn } from '@/auth/signIn'
import { Button } from '@/ui/Button'

/**
 * 로그인 — Google 버튼 하나, 가입 폼 없음 (PRD §3). 웹의 `pages/login`.
 *
 * 세션이 생기면 이 화면은 스스로 떠나지 않는다. 루트 레이아웃의 `Stack.Protected`가 세션을
 * 보고 옷장으로 바꾼다 — 이동이 한 곳에서만 일어난다.
 */
export default function LoginScreen() {
  const insets = useSafeAreaInsets()
  const signIn = useSignIn()
  // 시트 밖으로 들어온 콜백을 교환하는 중이거나 그것이 실패했을 때도 같은 버튼·같은 자리에
  // 보인다 — 사용자에게는 둘 다 "방금 한 로그인"이다.
  const delivered = useExchangeState()
  const pending = signIn.isPending || delivered.exchanging
  // 시트 밖 콜백의 상태는 새 시도마다 비워지므로, 있다면 그쪽이 더 나중 일이다.
  const failure =
    delivered.error ?? (signIn.error ? errorMessage(signIn.error, '로그인에 실패했어요.') : null)

  // `accessibilityRole="alert"`만으로는 어느 플랫폼도 읽어 주지 않는다(iOS는 특성 없음, Android는
  // 역할 이름뿐). 시트가 닫히고 초점이 버튼으로 돌아온 사람은 실패를 듣지 못한다.
  useEffect(() => {
    if (failure != null) AccessibilityInfo.announceForAccessibility(failure)
  }, [failure])

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.center}>
        <Text accessibilityRole="header" style={styles.wordmark}>
          mapsy
        </Text>
        <Text style={styles.tagline}>내가 가진 옷을 한눈에</Text>
      </View>

      <View style={styles.actions}>
        <Button
          variant="inverted"
          label={pending ? '이동 중…' : 'Google로 계속하기'}
          loading={pending}
          onPress={() => signIn.mutate()}
        />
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
  actions: {
    gap: theme.space(3),
    paddingBottom: theme.space(6),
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
