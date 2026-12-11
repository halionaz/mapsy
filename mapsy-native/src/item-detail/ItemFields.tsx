import { Pressable, Text, View } from 'react-native'
import * as WebBrowser from 'expo-web-browser'
import { StyleSheet } from 'react-native-unistyles'

import { categoryLabel, colorLabel, seasonLabel } from '@mapsy/core/config'
import type { WardrobeItem } from '@mapsy/core/item'
import { formatDate, formatDayAgo, formatPrice } from '@mapsy/core/lib'
import type { Worn } from '@mapsy/core/wear'
import { pageHost } from '@/product-import/shareLink'
import { ColorDot } from '@/ui/ColorDot'

type DetailItem = Worn<WardrobeItem>

/**
 * 옷의 정보 목록 — 웹과 같이 빈 필드도 `—`로 모두 그린다(PRD §6.3).
 *
 * 채워진 것만 그리면 같은 앱이 짧은 토막과 꽉 찬 시트라는 두 화면이 되고, 필드가 비어 있는
 * 것인지 이 앱이 기록하지 않는 것인지 말해주는 것이 없다. 빈칸은 바로 위 `편집`이 채우러 가는
 * 길이다.
 *
 * `착용`만은 비는 일이 없다 — 기록이 없는 옷도 하나의 답이다(PRD §6.5).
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
  {
    label: '구매처',
    // 링크로 등록한 옷은 구매처가 그 상품 페이지로 가는 링크다. 편집 폼에 링크 칸이 없어 따로 줄을
    // 두지 않는다 — 대부분의 옷에서 채울 길 없는 `—` 줄이 된다.
    value: (item) =>
      item.sourceUrl ? (
        <SourceLink url={item.sourceUrl} label={item.purchasePlace ?? pageHost(item.sourceUrl)} />
      ) : (
        item.purchasePlace
      ),
  },
  {
    label: '태그',
    value: (item) => (item.tags.length ? item.tags.map((tag) => `#${tag}`).join(' ') : null),
  },
  { label: '메모', value: (item) => item.memo },
]

function SourceLink({ url, label }: { url: string; label: string | null }) {
  return (
    <Pressable
      accessibilityRole="link"
      // 화살표는 보이기만 한다 — 낭독기가 "북동쪽 화살표"까지 읽지 않게.
      accessibilityLabel={label ?? '상품 페이지'}
      accessibilityHint="상품 페이지를 열어요"
      hitSlop={8}
      onPress={() => void WebBrowser.openBrowserAsync(url)}
    >
      <Text style={[styles.value, styles.link]}>{`${label ?? '상품 페이지'} ↗`}</Text>
    </Pressable>
  )
}

export function ItemFields({ item, today }: { item: DetailItem; today: string }) {
  const rows = FIELDS.map((field) => {
    const value = field.value(item, today)
    // 빈 문자열도 빈칸이다. DB는 `''`를 막지 않는다.
    return { label: field.label, value: value == null || value === '' ? null : value }
  })

  return (
    <View style={styles.list}>
      {rows.map((field) => (
        <View key={field.label} style={styles.row}>
          <Text style={styles.label}>{field.label}</Text>
          <View style={styles.valueCell}>
            {field.value === null ? (
              // `—`는 "미입력"이다. 소리로는 그렇게 읽는다.
              <Text style={styles.empty} accessibilityLabel="미입력">
                —
              </Text>
            ) : typeof field.value === 'string' ? (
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
  empty: {
    ...theme.text.body,
    color: theme.colors.fg.subtle,
  },
  value: {
    ...theme.text.body,
    color: theme.colors.fg.DEFAULT,
  },
  link: {
    color: theme.colors.accent.text,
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
