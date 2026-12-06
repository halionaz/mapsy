import { Text, View } from 'react-native'
import { StyleSheet } from 'react-native-unistyles'

import { Chip } from './Chip'

interface ChipGroupProps<T extends string> {
  label: string
  /** `icon`은 라벨 앞의 그림(색 점). */
  options: readonly { value: T; label: string; icon?: React.ReactNode }[]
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
          return (
            <Chip
              key={option.value}
              label={option.label}
              icon={option.icon}
              on={on}
              disabled={!on && full}
              onPress={() => toggle(option.value)}
            />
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
}))
