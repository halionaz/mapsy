import { randomUUID } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'

import { MAX_PHOTOS, type UploadablePhoto } from '@mapsy/core/item'
import { processPhoto } from '@/item-form/photo'

/**
 * 고른 상품 사진을 받아 폼의 사진으로. 앨범에서 고른 사진과 같은 길(`processPhoto`)이라 같은
 * 크기·형식으로 올라간다.
 *
 * 페이지 주소를 Referer로 붙인다 — 쇼핑몰 CDN에는 다른 곳에서 부른 사진을 막는 곳이 있고,
 * 웹뷰에서는 그 페이지가 불러서 보였다. 받지 못한 사진은 빼되 순서는 지킨다(첫 장이 대표).
 * 사진마다 폴더를 따로 두는 것은 파일 이름을 응답이 정해서다(같은 이름이 겹칠 수 있다).
 */
export async function downloadPhotos(
  urls: readonly string[],
  pageUrl: string,
  signal: AbortSignal,
): Promise<UploadablePhoto[]> {
  // core의 `newId`는 Supabase를 붙일 때 까는 `crypto`에 기댄다 — 여기는 expo-crypto를 바로 쓴다.
  const root = new Directory(Paths.cache, 'product-import', randomUUID())
  root.create({ intermediates: true })
  try {
    const files = await Promise.all(
      urls.slice(0, MAX_PHOTOS).map((url, index) => {
        const folder = new Directory(root, String(index))
        folder.create()
        return File.downloadFileAsync(url, folder, { headers: { Referer: pageUrl } }).catch(
          () => null,
        )
      }),
    )
    // 디코딩은 한 장씩 — 다섯 장을 한꺼번에 풀면 메모리가 튄다(`processPhoto`).
    const photos: UploadablePhoto[] = []
    for (const file of files) {
      if (!file || signal.aborted) continue
      try {
        photos.push(await processPhoto(file.uri))
      } catch (error) {
        console.warn('상품 사진을 처리하지 못함:', error)
      }
    }
    if (signal.aborted) {
      for (const photo of photos) photo.release()
      return []
    }
    return photos
  } finally {
    // 받은 원본은 `processPhoto`가 새로 쓴 파일과 따로다 — 이 폴더째 지운다.
    if (root.exists) root.delete()
  }
}
