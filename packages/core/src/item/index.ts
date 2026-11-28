/**
 * 옷 엔티티 중 플랫폼과 무관한 쪽 — 도메인 타입, 옷장 읽기, 행 ↔ 도메인 변환.
 *
 * 쓰기(등록·편집·삭제 뮤테이션과 사진 업로드)는 아직 웹에 있다. 변환 함수와 `coverOf`가
 * 공개인 것은 그 쓰기 경로가 쓰기 때문이고, 쓰기가 이리 오면 다시 안으로 들인다.
 * `fetchWardrobe`는 `useWardrobe`를 거쳐서만 닿는다.
 */

export type { Item, ItemDraft, ItemImage, ItemStatus, ItemWithImages, WardrobeItem } from './types'

export { coverOf } from './cover'
export { toItem, toItemImage, toItemInsert, toItemUpdate } from './mapRow'
export { wardrobeKeys } from './queryKeys'
export { groupSections, type WardrobeSection } from './sections'
export { useWardrobe } from './useWardrobe'
