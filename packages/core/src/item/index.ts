/**
 * 옷 엔티티 — 도메인 타입, 옷장 읽기, 그리고 쓰기 전부(등록·편집·즐겨찾기·처분·삭제).
 *
 * 앱에 남은 것은 사진을 *만드는* 일뿐이다(웹은 캔버스, 네이티브는 expo-image-manipulator).
 * 만든 사진은 `UploadablePhoto`로 넘어오고, 올리고 행을 쓰는 것은 여기 하나다.
 * `fetchWardrobe`와 행 ↔ 도메인 변환은 안에서만 쓴다.
 */

export type { Item, ItemDraft, ItemImage, ItemStatus, ItemWithImages, WardrobeItem } from './types'

export { coverOf } from './cover'
export { optionalText, parsePrice, parseTags, priceProblem, tagProblem } from './formRules'
// DB 상한의 사본은 `../config`에 있다. 폼이 쓰던 이름 그대로 여기서도 연다.
export { LIMITS, MAX_PHOTOS } from '../config'
export {
  useCreateItem,
  // 화면이 아니라 `@mapsy/core/item-delete`가 쓴다 — 이것만으로는 착용 기록 캐시가 남는다.
  useDeleteItemRow,
  useDiscardUpload,
  useIsSavingItem,
  useRetryUpload,
  useSetFavorite,
  useSetStatus,
  useUpdateItem,
} from './mutations'
export {
  // 화면이 아니라 `@mapsy/core/auth`의 `useAuthListener`가 세션이 끝날 때 부른다.
  forgetPendingUploads,
  usePendingUploads,
  type PendingUpload,
} from './pendingUploads'
export type { UploadablePhoto } from './photo'
export { photoEntryKey, samePhotoList, storedPhotoEntries, type PhotoEntry } from './photoEntries'
export { wardrobeKeys } from './queryKeys'
export { groupSections, type WardrobeSection } from './sections'
export { useWardrobe } from './useWardrobe'
