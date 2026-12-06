import { Pressable, Text } from 'react-native'
import { StyleSheet } from 'react-native-unistyles'

interface ChipProps {
  label: string
  /** 켜져 있는지 — 채움으로 보이고 "선택됨"으로 읽힌다. */
  on: boolean
  onPress: () => void
  disabled?: boolean
  /** 라벨 앞의 그림(색 점). 장식이라 읽지 않는다. */
  icon?: React.ReactNode
  /**
   * 누르면 사라지는 칩(적용된 필터). 뒤에 ✕를 그리고 "선택됨"을 싣지 않는다 — 켜고 끄는 것이
   * 아니라 지우는 동작이라, 뜻은 `accessibilityLabel`이 말한다.
   */
  removable?: boolean
  accessibilityLabel?: string
}

/** 알약 모양 토글 하나 — 웹의 `chipStyle`. */
export function Chip({
  label,
  on,
  onPress,
  disabled,
  icon,
  removable,
  accessibilityLabel,
}: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: removable ? undefined : on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        on && styles.chipOn,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      {icon}
      <Text style={[styles.label, on && styles.labelOn]}>{label}</Text>
      {removable && <Text style={[styles.label, on && styles.labelOn]}>✕</Text>}
    </Pressable>
  )
}

const styles = StyleSheet.create((theme) => ({
  chip: {
    minHeight: 36,
    paddingHorizontal: theme.space(3),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border.strong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space(1.5),
  },
  chipOn: {
    borderColor: theme.colors.fg.DEFAULT,
    backgroundColor: theme.colors.fg.DEFAULT,
  },
  label: {
    ...theme.text.caption,
    color: theme.colors.fg.DEFAULT,
  },
  labelOn: {
    color: theme.colors.fg.inverted,
  },
  dimmed: {
    opacity: 0.5,
  },
}))
