/**
 * 옷 엔티티 중 플랫폼과 무관한 쪽 — 도메인 타입, 옷장 읽기, 행 ↔ 도메인 변환, 사진 없는 쓰기
 * (즐겨찾기·처분·삭제).
 *
 * 등록·편집은 사진 업로드와 함께 아직 웹에 있다. 변환 함수와 `coverOf`, 캐시 도우미
 * (`patchWardrobe`·`useWardrobeCachePatch`)가 공개인 것은 그 쓰기 경로가 쓰기 때문이고,
 * 쓰기가 이리 오면 다시 안으로 들인다. `fetchWardrobe`는 `useWardrobe`를 거쳐서만 닿는다.
 */

export type { Item, ItemDraft, ItemImage, ItemStatus, ItemWithImages, WardrobeItem } from './types'

export { coverOf } from './cover'
export { toItem, toItemImage, toItemInsert, toItemUpdate } from './mapRow'
export {
  patchWardrobe,
  // 화면이 아니라 `@mapsy/core/item-delete`가 쓴다 — 이것만으로는 착용 기록 캐시가 남는다.
  useDeleteItemRow,
  useSetFavorite,
  useSetStatus,
  useWardrobeCachePatch,
} from './mutations'
export { wardrobeKeys } from './queryKeys'
export { groupSections, type WardrobeSection } from './sections'
export { useWardrobe } from './useWardrobe'
