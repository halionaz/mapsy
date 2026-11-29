import { useMemo, useState } from 'react'
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { router, Stack, useLocalSearchParams, useNavigation } from 'expo-router'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import { useCurrentUserId } from '@mapsy/core/auth'
import { categoryLabel } from '@mapsy/core/config'
import {
  useIsSavingItem,
  useSetFavorite,
  useSetStatus,
  useWardrobe,
  type WardrobeItem,
} from '@mapsy/core/item'
import { useDeleteItem } from '@mapsy/core/item-delete'
import { useItemPhotos } from '@mapsy/core/item-photos'
import { errorMessage, useToday } from '@mapsy/core/lib'
import { attachWears, useToggleWear, useWears } from '@mapsy/core/wear'
import { ItemFields } from '@/item-detail/ItemFields'
import { PhotoPager } from '@/item-detail/PhotoPager'
import { subscribeAppResume } from '@/lib/appResume'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'

/**
 * 옷 상세 (PRD §6.3) — 웹의 `pages/item-detail`.
 *
 * id로 가져오지 않고 옷장 캐시에서 읽는다. 컬렉션이 이미 통째로 있으므로 옷 하나를 위한
 * 요청은 스피너만 늘린다.
 */
export default function ItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data, isLoading, error } = useWardrobe()
  const { data: wearData } = useWears()
  const today = useToday(subscribeAppResume)
  const userId = useCurrentUserId()

  const setFavorite = useSetFavorite()
  const setStatus = useSetStatus()
  const toggleWear = useToggleWear()
  const remove = useDeleteItem()
  // 이 옷의 편집이 아직 저장 중이면 다시 열지 않는다 — 폼이 저장 전 값으로 열려 앞의 저장을 덮는다.
  const saving = useIsSavingItem(id)
  const navigation = useNavigation()

  /**
   * 지우고 있는 옷. 삭제는 화면을 떠나기 *전에* 옷을 캐시에서 걷어내서, 이것이 없으면
   * 돌아가는 애니메이션 내내 "이 옷을 찾을 수 없어요"가 보인다.
   */
  const [deleting, setDeleting] = useState<WardrobeItem | null>(null)
  const found = data?.find((entry) => entry.id === id) ?? deleting ?? undefined
  // 옆에 단건 요약기를 두지 않고 길이 1의 목록에 `attachWears`를 쓴다 — 격자의 숫자와 이
  // 화면의 숫자가 같아야 하고, 더하는 방법이 둘이면 언젠가 달라진다.
  const item = useMemo(
    () => (found ? attachWears([found], wearData ?? [])[0] : undefined),
    [found, wearData],
  )
  // 정렬·서명·짝짓기가 한 곳에서 — URL이 사진과 위치로 짝지어지므로 순서를 두 번 파생하면
  // 타일이 이웃의 사진을 보여준다.
  const { photos, slots, markUnloadable } = useItemPhotos(item?.images)
  // `itemIdsWornOn(...).has(...)`가 아니라 `some` — 그쪽은 옷 하나에 대한 질문에 답하려고
  // 그날 입은 모든 옷의 Set을 짓는다.
  const wornToday = useMemo(
    () =>
      found != null &&
      (wearData ?? []).some((entry) => entry.itemId === found.id && entry.wornOn === today),
    [found, wearData, today],
  )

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

  const disposed = item.status === 'disposed'
  // 착용 기록의 행은 user_id를 싣는다. 미리보기 모드에는 세션이 없다.
  const canWrite = userId !== null
  // 지우는 동안 다른 쓰기는 막는다 — 곧 없어질 옷에 대한 쓰기는 FK로 실패하고, 그 실패가
  // 옷장으로 돌아간 뒤에 알림창으로 뜬다. 웹은 확인 다이얼로그가 그동안 화면을 덮는다.
  const busy = deleting !== null

  // 결과는 `mutate`의 콜백이 아니라 `mutateAsync`의 Promise로 듣는다. 앞의 것은 화면이 떠 있을
  // 때만 불려서, 누르고 바로 돌아간 사람에게 실패가 말없이 되돌려진다. 되돌림 자체는 훅이 한다.
  function toggleFavorite(target: WardrobeItem) {
    setFavorite
      .mutateAsync({ id: target.id, isFavorite: !target.isFavorite })
      .catch(() => Alert.alert('즐겨찾기를 바꾸지 못했어요.'))
  }

  function toggleWorn(target: WardrobeItem) {
    if (!userId) return
    toggleWear
      .mutateAsync({ itemId: target.id, userId, wornOn: today, worn: !wornToday })
      .catch(() => Alert.alert('착용 기록을 바꾸지 못했어요.'))
  }

  function toggleDisposed(target: WardrobeItem) {
    const next = target.status === 'disposed' ? 'owned' : 'disposed'
    setStatus
      .mutateAsync({ id: target.id, status: next })
      // 버튼의 라벨과 위의 안내가 바뀌는 것으로 보인다. 읽어 주기만 한다.
      .then(() =>
        AccessibilityInfo.announceForAccessibility(
          next === 'owned' ? '다시 보유로 옮겼어요.' : '처분 처리했어요.',
        ),
      )
      .catch(() => Alert.alert('상태를 바꾸지 못했어요.'))
  }

  /**
   * 확인을 묻는 것은 웹과 같은 이유다 — 사진까지 지워지고 되돌릴 수 없다. 실패하면 화면에
   * 남는다. 떠나면 사용자는 여전히 그 자리에 있을 옷을 두고 눌림이 먹혔는지 알 수 없다.
   */
  function confirmDelete(target: WardrobeItem) {
    if (!userId) return
    Alert.alert(
      '이 옷을 삭제할까요?',
      `'${target.title}'과(와) 사진이 모두 지워져요. 되돌릴 수 없어요.`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: () => {
            setDeleting(target)
            remove
              .mutateAsync({ id: target.id, userId })
              .then(() => {
                // 줄을 세운다 — 바로 이어지는 화면 전환의 읽기가 끊지 않게(iOS. VoiceOver로는
                // 확인 못 함).
                AccessibilityInfo.announceForAccessibilityWithOptions(
                  `'${target.title}'을(를) 삭제했어요.`,
                  { queue: true },
                )
                // 이 화면이 아직 맨 위일 때만 떠난다. 지우는 동안 사용자가 이미 돌아가 다른 옷을
                // 열었다면, 그 순간의 뒤로 가기는 그 옷을 닫는다.
                if (!navigation.isFocused()) return
                if (navigation.canGoBack()) navigation.goBack()
                else router.replace('/')
              })
              .catch((e: unknown) => {
                setDeleting(null)
                Alert.alert('삭제하지 못했어요', errorMessage(e, '잠시 후 다시 시도해주세요.'))
              })
          },
        },
      ],
    )
  }

  return (
    <ScrollView style={styles.screen} contentInsetAdjustmentBehavior="automatic">
      <Stack.Screen
        // 제목은 헤더가 아니라 사진 아래에 크게 — 헤더에도 쓰면 같은 말이 한 화면에 두 번이다.
        options={{
          headerRight: () => (
            <FavoriteToggle
              on={item.isFavorite}
              // 앞의 쓰기가 끝나기 전에는 다시 누를 수 없다 — 둘 다 실패하면 되돌리는 순서가
              // 엇갈려 별이 서버와 다른 채로 남을 수 있다.
              disabled={busy || setFavorite.isPending}
              onPress={() => toggleFavorite(item)}
            />
          ),
        }}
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

        {disposed && (
          <Text style={styles.disposedNotice}>처분한 옷이에요. 옷장 목록에는 보이지 않아요.</Text>
        )}

        {/* 옷 한 벌짜리 길이다 — 옷장의 기록은 그날 입은 옷 전체를 고르는 것이고, 점심에 걸친
            자켓 하나를 더하러 격자를 열어 칸 하나를 체크해야 한다면 그건 아니다(PRD §6.5). */}
        <Button
          variant={wornToday ? 'solid' : 'surface'}
          glyph="✓"
          label="오늘 입었어요"
          selected={wornToday}
          disabled={!canWrite || busy}
          loading={toggleWear.isPending}
          onPress={() => toggleWorn(item)}
        />

        <View style={styles.actions}>
          <Button
            variant="outline"
            label={saving ? '저장 중' : '편집'}
            full
            disabled={busy}
            loading={saving}
            onPress={() => router.push({ pathname: '/items/[id]/edit', params: { id: item.id } })}
          />
          <Button
            variant="outline"
            label={disposed ? '다시 보유로' : '처분'}
            full
            disabled={busy}
            loading={setStatus.isPending}
            onPress={() => toggleDisposed(item)}
          />
        </View>

        <ItemFields item={item} today={today} />

        <Button
          variant="danger"
          label="삭제"
          disabled={!canWrite}
          loading={remove.isPending}
          onPress={() => confirmDelete(item)}
        />
      </View>
    </ScrollView>
  )
}

/**
 * 즐겨찾기 토글. 라벨은 그대로 두고 상태로 말한다 — "즐겨찾기, 선택됨".
 *
 * 낙관적이라 누르는 즉시 별이 바뀐다. 쓰기가 거절되면 되돌아오고 알림창이 뜬다.
 */
function FavoriteToggle({
  on,
  disabled,
  onPress,
}: {
  on: boolean
  disabled: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="즐겨찾기"
      accessibilityState={{ selected: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
    >
      <Text style={on ? styles.favorite : styles.favoriteOff}>{on ? '★' : '☆'}</Text>
    </Pressable>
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
  actions: {
    flexDirection: 'row',
    gap: theme.space(3),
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
    fontSize: 22,
    color: theme.colors.accent.DEFAULT,
  },
  favoriteOff: {
    fontSize: 22,
    color: theme.colors.fg.muted,
  },
}))
