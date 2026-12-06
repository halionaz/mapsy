import { useRef } from 'react'
import { Pressable, ScrollView, Text, TextInput, View, type TextInputInstance } from 'react-native'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import type { CategoryGroup, CategoryGroupId } from '@mapsy/core/config'
import type { AppliedFilter } from '@mapsy/core/wardrobe-filter'
import { Chip } from '@/ui/Chip'

interface WardrobeControlsProps {
  query: string
  onQueryChange: (query: string) => void
  /** 시트가 소유한 축에서 켜진 것들 — 버튼의 배지와 아래 줄이 쓴다. */
  applied: readonly AppliedFilter[]
  onOpenSheet: () => void
  onRemoveApplied: (applied: AppliedFilter) => void
  /** 이 옷장이 가진 대분류. 둘 미만이면 줄을 그리지 않는다. */
  railGroups: readonly CategoryGroup[]
  activeGroup: CategoryGroupId | null
  onGroupChange: (groupId: CategoryGroupId | null) => void
}

/**
 * 격자 위의 컨트롤 — 웹 옷장의 검색창·필터 버튼·카테고리 칩·적용된 필터 줄(PRD §6.1).
 *
 * 목록 머리가 아니라 목록 위에 고정된다. 화면에 무엇이 있는지를 바꾸는 컨트롤이라, 긴 옷장에서
 * 거기 닿으려고 위로 되돌아가게 하지 않는다.
 */
export function WardrobeControls({
  query,
  onQueryChange,
  applied,
  onOpenSheet,
  onRemoveApplied,
  railGroups,
  activeGroup,
  onGroupChange,
}: WardrobeControlsProps) {
  // 자리표시자 색은 스타일이 아니라 prop이라 Unistyles가 갱신하지 못한다 — 테마를 읽는다.
  const { theme } = useUnistyles()
  const filterCount = applied.length
  const input = useRef<TextInputInstance>(null)

  return (
    <View style={styles.root}>
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <TextInput
            ref={input}
            value={query}
            onChangeText={onQueryChange}
            accessibilityLabel="옷 검색"
            placeholder="이름, 브랜드, 메모, 태그"
            placeholderTextColor={theme.colors.fg.subtle}
            returnKeyType="search"
            autoCorrect={false}
            style={styles.search}
          />
          {/* iOS의 `clearButtonMode`가 아니라 직접 — Android에는 그것이 없고, 키보드를 내린 뒤에도
              지울 수 있어야 한다. */}
          {query !== '' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="검색어 지우기"
              // 지우면 이 버튼이 사라진다 — 스크린 리더의 초점이 갈 곳을 잃지 않게, 그리고 바로 다시
              // 치도록 검색창으로 돌려보낸다(iOS 검색창의 지우기와 같다).
              onPress={() => {
                onQueryChange('')
                input.current?.focus()
              }}
              hitSlop={8}
              style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
            >
              <Text style={styles.clearGlyph}>✕</Text>
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={filterCount > 0 ? `필터 ${filterCount}개 적용됨` : '필터'}
          onPress={onOpenSheet}
          hitSlop={4}
          style={({ pressed }) => [
            styles.filterButton,
            filterCount > 0 && styles.filterButtonOn,
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.filterGlyph, filterCount > 0 && styles.filterGlyphOn]}>필터</Text>
          {filterCount > 0 && <Text style={styles.badge}>{filterCount}</Text>}
        </Pressable>
      </View>

      {/* 하나일 때도 숨긴다. 전부 상의인 옷장에서 전체와 상의는 같은 옷을 고른다. */}
      {railGroups.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.rail}
        >
          <Chip label="전체" on={activeGroup === null} onPress={() => onGroupChange(null)} />
          {railGroups.map((group) => (
            <Chip
              key={group.id}
              label={group.label}
              on={activeGroup === group.id}
              onPress={() => onGroupChange(group.id)}
            />
          ))}
        </ScrollView>
      )}

      {/* 시트가 소유한 축만. 카테고리는 위 칩이 이미 켜진 채로 보여준다. */}
      {filterCount > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.rail}
        >
          {applied.map((entry) => (
            <Chip
              key={entry.key}
              label={entry.label}
              removable
              accessibilityLabel={`${entry.label} 필터 해제`}
              on
              onPress={() => onRemoveApplied(entry)}
            />
          ))}
        </ScrollView>
      )}
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  root: {
    gap: theme.space(2.5),
    paddingTop: theme.space(2),
    paddingBottom: theme.space(3),
  },
  searchRow: {
    flexDirection: 'row',
    gap: theme.space(2),
    paddingHorizontal: theme.space(5),
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: theme.radii.field,
    backgroundColor: theme.colors.bg.subtle,
  },
  search: {
    ...theme.text.body,
    flex: 1,
    minHeight: 44,
    paddingHorizontal: theme.space(3),
    color: theme.colors.fg.DEFAULT,
  },
  clear: {
    paddingHorizontal: theme.space(3),
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  clearGlyph: {
    ...theme.text.caption,
    color: theme.colors.fg.muted,
  },
  filterButton: {
    minHeight: 44,
    paddingHorizontal: theme.space(3),
    borderRadius: theme.radii.field,
    backgroundColor: theme.colors.bg.subtle,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space(1.5),
  },
  filterButtonOn: {
    backgroundColor: theme.colors.fg.DEFAULT,
  },
  filterGlyph: {
    ...theme.text.label,
    color: theme.colors.fg.DEFAULT,
  },
  filterGlyphOn: {
    color: theme.colors.fg.inverted,
  },
  badge: {
    ...theme.text.caption,
    minWidth: 20,
    paddingHorizontal: 5,
    borderRadius: 999,
    overflow: 'hidden',
    textAlign: 'center',
    color: theme.colors.fg.DEFAULT,
    backgroundColor: theme.colors.bg.DEFAULT,
  },
  pressed: {
    opacity: 0.6,
  },
  // 칩이 화면 가장자리와 같은 들여쓰기에서 시작하고, 끝까지 밀면 같은 여백에서 멈춘다.
  rail: {
    gap: theme.space(2),
    paddingHorizontal: theme.space(5),
  },
}))
