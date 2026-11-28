import { Pressable, Text, View } from 'react-native'
import { Link } from 'expo-router'
import { StyleSheet } from 'react-native-unistyles'

import { coverOf, type WardrobeItem } from '@mapsy/core/item'
import { ColorDot } from '@/ui/ColorDot'
import { SquarePhoto } from '@/ui/SquarePhoto'

interface ItemCardProps {
  item: WardrobeItem
  /**
   * 마지막으로 입은 때, 이미 문장이 된 상태로. 기록이 없으면 `null`이고 아무것도 그리지
   * 않는다 — 기록이 쌓이기 전에는 같은 말이 모든 카드에 붙어 정보가 아니라 배경이 된다(PRD §6.5).
   */
  wornLabel: string | null
  /**
   * 착용 기록을 고르는 중일 때만 있다 — `undefined`는 "고르는 모드가 아님"이라 체크를 아예
   * 그리지 않고, 카드는 상세로 가는 링크다. 고르는 동안 카드는 링크가 아니라 토글이다.
   */
  selection?: { selected: boolean; onToggle: () => void }
}

/**
 * 옷장 격자의 카드 — 웹의 `entities/item/ui/ItemCard`.
 *
 * 채워진 정보와 무관하게 모든 카드가 같은 높이다. 사진은 정사각이고, 제목은 한 줄에서 자르고,
 * 메타 행은 비어 있어도 자리를 잡는다 — 격자의 행이 카드마다 들쭉날쭉하지 않도록.
 */
export function ItemCard({ item, wornLabel, selection }: ItemCardProps) {
  // 명시한 라벨이 안의 것을 모두 덮으므로, 배지와 캡션이 말하던 것을 여기서 함께 말한다.
  const label = [item.title, item.isFavorite && '즐겨찾기', wornLabel && `${wornLabel} 입음`]
    .filter(Boolean)
    .join(', ')

  if (selection) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        // 고른 것은 "선택됨"으로 읽힌다. 체크 표시는 그림이라 따로 말하지 않는다.
        accessibilityState={{ selected: selection.selected }}
        onPress={selection.onToggle}
        style={styles.tile}
      >
        <CardFace item={item} wornLabel={wornLabel} selected={selection.selected} />
      </Pressable>
    )
  }

  return (
    <Link href={{ pathname: '/items/[id]', params: { id: item.id } }} asChild>
      <Pressable accessibilityLabel={label} style={styles.tile}>
        <CardFace item={item} wornLabel={wornLabel} />
      </Pressable>
    </Link>
  )
}

/** 두 모드가 같이 그리는 카드의 얼굴. `selected`가 있으면 고르는 중이다. */
function CardFace({
  item,
  wornLabel,
  selected,
}: {
  item: WardrobeItem
  wornLabel: string | null
  selected?: boolean
}) {
  const cover = coverOf(item.images)

  return (
    <>
      <SquarePhoto
        photo={item.coverUrl && cover ? { url: item.coverUrl, path: cover.thumbPath } : null}
        // `coverUrl`이 null인 이유는 둘이고(사진이 없거나, 있는데 서명하지 못했거나)
        // 쿼리는 둘을 같은 모양으로 건넨다. 그 둘을 가르는 것은 사진 행이다.
        fallback={item.images.length > 0 ? 'failed' : 'empty'}
        recyclingKey={item.id}
      >
        {item.isFavorite && (
          <View style={styles.favoriteBadge} accessibilityLabel="즐겨찾기">
            <Text style={styles.favoriteStar}>★</Text>
          </View>
        )}
        {selected !== undefined && (
          // 고르지 않은 카드에도 빈 원을 그린다 — 지금 카드를 누르면 상세가 아니라 체크라는
          // 것을 모든 카드가 말한다.
          <>
            {selected && <View style={styles.selectedRing} />}
            <View style={[styles.check, selected && styles.checkOn]}>
              {selected && <Text style={styles.checkMark}>✓</Text>}
            </View>
          </>
        )}
      </SquarePhoto>

      <Text numberOfLines={1} style={styles.title}>
        {item.title}
      </Text>

      <View style={styles.metaRow}>
        <View style={styles.swatches}>
          {item.colors.map((color) => (
            <ColorDot key={color} color={color} />
          ))}
        </View>
        {/* 기록이 없어도 글자 한 줄을 둔다(빈칸) — 행의 높이를 레이아웃이 실제 글자로 재게.
              배율을 곱한 최소 높이는 iOS 접근성 크기에서 React Native의 글자 배율과 어긋나,
              캡션 없는 카드만 낮아졌다. 내용은 카드 라벨이 이미 말하므로 읽지 않게 숨긴다. */}
        <Text
          numberOfLines={1}
          style={styles.wornAgo}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {wornLabel ?? ' '}
        </Text>
      </View>
    </>
  )
}

const styles = StyleSheet.create((theme) => ({
  tile: {
    gap: theme.space(2),
  },
  title: {
    ...theme.text.caption,
    color: theme.colors.fg.DEFAULT,
  },
  // 캡션 한 줄의 높이로 고정한다. 색 점이 있든 날짜가 있든 비어 있든 같은 높이다.
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space(1),
    overflow: 'hidden',
  },
  // 자리가 모자랄 때 양보하는 쪽. 반쯤 잘린 점의 행은 "색이 더 있음"으로 읽히지만 잘린
  // 날짜는 버그로 읽힌다.
  swatches: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space(1),
    flexShrink: 1,
    overflow: 'hidden',
  },
  wornAgo: {
    ...theme.text.caption,
    marginLeft: 'auto',
    flexShrink: 0,
    color: theme.colors.fg.subtle,
  },
  // 임의의 사진 위에서 읽히도록 스크림 원반 위에 앉힌다.
  favoriteBadge: {
    position: 'absolute',
    top: theme.space(1.5),
    right: theme.space(1.5),
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.overlay.scrim,
  },
  favoriteStar: {
    fontSize: 11,
    lineHeight: 13,
    color: theme.colors.accent.DEFAULT,
  },
  // 사진 가장자리를 강조색으로 두른다. 체크 하나보다 멀리서 보인다.
  selectedRing: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: theme.radii.card,
    borderWidth: 3,
    borderColor: theme.colors.accent.DEFAULT,
  },
  check: {
    position: 'absolute',
    top: theme.space(1.5),
    left: theme.space(1.5),
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: theme.colors.overlay.fg,
    backgroundColor: theme.colors.overlay.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    borderColor: theme.colors.accent.DEFAULT,
    backgroundColor: theme.colors.accent.DEFAULT,
  },
  checkMark: {
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '800',
    color: theme.colors.accent.fg,
  },
}))
