import { useMemo } from 'react'
import { AccessibilityInfo, ActivityIndicator, Alert, View } from 'react-native'
import { router, useLocalSearchParams, useNavigation } from 'expo-router'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import { storedPhotoEntries, useUpdateItem, useWardrobe } from '@mapsy/core/item'
import { useItemPhotos } from '@mapsy/core/item-photos'
import { errorMessage } from '@mapsy/core/lib'
import { ItemForm, type ItemFormValues } from '@/item-form/ItemForm'
import { EmptyState } from '@/ui/EmptyState'
import type { StoredPhoto } from '@/ui/SquarePhoto'

/**
 * 옷 편집 — 웹의 `pages/item-edit`.
 *
 * 등록과 달리 저장이 끝날 때까지 이 화면에 머문다. 고친 것을 들고 떠났는데 실패하면 그것을 돌려줄
 * 자리가 없다 — 등록은 대기열의 카드가 그 자리지만 편집에는 그런 카드가 없다.
 */
export default function ItemEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { data, isLoading } = useWardrobe()
  const update = useUpdateItem()
  const navigation = useNavigation()
  const item = data?.find((entry) => entry.id === id)

  // 저장된 사진은 서명된 썸네일로 그린다 — 원본은 폼의 작은 타일에 필요 없다.
  const { slots } = useItemPhotos(item?.images)
  const storedPhotos = useMemo(
    () =>
      new Map<string, StoredPhoto | null>(
        (item?.images ?? []).map((image) => {
          const slot = slots.find((candidate) => candidate.id === image.id)
          const url = slot && slot.state !== 'pending' ? (slot.thumbUrl ?? slot.url) : null
          return [image.id, url ? { url, path: image.thumbPath } : null]
        }),
      ),
    [item?.images, slots],
  )
  // 편집이 열릴 때의 사진 목록. 매 렌더 새로 지으면 폼의 "사진이 바뀌었나" 비교가 흔들린다.
  const initialPhotos = useMemo(() => (item ? storedPhotoEntries(item.images) : []), [item])

  if (isLoading) return <LoadingState />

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

  function submit({ photos, photosChanged, ...draft }: ItemFormValues) {
    if (!item) return
    // 결과는 Promise로 듣는다 — 저장 중에 뒤로 가도 끝은 알려야 하고, 고른 사진의 임시 파일도
    // 정리해야 한다. 떠나는 것은 이 화면이 아직 맨 위일 때만 — 아니면 그 사이 연 화면이 닫힌다.
    update
      .mutateAsync({ item, draft, photos, photosChanged })
      .then(() => {
        for (const entry of photos) {
          if (entry.kind === 'picked') entry.photo.release()
        }
        AccessibilityInfo.announceForAccessibilityWithOptions('저장했어요.', { queue: true })
        if (navigation.isFocused() && router.canGoBack()) router.back()
      })
      .catch((error: unknown) => {
        // 화면에 있으면 폼이 `error`로 보여주고, 고른 사진은 다시 폼의 것이다. 떠났으면 그 폼이
        // 없으니 알림창으로 — 고친 것이 저장되지 않았다는 것을 말없이 잃으면 안 된다.
        if (!navigation.isFocused()) {
          for (const entry of photos) {
            if (entry.kind === 'picked') entry.photo.release()
          }
          Alert.alert('저장하지 못했어요', errorMessage(error, '잠시 후 다시 시도해주세요.'))
        }
      })
  }

  return (
    <ItemForm
      initial={{ ...item, photos: initialPhotos }}
      storedPhotos={storedPhotos}
      submitLabel="저장"
      pending={update.isPending}
      error={update.error ? '저장하지 못했어요. 잠시 후 다시 시도해주세요.' : null}
      onSubmit={submit}
    />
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
}))
