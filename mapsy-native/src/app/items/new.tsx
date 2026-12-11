import { useEffect, useState } from 'react'
import { AccessibilityInfo, View } from 'react-native'
import { router } from 'expo-router'
import { StyleSheet } from 'react-native-unistyles'

import { useCurrentUserId } from '@mapsy/core/auth'
import { useCreateItem } from '@mapsy/core/item'
import { LIMITS } from '@mapsy/core/config'
import { newId } from '@mapsy/core/lib'
import { ItemForm, type ItemFormValues } from '@/item-form/ItemForm'
import { subscribeImport, takeImport, type ImportResult } from '@/product-import/importInbox'
import { filledNotice, LinkField, type Filled } from '@/product-import/LinkField'
import { EmptyState } from '@/ui/EmptyState'

interface Prefill {
  /** 폼을 새로 세우는 키 — 폼은 `initial`을 처음 한 번만 읽는다. */
  key: number
  initial: Partial<ItemFormValues>
  filled: Filled
  /** 가져온 상품 페이지 — 폼에는 칸이 없고, 등록할 때 함께 저장한다. */
  sourceUrl: string
}

/**
 * 옷 등록 — 웹의 `pages/item-new`(PRD §6.2).
 *
 * 내면 기다리지 않고 바로 옷장으로 돌아간다. 업로드는 core의 대기열이 뒤에서 하고, 옷장에는 그동안
 * "올리는 중" 카드가 보인다. 실패하면 그 카드에 재시도·버리기가 붙는다(PRD §8.5).
 *
 * 맨 위의 링크 칸으로 쇼핑몰 상품을 가져오면 폼을 그것으로 새로 채운다 — 그 전에 쓴 것과 고른
 * 사진은 버려진다(폼이 내려가며 임시 파일을 지운다). 공유 시트로 들어온 링크도 같다 — 이 화면이
 * 열려 있으면 여기가 채워지고, 아니면 링크 화면이 이 화면을 새로 연다.
 */
export default function ItemNewScreen() {
  const userId = useCurrentUserId()
  const create = useCreateItem()
  const [prefill, setPrefill] = useState<Prefill | null>(null)

  useEffect(() => {
    const fill = () => {
      const result = takeImport()
      if (!result) return
      const filled = { photos: result.photos.length, dailyLimitReached: result.dailyLimitReached }
      setPrefill((previous) => ({
        key: (previous?.key ?? 0) + 1,
        initial: formValuesOf(result),
        filled,
        sourceUrl: result.product.sourceUrl,
      }))
      // 폼이 key로 통째로 다시 붙어 라이브 리전으로는 읽히지 않는다(Android). 링크 화면에서
      // 돌아오는 전환과 겹치니 줄을 세운다(`items/[id]/edit`와 같다).
      AccessibilityInfo.announceForAccessibilityWithOptions(filledNotice(filled), { queue: true })
    }
    fill()
    return subscribeImport(fill)
  }, [])

  if (!userId) {
    return (
      <View style={styles.screen}>
        <EmptyState
          title="등록은 아직 할 수 없어요"
          description="Supabase가 연결되지 않은 미리보기 모드예요. 화면은 둘러볼 수 있어요."
        />
      </View>
    )
  }

  function submit({ photos, photosChanged: _changed, ...draft }: ItemFormValues) {
    if (!userId) return
    create.mutate({
      pending: {
        tempId: newId(),
        draft: { ...draft, sourceUrl: sourceUrlOf(prefill) },
        // 새 옷에는 저장된 사진이 없다.
        photos: photos.flatMap((entry) => (entry.kind === 'picked' ? [entry.photo] : [])),
        userId,
        state: 'uploading',
      },
    })
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }

  return (
    <ItemForm
      key={prefill?.key ?? 0}
      initial={prefill?.initial}
      header={<LinkField filled={prefill?.filled ?? null} />}
      submitLabel="등록"
      onSubmit={submit}
    />
  )
}

/** DB 상한(`items_source_url_length`)을 넘는 주소는 버린다 — 링크 하나 때문에 등록이 실패하지 않게. */
function sourceUrlOf(prefill: Prefill | null): string | null {
  const url = prefill?.sourceUrl
  return url && url.length <= LIMITS.sourceUrl ? url : null
}

function formValuesOf({ product, photos }: ImportResult): Partial<ItemFormValues> {
  return {
    ...product.draft,
    photos: photos.map((photo) => ({ kind: 'picked', photo })),
  }
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg.DEFAULT,
  },
}))
