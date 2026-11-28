/**
 * 옷 엔티티 중 웹에만 있는 쪽 — 사진을 올리는 쓰기(등록·편집), 업로드 대기열, 사진 폼 항목, 카드.
 *
 * 이 폴더 밖에서는 `@/entities/item`까지만 import한다. 그래야 `api/`·`model/`·`ui/`를
 * 호출부를 건드리지 않고 재배치할 수 있고, 내부인 것은 내부로 남는다.
 *
 * 도메인 타입과 옷장 읽기(`useWardrobe`)는 `@mapsy/core/item`에 있고 여기서 다시 내보내지
 * 않는다 — 규칙은 README의 "core" 절.
 */

export {
  photoEntryKey,
  samePhotoList,
  storedPhotoEntries,
  type PhotoEntry,
} from './model/photoEntries'

export { useCreateItem, useDiscardUpload, useRetryUpload, useUpdateItem } from './model/queries'

export { usePendingUploads, type PendingUpload } from './model/pendingUploads'

export { CardSkeleton, ItemCard, PendingCard, SelectableItemCard } from './ui/ItemCard'
