import { signPaths } from '../storage'
import { getSupabase, warnIfTruncated } from '../supabase'
import { coverOf } from './cover'
import { toItem, toItemImage } from './mapRow'
import type { WardrobeItem } from './types'

/**
 * 옷장 전량 로드 — 옷, 사진, 그리고 서명된 커버 썸네일.
 *
 * 읽기에는 소유자 조건이 없다. 정책이 이미 모든 행을 auth.uid()로 좁히고, 클라이언트에서
 * 그것을 되풀이하면 보안이 DB가 아니라 여기 있는 것처럼 보인다.
 */

/**
 * 전량 로드의 상한. 옆의 `count: 'exact'`가 무엇을 위한 것인지는 `warnIfTruncated`에 있다.
 *
 * PRD §8.4이 서버 사이드 필터링으로 넘어갈 지점을 옷 1,000벌쯤으로 잡으므로 그 조금
 * 위에 둔다 — 여기 닿았다는 것은 고장이 아니라 방식을 넘어섰다는 뜻이다.
 */
const ITEM_FETCH_LIMIT = 2000
const IMAGE_FETCH_LIMIT = ITEM_FETCH_LIMIT * 5

export async function fetchWardrobe(): Promise<WardrobeItem[]> {
  const supabase = getSupabase()

  const [itemsResult, imagesResult] = await Promise.all([
    supabase
      .from('items')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(ITEM_FETCH_LIMIT),
    supabase
      .from('item_images')
      .select('*', { count: 'exact' })
      .order('sort_order')
      .limit(IMAGE_FETCH_LIMIT),
  ])

  if (itemsResult.error) throw itemsResult.error
  if (imagesResult.error) throw imagesResult.error

  warnIfTruncated(itemsResult.data?.length ?? 0, itemsResult.count, '아이템')
  warnIfTruncated(imagesResult.data?.length ?? 0, imagesResult.count, '사진')

  const imagesByItem = new Map<string, ReturnType<typeof toItemImage>[]>()
  for (const row of imagesResult.data ?? []) {
    const image = toItemImage(row)
    const list = imagesByItem.get(image.itemId)
    if (list) list.push(image)
    else imagesByItem.set(image.itemId, [image])
  }

  const items = (itemsResult.data ?? []).map((row) => ({
    ...toItem(row),
    images: imagesByItem.get(row.id) ?? [],
  }))

  // 커버 전부를 한 번에 서명한다 — 비용은 경로 수가 아니라 왕복이다.
  const coverPaths = items
    .map((item) => coverOf(item.images)?.thumbPath)
    .filter((path): path is string => Boolean(path))

  const signed = await signPaths(coverPaths)

  return items.map((item) => {
    const cover = coverOf(item.images)
    return { ...item, coverUrl: cover ? (signed.get(cover.thumbPath) ?? null) : null }
  })
}
