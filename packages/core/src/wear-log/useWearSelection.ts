import { useMemo, useState } from 'react'

import { useCurrentUserId } from '../auth'
import { useWardrobe } from '../item'
import { hasErrorCode } from '../lib'
import { itemIdsWornOn, useSetWears, useWears, type WearEntry } from '../wear'
import { closeWearDraft, openWearDraft, toggleWearDraftItem, useWearDraft } from './wearDraft'

/**
 * 옷장 화면의 착용 기록 선택 — 무엇을 골랐고, 무엇을 낼 수 있으며, 내면 어떻게 되는지
 * (PRD §6.5).
 *
 * 화면은 웹과 네이티브가 따로 그리지만 이 판단은 하나다. 어긋나면 한쪽에서만 하루가
 * 통째로 날아간다 — 아래 `knownIds`·`canRecord`가 각각 그런 자리다.
 */

/** 제출이 어떻게 끝났는지. 알리는 방법은 화면마다 다르다(웹은 토스트, 네이티브는 알림창). */
export type WearSubmitOutcome =
  | { kind: 'saved'; count: number }
  /** 선택에 든 옷이 DB에서 사라졌다. 옷장을 다시 불렀고, 그것이 성공했는지. */
  | { kind: 'stale'; reloaded: boolean }
  | { kind: 'failed'; error: unknown }

interface Options {
  /** 앱이 쓰는 오늘 — 화면이 그리는 날짜와 같은 값이어야 한다(`useToday`). */
  today: string
  /**
   * 화면이 고를 옷을 보여주고 있는지. 로딩·"불러오지 못했어요"·빈 옷장에서는 false다 —
   * 앞은 고를 컬렉션이 없고 뒤는 안에 아무것도 없다. 검색 결과가 비었을 뿐인 화면은 true다.
   * 모드 안에서도 필터에 닿으므로 타이핑으로 빠져나올 상태다.
   */
  screenReady: boolean
}

/**
 * 착용 기록 중 이 기기가 아직 아는 옷의 것 — 화면의 캡션·정렬·개수가 모두 이것을 읽는다.
 *
 * 옷장보다 오래 사는 id를 든 스토어가 둘인데(착용 기록, 초안) `dropItemWears`는 첫
 * 번째에만 닿는다. 걸러지지 않으면 카드 없는 옷이 선택에 남아 제출이
 * `item_wears_item_fk`에서 죽고, 함수가 통째로 롤백되어 그날을 기록할 수 없다.
 *
 * 이 기기가 아는 것까지가 전부다 — 다른 기기의 삭제는 제출의 `23503` 가지가 맡는다.
 * 처분한 옷도 포함한다. 가리킬 것이 없는 것은 *지워진* 옷뿐이다.
 *
 * `useWearSelection`과 따로인 것은 화면이 이것으로 목록을 지은 *뒤에야* 그 선택이 열릴 수
 * 있는지(`screenReady`)를 알기 때문이다.
 */
export function useKnownWears() {
  const { data } = useWardrobe()
  const { data: wearData } = useWears()
  const knownIds = useMemo(() => new Set((data ?? []).map((item) => item.id)), [data])
  const wears = useMemo<WearEntry[]>(
    () => (wearData ?? []).filter((entry) => knownIds.has(entry.itemId)),
    [wearData, knownIds],
  )
  // "행이 있다"가 아니라 `data !== undefined` — 한 번도 기록한 적 없는 사람의 `[]`도 답이다.
  return { wears, knownIds, answered: wearData !== undefined }
}

export function useWearSelection({ today, screenReady }: Options) {
  const { refetch } = useWardrobe()
  const { wears, knownIds, answered } = useKnownWears()
  const submitWears = useSetWears()
  const userId = useCurrentUserId()
  // 두 가드가 모두 스토어에 있다 — 누구의 초안인지, 그 날이 아직 앱이 쓰는 날인지.
  const draft = useWearDraft(userId, today)
  /**
   * 실패한 제출이 시작한 옷장 갱신을, 화면이 보여줄 수 있는 형태로.
   *
   * 뮤테이션의 `isPending`은 쓸 수 없다 — 실패를 다루는 동안 이미 false다. `isFetching`도
   * 아니다. 앱이 앞으로 나올 때의 갱신에도 참이라 사용자가 하지 않은 일로 컨트롤을 잠근다.
   *
   * 자신을 만든 선택보다 오래 살아서, 갱신 도중 다시 연 선택의 제출도 잠긴다. 옷장이 정말
   * 교체되는 중이므로 잠금은 옳다(PRD §11).
   */
  const [recovering, setRecovering] = useState(false)

  /**
   * 이 화면이 기록을 할 수 있는지.
   *
   * 착용 기록이 *답했는지*가 스피너에 대한 예의가 아니라 이 조건의 핵심이다. 제출은 하루를
   * 통째로 다시 쓰므로, 도착하지 않은 컬렉션에서 심은 선택은 진짜 기록 위에 쓰이려는 빈
   * 집합이다.
   */
  const canRecord = answered && userId !== null && screenReady

  /**
   * 선택이 실제로 진행 중인지. 초안이 있는지와는 다른 질문이다.
   *
   * 초안은 재시작을 살아남으므로 콜드 스타트에서는 두 쿼리보다 먼저 여기 있다. 게이트가
   * 없으면 제출 바가 로딩 화면 위에, 그리고 "옷장을 불러오지 못했어요" 위에 그려진다 —
   * 고를 옷이 없는 화면의 옷 고르기 모드다.
   */
  const selecting = canRecord ? draft : null

  /**
   * 그날이 담고 있는 것 — 처분한 옷까지 포함해 그날에 기록된 모든 착용.
   *
   * 격자는 `owned`만 그리므로 둘은 어긋날 수 있다. 오늘 입은 옷을 처분하면 카드 한 장
   * 위에 버튼이 "오늘 2벌"이라고 쓴다. 개수가 맞다 — 기록을 서술하니까(PRD §11).
   */
  const recordedIds = useMemo(() => itemIdsWornOn(wears, today), [wears, today])

  /**
   * 실제로 골라진 것 — 초안에서, 더 이상 옷이 아닌 것을 뺀 것.
   *
   * 제출 시점이 아니라 여기서 거르는 것이 그것을 읽는 세 곳(격자의 체크, 버튼의 개수,
   * 보내는 값)이 어긋나지 않게 한다.
   */
  const selectedIds = useMemo(
    () => (selecting ? new Set(selecting.itemIds.filter((id) => knownIds.has(id))) : null),
    [selecting, knownIds],
  )

  /**
   * 오늘을, 이미 담고 있는 것으로 채워 연다.
   *
   * 날짜 인자가 없는 것은 넘길 다른 날이 없기 때문이다 — 지금 날짜는 라벨이고
   * `isUsable`이 다른 날을 거부한다. 날짜 피커와 함께 돌아온다.
   */
  function start() {
    // `string | null`을 좁히는 것 이상은 아니다. 닿지 않게 하는 것은 `canRecord`다.
    if (!userId) return
    openWearDraft(userId, today, itemIdsWornOn(wears, today))
  }

  /**
   * 고른 것을 그날로 낸다. 성공할 때만 모드가 닫힌다 — 실패는 사용자가 고른 것을 손에 든
   * 채로 남겨야 한다. 다른 어디에도 그것이 없다.
   *
   * `mutateAsync`가 아니라 `mutate`의 콜백이다. 실패를 다루는 것(`23503`이면 옷장 갱신을
   * 시작해 제출을 잠그는 것)이 실패가 도착한 그 순간에 일어나야 해서다 — 기다린 뒤에 하면
   * 그 사이의 누름이 같은 집합을 한 번 더 보낸다.
   */
  function submit(): Promise<WearSubmitOutcome | null> {
    if (!selecting || !selectedIds) return Promise.resolve(null)
    // `selecting.itemIds`가 아니라 `selectedIds` — 초안이 그새 지워진 옷을 들고 있을 수
    // 있고, 그것을 보내면 DB가 그날 전체를 거부한다.
    const itemIds = [...selectedIds]

    return new Promise((resolve) => {
      submitWears.mutate(
        { wornOn: selecting.wornOn, itemIds },
        {
          onSuccess: () => {
            closeWearDraft()
            resolve({ kind: 'saved', count: itemIds.length })
          },
          /**
           * `23503` — 선택에 든 옷이 DB에서 사라졌다. 이 기기가 보지 못한 삭제(다른 기기)에서만
           * 닿는다.
           *
           * 갱신이 없으면 `staleTime` 동안 컬렉션이 틀린 채로 남아 버튼이 매번 똑같이
           * 실패한다 — 이 뮤테이션은 아무것도 무효화하지 않는다. `knownIds`가 옷장에서
           * 파생되므로 기다려야 선택이 실제로 줄고, 실패한 갱신도 말할 수 있다.
           */
          onError: async (error) => {
            if (!hasErrorCode(error, '23503')) {
              resolve({ kind: 'failed', error })
              return
            }
            setRecovering(true)
            try {
              // `refetch`는 거부하지 않고 실패를 실어 resolve하지만, 그것이 react-query 옵션
              // 하나로 뒤집힐 수 있다.
              const result = await refetch().catch(() => null)
              resolve({ kind: 'stale', reloaded: result != null && !result.isError })
            } finally {
              setRecovering(false)
            }
          },
        },
      )
    })
  }

  return {
    canRecord,
    /** 진행 중인 선택. 없으면 null — 이것이 곧 모드다. */
    selecting,
    recordedIds,
    selectedIds,
    submitting: submitWears.isPending || recovering,
    start,
    toggle: toggleWearDraftItem,
    cancel: closeWearDraft,
    submit,
  }
}
