import { useSyncExternalStore } from 'react'

import type { UploadablePhoto } from './photo'
import type { ItemDraft } from './types'

/**
 * 아직 서버에 닿지 않은 등록.
 *
 * 쿼리 캐시 밖에 두는 것은 의도다. 낙관적 엔트리로 캐시에 있던 시절, `useWardrobe`의
 * 응답이 그 배열을 통째로 갈아치워 어떤 갱신이든 진행 중인 등록을 지웠다. 카드가
 * 사라지고 재시도 버튼으로 가는 유일한 길도 함께 사라지는데, blob은 메모리에 닿을 수
 * 없는 채로 남았다.
 *
 * 여기 두면 갱신이 아예 무관해진다.
 *
 * 수명은 실행 하나까지다(웹은 탭, 네이티브는 앱이 떠 있는 동안). 완전한 오프라인 큐잉은 범위
 * 밖이고(PRD §8.5), 사진을 디스크에 남기는 것이 그 기능이다.
 */

export interface PendingUpload {
  tempId: string
  draft: ItemDraft
  photos: UploadablePhoto[]
  userId: string
  state: 'uploading' | 'failed'
  /** 왜 실패했는지. 카드가 "실패" 이상을 말할 수 있도록. */
  error?: string
}

let snapshot: PendingUpload[] = []
const listeners = new Set<() => void>()

function commit(next: PendingUpload[]) {
  snapshot = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function usePendingUploads(): PendingUpload[] {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => snapshot,
  )
}

export function getPending(tempId: string): PendingUpload | undefined {
  return snapshot.find((entry) => entry.tempId === tempId)
}

/** 최신이 먼저 — 옷장의 기본 순서와 같게. */
export function addPending(entry: PendingUpload): void {
  commit([entry, ...snapshot.filter((e) => e.tempId !== entry.tempId)])
}

export function markPendingState(
  tempId: string,
  state: PendingUpload['state'],
  error?: string,
): void {
  commit(snapshot.map((e) => (e.tempId === tempId ? { ...e, state, error } : e)))
}

/**
 * 항목을 지우고 사진의 미리보기를 놓는다(`UploadablePhoto.release`).
 *
 * 배열을 직접 거르지 않고 늘 여기를 거친다 — 놓지 않고 버려지는 사진이 없도록.
 */
export function removePending(tempId: string): void {
  const entry = getPending(tempId)
  if (!entry) return
  for (const photo of entry.photos) photo.release()
  commit(snapshot.filter((e) => e.tempId !== tempId))
}

/**
 * 전부 지운다 — 세션이 끝날 때. 대기열은 실행 하나를 사는 모듈 전역이라, 비우지 않으면 같은
 * 기기에서 다음에 로그인한 사람의 옷장 맨 앞에 앞 사람의 카드와 사진이 뜬다. 그 사람이 재시도를
 * 누르면 앞 사람의 경로로 올리려다 RLS에 막힌다.
 */
export function forgetPendingUploads(): void {
  for (const entry of snapshot) {
    for (const photo of entry.photos) photo.release()
  }
  commit([])
}
