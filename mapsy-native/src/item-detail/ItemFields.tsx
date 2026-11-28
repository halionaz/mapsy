import { Text, View } from 'react-native'
import { StyleSheet } from 'react-native-unistyles'

import { categoryLabel, colorLabel, seasonLabel } from '@mapsy/core/config'
import type { WardrobeItem } from '@mapsy/core/item'
import { formatDate, formatDayAgo, formatPrice } from '@mapsy/core/lib'
import type { Worn } from '@mapsy/core/wear'
import { ColorDot } from '@/ui/ColorDot'

type DetailItem = Worn<WardrobeItem>

/**
 * 옷의 정보 목록 — 입력된 필드만 그린다(PRD §6.3).
 *
 * 웹은 빈 필드도 `—`로 모두 그린다. 그쪽에는 편집 버튼이 바로 옆에 있어 빈칸이 채우러 가는
 * 길이지만, 이 앱에는 아직 편집이 없어 빈칸은 갈 데 없는 줄이다.
 *
 * `null`을 돌려주는 필드가 빠진다. `착용`만은 비는 일이 없다 — 기록이 없는 옷도 하나의
 * 답이다(PRD §6.5).
 */
const FIELDS: { label: string; value: (item: DetailItem, today: string) => React.ReactNode }[] = [
  { label: '카테고리', value: (item) => categoryLabel(item.categoryId) },
  {
    label: '착용',
    value: (item, today) => {
      if (item.lastWornOn === null) return '아직 기록이 없어요'
      // 보간이 아니라 연결 — `${null}`은 진짜 개수 옆에 "null"이라는 단어를 그린다.
      const ago = formatDayAgo(item.lastWornOn, today)
      return ago ? `${ago} · 총 ${item.wearCount}번` : `총 ${item.wearCount}번`
    },
  },
  {
    label: '색상',
    value: (item) =>
      item.colors.length > 0 ? (
        <View style={styles.colorList}>
          {item.colors.map((color) => (
            <View key={color} style={styles.colorItem}>
              <ColorDot color={color} size="md" />
              <Text style={styles.value}>{colorLabel(color)}</Text>
            </View>
          ))}
        </View>
      ) : null,
  },
  { label: '브랜드', value: (item) => item.brand },
  { label: '사이즈', value: (item) => item.size },
  { label: '핏', value: (item) => item.fit },
  {
    label: '계절',
    value: (item) => (item.seasons.length ? item.seasons.map(seasonLabel).join(' · ') : null),
  },
  { label: '가격', value: (item) => formatPrice(item.price) },
  { label: '구매일', value: (item) => formatDate(item.purchasedAt) },
  { label: '구매처', value: (item) => item.purchasePlace },
  {
    label: '태그',
    value: (item) => (item.tags.length ? item.tags.map((tag) => `#${tag}`).join(' ') : null),
  },
  { label: '메모', value: (item) => item.memo },
]

export function ItemFields({ item, today }: { item: DetailItem; today: string }) {
  const filled = FIELDS.map((field) => ({ label: field.label, value: field.value(item, today) }))
    // 빈 문자열도 빈칸이다. DB는 `''`를 막지 않는다.
    .filter((field) => field.value != null && field.value !== '')

  return (
    <View style={styles.list}>
      {filled.map((field) => (
        <View key={field.label} style={styles.row}>
          <Text style={styles.label}>{field.label}</Text>
          <View style={styles.valueCell}>
            {typeof field.value === 'string' ? (
              <Text style={styles.value}>{field.value}</Text>
            ) : (
              field.value
            )}
          </View>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  list: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border.subtle,
  },
  row: {
    flexDirection: 'row',
    gap: theme.space(4),
    paddingVertical: theme.space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border.subtle,
  },
  label: {
    ...theme.text.label,
    width: 64,
    color: theme.colors.fg.muted,
  },
  valueCell: {
    flex: 1,
  },
  value: {
    ...theme.text.body,
    color: theme.colors.fg.DEFAULT,
  },
  colorList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.space(3),
  },
  colorItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space(1.5),
  },
}))
