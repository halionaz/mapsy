import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'

import { wardrobeKeys } from './queryKeys'
import type { ItemStatus, WardrobeItem } from './types'
import * as api from './writeApi'

/**
 * 옷장의 뮤테이션 중 플랫폼과 무관한 것 — 즐겨찾기, 처분, 삭제. 등록·편집은 사진 업로드와
 * 함께 아직 웹(`entities/item/model/queries.ts`)에 있고, 아래 두 도우미를 같이 쓴다.
 *
 * 컬렉션을 한 번 통째로 받아 클라이언트에서 거르므로(PRD §8.4) 모든 화면이 읽는 캐시
 * 엔트리는 하나다. 뮤테이션은 그 엔트리를 직접 기우고 기울 것이 없었을 때만 다시
 * 불러온다 — 갱신은 모든 커버 URL을 재서명해 격자 전체를 다시 로드시킨다.
 *
 * 키는 `wardrobeKeys` 하나로 본다. 호출부마다 적어둔 키는 어긋나는 순간 조용한 무효 연산이
 * 된다.
 */

/**
 * 캐시된 컬렉션을 제자리에서 기운다.
 *
 * 엔트리가 없을 때 입력을 그대로 돌려주는 것은 의도다. react-query는 updater가
 * undefined를 반환하면 쓰기를 버리고, 여기서 배열을 지어내면 방금 건드린 행 하나만 든
 * "옷장"을 발행하게 된다. 쓰기를 잃으면 안 되는 호출부는 대신 invalidate한다.
 */
export function patchWardrobe(
  queryClient: QueryClient,
  update: (entries: WardrobeItem[]) => WardrobeItem[],
): void {
  queryClient.setQueryData<WardrobeItem[]>(wardrobeKeys.list(), (entries) =>
    entries ? update(entries) : entries,
  )
}

/**
 * 캐시를 기울 때 모든 뮤테이션에 필요한 것.
 *
 * `before` — 이미 날아가고 있는 fetch는 뮤테이션 이전의 스냅숏을 들고 있어서, 응답이
 * 도착하면 그 사이에 기운 것을 덮는다. 취소가 그 경합을 닫고 값도 싸서 모두 한다.
 * 앱이 앞으로 나올 때의 갱신이 그 경합을 평범한 사용에서 닿게 만든다 — 하던 일을 이어가는
 * 바로 그때 다시 불러온다.
 *
 * `after` — 기울 엔트리가 없었을 때만. 실제로는 등록뿐이다. 나머지는 이미 컬렉션을 읽는
 * 화면에서 닿으므로 캐시가 구조적으로 따뜻하다. 조건 없는 invalidate는 깔끔해 보이지만
 * 비싸다 — `useWardrobe`는 옷장을 읽는 화면에서 늘 활성이라, 별 탭 하나마다 컬렉션 전체를
 * 다시 받고 모든 커버 URL을 재서명해 격자의 모든 썸네일을 다시 로드한다.
 */
export function useWardrobeCachePatch() {
  const queryClient = useQueryClient()

  return {
    queryClient,
    // `list()`가 아니라 `all` — 취소와 무효화는 접두사로 맞추므로, 나중에 옷장 쿼리가
    // 하나 더 생겨도 여기를 건드릴 필요가 없다.
    before: () => queryClient.cancelQueries({ queryKey: wardrobeKeys.all }),
    after: () => {
      const cached = queryClient.getQueryData<WardrobeItem[]>(wardrobeKeys.list())
      if (cached === undefined) {
        void queryClient.invalidateQueries({ queryKey: wardrobeKeys.all })
      }
    },
  }
}

export function useSetFavorite() {
  const { queryClient, before, after } = useWardrobeCachePatch()

  return useMutation({
    mutationFn: (vars: { id: string; isFavorite: boolean }) =>
      api.setFavorite(vars.id, vars.isFavorite),
    onMutate: async ({ id, isFavorite }) => {
      await before()
      patchWardrobe(queryClient, (entries) =>
        entries.map((entry) => (entry.id === id ? { ...entry, isFavorite } : entry)),
      )
    },
    /**
     * 이 쓰기가 바꾼 한 칸만 되돌린다 — 목록 전체를 그 전으로 돌리면 그사이에 끝난 다른 쓰기까지
     * 지운다. 별을 누르고 돌아가 다른 옷을 지웠는데 별이 실패하면, 지운 옷이 격자에 돌아왔다.
     */
    onError: (_error, { id, isFavorite }) => {
      patchWardrobe(queryClient, (entries) =>
        entries.map((entry) => (entry.id === id ? { ...entry, isFavorite: !isFavorite } : entry)),
      )
    },
    // 캐시가 비어 있을 때만 무언가 한다. 별을 누르려면 상세 화면이 그 캐시에서 옷을
    // 찾았어야 하므로 평소에는 닿지 않는다. 거절된 쓰기는 위 onError가 이미 되돌리므로
    // 레시피의 흔한 "서버와 다시 맞추기" 단계가 아니다.
    onSettled: after,
  })
}

export function useSetStatus() {
  const { queryClient, before, after } = useWardrobeCachePatch()

  return useMutation({
    mutationFn: (vars: { id: string; status: ItemStatus }) => api.setStatus(vars.id, vars.status),
    onSuccess: async (_data, { id, status }) => {
      await before()
      patchWardrobe(queryClient, (entries) =>
        entries.map((entry) => (entry.id === id ? { ...entry, status } : entry)),
      )
      after()
    },
  })
}

/**
 * 옷 행과 사진을 지우고, 옷장 캐시에서 걷어낸다.
 *
 * 착용 기록 캐시는 건드리지 않는다 — DB는 그 행을 함께 캐스케이드하지만 이 영역은 그것을
 * 모른다. 두 캐시를 함께 맞추는 것은 `@mapsy/core/item-delete`의 `useDeleteItem`이고,
 * 화면은 그쪽을 쓴다.
 */
export function useDeleteItemRow() {
  const { queryClient, before, after } = useWardrobeCachePatch()

  return useMutation({
    mutationFn: (vars: { id: string; userId: string }) => api.deleteItem(vars.id, vars.userId),
    // 이게 없으면 가장 눈에 띈다 — 삭제 이전 스냅숏을 든 fetch가 도착하며 옷을 격자에
    // 되돌려 놓는다. 에러도 없고 재시도할 것도 없다. 행은 정말로 사라졌으므로 다음
    // 갱신에 다시 사라진다.
    onSuccess: async (_data, { id }) => {
      await before()
      patchWardrobe(queryClient, (entries) => entries.filter((entry) => entry.id !== id))
      after()
    },
  })
}
