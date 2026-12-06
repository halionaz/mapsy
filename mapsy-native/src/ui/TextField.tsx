import { Text, TextInput, View, type TextInputProps } from 'react-native'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

interface TextFieldProps extends Pick<
  TextInputProps,
  | 'value'
  | 'onChangeText'
  | 'maxLength'
  | 'placeholder'
  | 'keyboardType'
  | 'multiline'
  | 'autoCapitalize'
  | 'autoCorrect'
> {
  label: string
  /** 라벨 옆의 작은 말 — "원 단위", "쉼표로 구분". */
  hint?: string
  required?: boolean
  /** 있으면 칸을 빨갛게 두르고 아래에 적는다. */
  error?: string | null
}

/**
 * 라벨이 붙은 입력칸 — 웹의 `shared/ui/Field` + `inputStyle`.
 *
 * 라벨을 입력칸의 접근성 이름으로 싣는다. 화면에 보이는 라벨 `Text`는 따로 읽히지 않게 숨긴다 —
 * 둘 다 읽히면 같은 말을 두 번 듣는다.
 */
export function TextField({ label, hint, required, error, ...input }: TextFieldProps) {
  // 플레이스홀더 색은 prop이라 Unistyles가 갱신하지 못한다 — 테마를 읽는다.
  const { theme } = useUnistyles()

  return (
    <View style={styles.field}>
      <View
        style={styles.labelRow}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Text style={styles.label}>
          {label}
          {required && <Text style={styles.required}> *</Text>}
        </Text>
        {hint != null && <Text style={styles.hint}>{hint}</Text>}
      </View>
      <TextInput
        {...input}
        accessibilityLabel={[label, required && '필수', hint].filter(Boolean).join(', ')}
        accessibilityHint={error ?? undefined}
        placeholderTextColor={theme.colors.fg.subtle}
        style={[styles.input, input.multiline && styles.multiline, error != null && styles.invalid]}
      />
      {error != null && <Text style={styles.error}>{error}</Text>}
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  field: {
    gap: theme.space(2),
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: theme.space(2),
  },
  label: {
    ...theme.text.label,
    color: theme.colors.fg.DEFAULT,
  },
  required: {
    color: theme.colors.danger.DEFAULT,
  },
  hint: {
    ...theme.text.caption,
    color: theme.colors.fg.subtle,
  },
  input: {
    ...theme.text.body,
    minHeight: 44,
    paddingHorizontal: theme.space(3),
    paddingVertical: theme.space(2.5),
    borderRadius: theme.radii.field,
    borderWidth: 1,
    borderColor: 'transparent',
    color: theme.colors.fg.DEFAULT,
    backgroundColor: theme.colors.bg.subtle,
  },
  multiline: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  invalid: {
    borderColor: theme.colors.danger.DEFAULT,
  },
  error: {
    ...theme.text.caption,
    color: theme.colors.danger.DEFAULT,
  },
}))
