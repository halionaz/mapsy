import { Pressable, Text, View } from 'react-native'
import { StyleSheet } from 'react-native-unistyles'

interface ChipGroupProps<T extends string> {
  label: string
  options: readonly { value: T; label: string }[]
  selected: readonly T[]
  onChange: (next: T[]) => void
  /** 여러 개를 고를 수 있는지. 아니면 다시 누르면 풀리는 하나짜리. */
  multiple?: boolean
  /** `multiple`일 때 고를 수 있는 최대 수. 다 차면 고르지 않은 칩이 잠긴다. */
  max?: number
}

/**
 * 칩으로 고르기 — 웹의 `shared/ui/ChipGroup`.
 *
 * 칩마다 "선택됨"을 상태로 싣는다. 다 차서 잠긴 칩은 비활성으로 읽힌다 — 눌러도 아무 일이 없는
 * 이유를 말해 줘야 한다.
 */
export function ChipGroup<T extends string>({
  label,
  options,
  selected,
  onChange,
  multiple,
  max,
}: ChipGroupProps<T>) {
  const full = multiple && max != null && selected.length >= max

  function toggle(value: T) {
    const on = selected.includes(value)
    if (!multiple) onChange(on ? [] : [value])
    else if (on) onChange(selected.filter((v) => v !== value))
    else if (!full) onChange([...selected, value])
  }

  return (
    <View style={styles.group}>
      <Text style={styles.label} accessibilityRole="header">
        {label}
        {multiple && max != null && <Text style={styles.count}> 최대 {max}개</Text>}
      </Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const on = selected.includes(option.value)
          const locked = !on && full
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={option.label}
              accessibilityState={{ selected: on, disabled: locked }}
              disabled={locked}
              onPress={() => toggle(option.value)}
              style={({ pressed }) => [
                styles.chip,
                on && styles.chipOn,
                (pressed || locked) && styles.dimmed,
              ]}
            >
              <Text style={[styles.chipLabel, on && styles.chipLabelOn]}>{option.label}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  group: {
    gap: theme.space(2),
  },
  label: {
    ...theme.text.label,
    color: theme.colors.fg.DEFAULT,
  },
  count: {
    ...theme.text.caption,
    color: theme.colors.fg.subtle,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.space(2),
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: theme.space(3),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border.strong,
    justifyContent: 'center',
  },
  chipOn: {
    borderColor: theme.colors.fg.DEFAULT,
    backgroundColor: theme.colors.fg.DEFAULT,
  },
  chipLabel: {
    ...theme.text.caption,
    color: theme.colors.fg.DEFAULT,
  },
  chipLabelOn: {
    color: theme.colors.fg.inverted,
  },
  dimmed: {
    opacity: 0.5,
  },
}))
