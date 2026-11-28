import { useMemo } from 'react'
import { ActivityIndicator, ScrollView, Text, View } from 'react-native'
import { Stack, useLocalSearchParams } from 'expo-router'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import { categoryLabel } from '@mapsy/core/config'
import { useWardrobe } from '@mapsy/core/item'
import { useItemPhotos } from '@mapsy/core/item-photos'
import { errorMessage, useToday } from '@mapsy/core/lib'
import { attachWears, useWears } from '@mapsy/core/wear'
import { ItemFields } from '@/item-detail/ItemFields'
import { PhotoPager } from '@/item-detail/PhotoPager'
import { subscribeAppResume } from '@/lib/appResume'
import { EmptyState } from '@/ui/EmptyState'

/**
 * 옷 상세 (PRD §6.3) — 웹의 `pages/item-detail`에서 읽기만 옮겼다.
 *
 * id로 가져오지 않고 옷장 캐시에서 읽는다. 컬렉션이 이미 통째로 있으므로 옷 하나를 위한
 * 요청은 스피너만 늘린다.
 *
 * 즐겨찾기·오늘 입었어요·편집·처분·삭제는 다음 브랜치다. 즐겨찾기는 상태만 보인다.
 */
export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data, isLoading, error } = useWardrobe()
  const { data: wearData } = useWears()
  const today = useToday(subscribeAppResume)

  const found = data?.find((entry) => entry.id === id)
  // 옆에 단건 요약기를 두지 않고 길이 1의 목록에 `attachWears`를 쓴다 — 격자의 숫자와 이
  // 화면의 숫자가 같아야 하고, 더하는 방법이 둘이면 언젠가 달라진다.
  const item = useMemo(
    () => (found ? attachWears([found], wearData ?? [])[0] : undefined),
    [found, wearData],
  )
  // 정렬·서명·짝짓기가 한 곳에서 — URL이 사진과 위치로 짝지어지므로 순서를 두 번 파생하면
  // 타일이 이웃의 사진을 보여준다.
  const { photos, slots, markUnloadable } = useItemPhotos(item?.images)

  if (isLoading) return <LoadingState />

  // 받은 적이 없는데 실패했다 — "삭제됐다"고 말하면 안 된다. 오프라인에서 콜드 스타트로 이
  // 화면에 딥링크된 경우다. 받은 목록이 있으면 그것을 계속 보여준다(옷장 화면과 같다).
  if (error != null && data === undefined) {
    return (
      <View style={styles.screen}>
        <EmptyState title="옷을 불러오지 못했어요" description={errorMessage(error)} />
      </View>
    )
  }

  if (!item) {
    return (
      <View style={styles.screen}>
        <EmptyState
          title="이 옷을 찾을 수 없어요"
          description="삭제됐거나 주소가 잘못됐을 수 있어요."
        />
      </View>
    )
  }

  return (
    <ScrollView style={styles.screen} contentInsetAdjustmentBehavior="automatic">
      <Stack.Screen
        // 제목은 헤더가 아니라 사진 아래에 크게 — 헤더에도 쓰면 같은 말이 한 화면에 두 번이다.
        options={{ headerRight: item.isFavorite ? () => <FavoriteMark /> : undefined }}
      />

      <PhotoPager
        photos={photos}
        slots={slots}
        coverUrl={item.coverUrl}
        onLoadError={markUnloadable}
      />

      <View style={styles.body}>
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>{categoryLabel(item.categoryId)}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {item.title}
          </Text>
          {item.brand != null && <Text style={styles.subtitle}>{item.brand}</Text>}
        </View>

        {item.status === 'disposed' && (
          <Text style={styles.disposedNotice}>처분한 옷이에요. 옷장 목록에는 보이지 않아요.</Text>
        )}

        <ItemFields item={item} today={today} />
      </View>
    </ScrollView>
  )
}

/**
 * 즐겨찾기 표시 — 버튼이 아니다. 토글은 쓰기라 다음 브랜치에서 온다. 그때까지 눌리는 것처럼
 * 생긴 별은 아무 답도 안 하는 컨트롤이라, 즐겨찾기한 옷에만 글리프로 보인다.
 */
function FavoriteMark() {
  return (
    <Text accessible accessibilityLabel="즐겨찾기한 옷" style={styles.favorite}>
      ★
    </Text>
  )
}

function LoadingState() {
  const { theme } = useUnistyles()
  return (
    <View
      style={[styles.screen, styles.loading]}
      accessible
      accessibilityLabel="옷 정보를 불러오는 중이에요."
    >
      <ActivityIndicator color={theme.colors.fg.muted} />
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg.DEFAULT,
  },
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: theme.space(5),
    paddingBottom: theme.space(10),
    gap: theme.space(5),
  },
  titleBlock: {
    gap: theme.space(1),
  },
  eyebrow: {
    ...theme.text.eyebrow,
    color: theme.colors.fg.muted,
  },
  title: {
    ...theme.text.title,
    color: theme.colors.fg.DEFAULT,
  },
  subtitle: {
    ...theme.text.body,
    color: theme.colors.fg.muted,
  },
  disposedNotice: {
    ...theme.text.caption,
    color: theme.colors.fg.muted,
    padding: theme.space(3),
    borderRadius: theme.radii.field,
    backgroundColor: theme.colors.bg.subtle,
  },
  favorite: {
    fontSize: 20,
    color: theme.colors.accent.DEFAULT,
  },
}))
