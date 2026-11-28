import { ActivityIndicator, Pressable, Text } from 'react-native'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

interface ButtonProps {
  label: string
  onPress: () => void
  /** `inverted`는 페이지와 반대 색의 채움 — 로그인처럼 화면에 행동이 하나뿐일 때. */
  variant?: 'outline' | 'inverted'
  loading?: boolean
  disabled?: boolean
}

/** 웹의 `shared/ui/Button` 중 이 앱이 아직 쓰는 두 모양만. */
export function Button({ label, onPress, variant = 'outline', loading, disabled }: ButtonProps) {
  // 스피너는 스타일이 아니라 prop으로 색을 받아 Unistyles가 갱신하지 못한다 — 테마를 읽는다.
  const { theme } = useUnistyles()
  const inactive = disabled || loading

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'inverted' ? styles.inverted : styles.outline,
        (pressed || inactive) && styles.dimmed,
      ]}
    >
      {loading && (
        <ActivityIndicator
          color={variant === 'inverted' ? theme.colors.fg.inverted : theme.colors.fg.DEFAULT}
        />
      )}
      <Text style={[styles.label, variant === 'inverted' && styles.invertedLabel]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create((theme) => ({
  base: {
    minHeight: 44,
    paddingHorizontal: theme.space(5),
    borderRadius: theme.radii.field,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.space(2),
  },
  outline: {
    borderWidth: 1,
    borderColor: theme.colors.border.strong,
  },
  inverted: {
    backgroundColor: theme.colors.fg.DEFAULT,
  },
  dimmed: {
    opacity: 0.6,
  },
  label: {
    ...theme.text.bodyStrong,
    color: theme.colors.fg.DEFAULT,
  },
  invertedLabel: {
    color: theme.colors.fg.inverted,
  },
}))
