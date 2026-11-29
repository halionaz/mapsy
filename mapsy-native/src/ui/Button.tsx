import { ActivityIndicator, Pressable, Text } from 'react-native'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

type Variant = 'solid' | 'surface' | 'outline' | 'inverted' | 'danger'

interface ButtonProps {
  label: string
  onPress: () => void
  /**
   * 웹의 `shared/ui/Button`과 같은 이름. `solid`는 강조색 채움, `surface`는 떠 있는 면,
   * `inverted`는 페이지와 반대 색의 채움(로그인처럼 화면에 행동이 하나뿐일 때), `danger`는
   * 빨간 글자.
   */
  variant?: Variant
  /** 앞에 붙는 글리프 — 아이콘 라이브러리 없이 글자 하나로(✓ ✕ ★). */
  glyph?: string
  loading?: boolean
  disabled?: boolean
  /**
   * 켜고 끄는 버튼의 지금 상태. 라벨은 그대로 두고 상태로 말한다 — "오늘 입었어요"가 제목이면서
   * 버튼이면 채움색에 따라 같은 말이 두 뜻이 된다(웹의 `aria-pressed`).
   */
  selected?: boolean
  /** 줄의 나머지를 가져간다. */
  full?: boolean
  accessibilityLabel?: string
}

export function Button({
  label,
  onPress,
  variant = 'outline',
  glyph,
  loading,
  disabled,
  selected,
  full,
  accessibilityLabel,
}: ButtonProps) {
  // 스피너는 스타일이 아니라 prop으로 색을 받아 Unistyles가 갱신하지 못한다 — 테마를 읽는다.
  const { theme } = useUnistyles()
  const inactive = disabled || loading
  const ink = {
    solid: theme.colors.accent.fg,
    surface: theme.colors.fg.DEFAULT,
    outline: theme.colors.fg.DEFAULT,
    inverted: theme.colors.fg.inverted,
    danger: theme.colors.danger.DEFAULT,
  }[variant]

  return (
    <Pressable
      accessibilityRole="button"
      // 글리프는 그림이다 — 이름에 넣으면 "체크 표시, 오늘 입었어요"로 읽힌다.
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading, selected }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        full && styles.full,
        (pressed || inactive) && styles.dimmed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={ink} />
      ) : (
        glyph != null && <Text style={[styles.label, { color: ink }]}>{glyph}</Text>
      )}
      <Text numberOfLines={1} style={[styles.label, { color: ink }]}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create((theme) => ({
  base: {
    minHeight: 44,
    paddingHorizontal: theme.space(5),
    borderRadius: theme.radii.field,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.space(2),
  },
  solid: {
    backgroundColor: theme.colors.accent.DEFAULT,
  },
  surface: {
    backgroundColor: theme.colors.bg.elevated,
    borderColor: theme.colors.border.strong,
  },
  outline: {
    borderColor: theme.colors.border.strong,
  },
  inverted: {
    backgroundColor: theme.colors.fg.DEFAULT,
  },
  danger: {},
  full: {
    flexGrow: 1,
    flexShrink: 1,
  },
  dimmed: {
    opacity: 0.6,
  },
  label: {
    ...theme.text.bodyStrong,
  },
}))
