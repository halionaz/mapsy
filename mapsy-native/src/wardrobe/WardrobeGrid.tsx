import { useMemo } from 'react'
import { Text, View } from 'react-native'
import { FlashList } from '@shopify/flash-list'
import { StyleSheet } from 'react-native-unistyles'

import type { PendingUpload, WardrobeItem, WardrobeSection } from '@mapsy/core/item'
import { formatDayAgo } from '@mapsy/core/lib'
import type { Worn } from '@mapsy/core/wear'
import { ItemCard } from './ItemCard'
import { PendingCard } from './PendingCard'

const COLUMNS = 3

/**
 * 구획을 FlashList가 걷는 한 줄로 편다. 제목은 세 칸을 다 차지하는 행이다.
 *
 * `SectionList`가 아니라 이것인 것은 격자와 재활용을 함께 원해서다 — FlashList는 칸 수와
 * 항목별 `span`을 알고, 셀을 타입별 풀에서 재활용한다.
 */
type Row =
  | { type: 'heading'; key: string; label: string; count: number }
  | { type: 'pending'; key: string; pending: PendingUpload }
  | { type: 'item'; key: string; item: Worn<WardrobeItem> }

interface WardrobeGridProps {
  /** 이미 걸러지고 나뉜 것 — core의 `groupSections`. */
  sections: WardrobeSection<Worn<WardrobeItem>>[]
  /** 올라가는 중이거나 실패한 등록 — 맨 앞에, 구획 밖에. 어느 갈래에 들지는 행이 생겨야 정해진다. */
  pending: readonly PendingUpload[]
  onRetry: (tempId: string) => void
  onDiscard: (tempId: string) => void
  /** 카테고리 제목을 그릴지. 이름 붙일 구획이 하나뿐이면 false. */
  sectioned: boolean
  /** 카드의 "마지막으로 입은 때" 줄을 위한 오늘. */
  today: string
  /** 목록 위에 붙는 것 — 낡음 배너. */
  header?: React.ReactElement | null
  refreshing: boolean
  onRefresh: () => void
  /** 착용 기록을 고르는 중이면 고른 옷, 아니면 null — 카드가 링크인지 토글인지가 여기 달렸다. */
  selectedIds: Set<string> | null
  onToggleItem: (itemId: string) => void
  /** 아래에 떠 있는 줄이 가리는 높이(홈 인디케이터 영역 포함). 마지막 줄이 그 밑에 숨지 않게 내린다. */
  bottomInset: number
}

export function WardrobeGrid({
  sections,
  pending,
  onRetry,
  onDiscard,
  sectioned,
  today,
  header,
  refreshing,
  onRefresh,
  selectedIds,
  onToggleItem,
  bottomInset,
}: WardrobeGridProps) {
  const rows = useMemo(
    () => [
      ...pending.map((entry): Row => ({ type: 'pending', key: entry.tempId, pending: entry })),
      ...sections.flatMap((section): Row[] => [
        ...(sectioned
          ? [
              {
                type: 'heading' as const,
                key: `heading-${section.group.id}`,
                label: section.group.label,
                count: section.items.length,
              },
            ]
          : []),
        ...section.items.map((item) => ({ type: 'item' as const, key: item.id, item })),
      ]),
    ],
    [pending, sections, sectioned],
  )

  return (
    <FlashList
      data={rows}
      numColumns={COLUMNS}
      keyExtractor={(row) => row.key}
      getItemType={(row) => row.type}
      overrideItemLayout={(layout, row) => {
        if (row.type === 'heading') layout.span = COLUMNS
      }}
      // 셀이 읽는 것 중 `rows` 밖의 것. 빠지면 FlashList가 셀을 다시 그리지 않아 체크가 안 바뀐다.
      extraData={{ today, selectedIds }}
      ListHeaderComponent={header}
      contentContainerStyle={[styles.content, bottomInset > 0 && { paddingBottom: bottomInset }]}
      // 홈 인디케이터 영역은 `bottomInset`에 이미 들어 있다. iOS가 또 비우면 여백이 두 번이 된다.
      contentInsetAdjustmentBehavior="never"
      // 검색창의 키보드는 목록을 끌면 내려가고, 떠 있는 동안에도 카드는 한 번에 눌린다.
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      refreshing={refreshing}
      onRefresh={onRefresh}
      renderItem={({ item: row }) =>
        row.type === 'heading' ? (
          <Text accessibilityRole="header" style={styles.heading}>
            {row.label}
            <Text style={styles.headingCount}> {row.count}</Text>
          </Text>
        ) : row.type === 'pending' ? (
          <View style={styles.cell}>
            <PendingCard pending={row.pending} onRetry={onRetry} onDiscard={onDiscard} />
          </View>
        ) : (
          <View style={styles.cell}>
            <ItemCard
              item={row.item}
              wornLabel={row.item.lastWornOn ? formatDayAgo(row.item.lastWornOn, today) : null}
              selection={
                selectedIds
                  ? {
                      selected: selectedIds.has(row.item.id),
                      onToggle: () => onToggleItem(row.item.id),
                    }
                  : undefined
              }
            />
          </View>
        )
      }
    />
  )
}

/**
 * 칸 사이 12px, 화면 가장자리 20px — 웹의 `gap: '3'`·`px: '5'`.
 *
 * FlashList의 칸은 폭을 똑같이 나누고 간격 prop이 없어서, 셀마다 양옆 6px을 두르고 목록이
 * 그만큼 덜 들여 쓴다. 셀의 패딩이 모두 같으므로 칸의 폭도, 카드의 높이도 모두 같다.
 */
const CELL_GUTTER = 6

const styles = StyleSheet.create((theme) => ({
  // 아래 여백은 떠 있는 줄이 없을 때의 것. 있으면 `bottomInset`이 대신한다.
  content: {
    paddingHorizontal: theme.space(5) - CELL_GUTTER,
    paddingBottom: theme.space(8),
  },
  cell: {
    paddingHorizontal: CELL_GUTTER,
    paddingBottom: theme.space(4),
  },
  heading: {
    ...theme.text.heading,
    color: theme.colors.fg.DEFAULT,
    paddingHorizontal: CELL_GUTTER,
    paddingTop: theme.space(4),
    paddingBottom: theme.space(3),
  },
  headingCount: {
    color: theme.colors.fg.subtle,
  },
}))
