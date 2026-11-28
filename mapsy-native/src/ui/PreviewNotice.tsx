import { Text, View } from 'react-native'
import { StyleSheet } from 'react-native-unistyles'

/**
 * Supabase 환경변수가 없을 때 — 미리보기 모드. 웹의 `PreviewBanner`와 같은 이유로 있다.
 * 그 상태에서도 화면을 둘러볼 수 있고, 이것이 그 화면이 로그인된 상태로 오해되는 것을 막는다.
 */
export function PreviewNotice() {
  return (
    <View style={styles.root}>
      <Text style={styles.text}>
        Supabase 미설정 — 미리보기 모드. mapsy-native/.env.example을 .env.local로 복사해 채워주세요.
      </Text>
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  root: {
    marginHorizontal: theme.space(5),
    marginBottom: theme.space(3),
    paddingHorizontal: theme.space(3),
    paddingVertical: theme.space(2),
    borderRadius: theme.radii.field,
    backgroundColor: theme.colors.accent.subtle,
  },
  text: {
    ...theme.text.caption,
    color: theme.colors.accent.text,
  },
}))
