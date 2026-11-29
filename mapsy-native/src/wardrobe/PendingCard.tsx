import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import type { PendingUpload } from '@mapsy/core/item'
import { SquarePhoto } from '@/ui/SquarePhoto'

interface PendingCardProps {
  pending: PendingUpload
  onRetry: (tempId: string) => void
  onDiscard: (tempId: string) => void
}

/**
 * 아직 서버에 닿지 않은 등록의 카드 — 웹의 `PendingCard`(PRD §8.5).
 *
 * 기기에서 만든 썸네일이 행이 생길 때까지 대신 선다 — 카드가 회색 상자인 적이 없도록. 실패한
 * 카드만 자란다. 고쳐달라고 말하는 중이고, 이유와 두 행동에 닿을 수 있어야 한다.
 */
export function PendingCard({ pending, onRetry, onDiscard }: PendingCardProps) {
  const { theme } = useUnistyles()
  const failed = pending.state === 'failed'
  const preview = pending.photos[0]?.previewUrl

  return (
    <View
      style={styles.tile}
      accessible={!failed}
      accessibilityLabel={failed ? undefined : `${pending.draft.title}, 저장 중`}
    >
      <SquarePhoto photo={preview ? { url: preview, path: preview } : null} fallback="empty">
        {!failed && (
          <View style={styles.scrim}>
            <ActivityIndicator color={theme.colors.overlay.fg} />
          </View>
        )}
      </SquarePhoto>

      <Text numberOfLines={1} style={styles.title}>
        {pending.draft.title}
      </Text>
      <Text style={failed ? styles.failed : styles.uploading}>
        {failed ? '업로드 실패' : '저장 중'}
      </Text>

      {failed && (
        <View style={styles.repair}>
          {pending.error != null && (
            <Text numberOfLines={3} style={styles.errorDetail}>
              {pending.error}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${pending.draft.title} 다시 올리기`}
            onPress={() => onRetry(pending.tempId)}
            style={({ pressed }) => [styles.action, styles.retry, pressed && styles.pressed]}
          >
            <Text style={styles.actionLabel}>재시도</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${pending.draft.title} 버리기`}
            onPress={() => onDiscard(pending.tempId)}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <Text style={styles.actionLabelMuted}>버리기</Text>
          </Pressable>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  tile: {
    gap: theme.space(2),
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.overlay.scrim,
  },
  title: {
    ...theme.text.caption,
    color: theme.colors.fg.DEFAULT,
  },
  uploading: {
    ...theme.text.caption,
    color: theme.colors.fg.subtle,
  },
  failed: {
    ...theme.text.caption,
    color: theme.colors.danger.DEFAULT,
  },
  repair: {
    gap: theme.space(1.5),
  },
  errorDetail: {
    ...theme.text.caption,
    color: theme.colors.fg.muted,
  },
  action: {
    minHeight: 32,
    borderRadius: theme.radii.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retry: {
    borderWidth: 1,
    borderColor: theme.colors.border.strong,
  },
  actionLabel: {
    ...theme.text.caption,
    color: theme.colors.fg.DEFAULT,
  },
  actionLabelMuted: {
    ...theme.text.caption,
    color: theme.colors.fg.muted,
  },
  pressed: {
    opacity: 0.6,
  },
}))
