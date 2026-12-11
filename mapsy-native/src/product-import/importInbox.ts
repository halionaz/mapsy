import type { UploadablePhoto } from '@mapsy/core/item'
import type { ImportedProduct } from '@mapsy/core/product-import'

/**
 * 링크 화면(`app/items/import`)이 등록 폼에 넘기는 것. 받아 둔 사진은 라우트 파라미터에 실을 수
 * 없어 여기에 둔다. 폼은 열릴 때와, 이미 열려 있으면 들어올 때 꺼내 간다.
 */
export interface ImportResult {
  product: ImportedProduct
  photos: UploadablePhoto[]
  /** 오늘 판단을 다 써서 규칙으로만 채웠다(`ImportOutcome`). */
  dailyLimitReached: boolean
}

let held: ImportResult | null = null
const listeners = new Set<() => void>()

export function deliverImport(result: ImportResult): void {
  // 꺼내 가지 않은 앞의 것은 버려진 것이다 — 임시 파일을 지운다.
  for (const photo of held?.photos ?? []) photo.release()
  held = result
  for (const listener of listeners) listener()
}

/** 한 번 꺼내면 비운다 — 같은 결과로 폼을 두 번 덮지 않게. */
export function takeImport(): ImportResult | null {
  const result = held
  held = null
  return result
}

export function subscribeImport(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
