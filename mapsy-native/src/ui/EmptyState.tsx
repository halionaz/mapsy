import { Text, View } from 'react-native'
import { StyleSheet } from 'react-native-unistyles'

interface EmptyStateProps {
  title: string
  description?: string
  tone?: 'neutral' | 'danger'
  action?: React.ReactNode
}

/** 화면에 보여줄 목록이 없을 때 — 빈 옷장, 불러오지 못한 옷장, 없는 옷. */
export function EmptyState({ title, description, tone = 'neutral', action }: EmptyStateProps) {
  return (
    <View style={styles.root}>
      <Text accessibilityRole="header" style={[styles.title, tone === 'danger' && styles.danger]}>
        {title}
      </Text>
      {description != null && <Text style={styles.description}>{description}</Text>}
      {action}
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  root: {
    alignItems: 'center',
    gap: theme.space(3),
    paddingHorizontal: theme.space(8),
    paddingVertical: theme.space(16),
  },
  title: {
    ...theme.text.heading,
    color: theme.colors.fg.DEFAULT,
    textAlign: 'center',
  },
  danger: {
    color: theme.colors.danger.DEFAULT,
  },
  description: {
    ...theme.text.body,
    color: theme.colors.fg.muted,
    textAlign: 'center',
  },
}))
