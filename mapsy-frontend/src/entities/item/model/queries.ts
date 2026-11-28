import { useMutation } from '@tanstack/react-query'

import {
  patchWardrobe,
  useWardrobeCachePatch,
  type ItemDraft,
  type ItemWithImages,
} from '@mapsy/core/item'
import { errorMessage } from '@mapsy/core/lib'
import * as api from '../api/itemApi'
import {
  addPending,
  getPending,
  markPendingState,
  removePending,
  type PendingUpload,
} from './pendingUploads'
import type { PhotoEntry } from './photoEntries'

/**
 * 옷장의 뮤테이션 중 사진을 다루는 것 — 등록·편집. 읽는 쪽(`useWardrobe`), 키, 사진 없는
 * 뮤테이션(즐겨찾기·처분·삭제)과 캐시를 기우는 도우미는 `@mapsy/core/item`에 있다. 왜 캐시를
 * 직접 기우는지, `before`·`after`가 무엇을 막는지도 거기 적었다.
 *
 * 진행 중인 등록은 일부러 이 캐시 밖이다 — 이유는 `pendingUploads.ts`.
 */

export function useCreateItem() {
  const { queryClient, before, after } = useWardrobeCachePatch()

  return useMutation({
    mutationFn: ({ pending }: { pending: PendingUpload }) =>
      api.createItem(pending.draft, pending.photos, pending.userId),

    onMutate: ({ pending }) => {
      addPending({ ...pending, state: 'uploading' })
    },

    onSuccess: async (created, { pending }) => {
      // 그냥 앞에 붙이면 두 가지로 잃는다 — 날아가던 refetch가 도착하며 덮거나, 폼이
      // 열려 있는 동안 캐시 엔트리가 비워져 쓰기가 통째로 버려지거나. 어느 쪽이든
      // `removePending`이 카드를 걷어가며 미리보기 URL까지 반납한다.
      //
      // `before`가 첫째를, `after`가 둘째를 닫는다.
      await before()
      patchWardrobe(queryClient, (entries) => [created, ...entries])
      removePending(pending.tempId)
      after()
    },

    onError: (error, { pending }) => {
      // 항목은 사라지지 않고 보이는 채로 남는다 — 재시도 버튼은 볼 수 있는 무언가에
      // 붙어야 하고, blob도 함께 남아야 한다. 이유도 같이 남긴다. 제약 위반("메모가
      // 너무 김")은 몇 번을 다시 해도 똑같이 실패하고, 메시지가 없으면 재시도가
      // 무의미하다는 것을 알 길이 없다.
      markPendingState(pending.tempId, 'failed', errorMessage(error))
    },
  })
}

/** 실패한 등록을 이미 처리된 blob으로 다시 시도한다. */
export function useRetryUpload() {
  const create = useCreateItem()

  return (tempId: string) => {
    const pending = getPending(tempId)
    if (!pending || pending.state !== 'failed') return
    create.mutate({ pending })
  }
}

/** 실패한 업로드를 버리고 미리보기 URL을 반납한다. */
export function useDiscardUpload() {
  return (tempId: string) => removePending(tempId)
}

/**
 * 편집 폼의 저장 — 필드, 그리고 사진 목록이 바뀌었을 때만 사진.
 *
 * 필드가 먼저인 것은 그쪽이 되풀이해도 되는 싼 요청이라, 위반이 있으면 아무것도 올리거나
 * 지우기 전에 실패하기 때문이다. 반대 순서는 거절당할 메모의 값을 사진 업로드로 치른다.
 *
 * 둘은 원자적이지 않지만 재시도가 수렴한다 — 필드 갱신은 멱등이고 `set_item_images`는
 * 델타가 아니라 목록 전체를 받는다.
 *
 * 사진이 바뀌었는지는 여기서 답할 수 없다. 이 캐시는 창 포커스에 다시 불러오므로, 화면이
 * 열린 사이 다른 기기가 더한 사진이 사용자가 낸 차이처럼 보인다 — `samePhotoList` 참고.
 */
export function useUpdateItem() {
  const { queryClient, before, after } = useWardrobeCachePatch()

  return useMutation({
    mutationFn: async (vars: {
      item: ItemWithImages
      draft: ItemDraft
      /** 폼의 사진 목록. 커버가 먼저. */
      photos: PhotoEntry[]
      /** 그 목록이 폼이 열릴 때와 다른지. */
      photosChanged: boolean
    }) => {
      const updated = await api.updateItem(vars.item.id, vars.draft)
      const photos = vars.photosChanged ? await api.setItemPhotos(vars.item, vars.photos) : null
      return { updated, photos }
    },
    onSuccess: async ({ updated, photos }) => {
      await before()
      patchWardrobe(queryClient, (entries) =>
        entries.map((entry) =>
          entry.id === updated.id ? { ...entry, ...updated, ...(photos ?? {}) } : entry,
        ),
      )
      after()
    },
  })
}
