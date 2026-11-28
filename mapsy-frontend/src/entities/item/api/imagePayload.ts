import type { PhotoEntry } from '../model/photoEntries'

/**
 * 올라간 사진이 무엇인지 — 어디에 놓이는지는 빼고. 위치는 호출부의 몫이다.
 *
 * interface가 아니라 타입 별칭이고 camelCase가 아니라 snake_case인 것은 같은 이유다.
 * 이 값은 행이나 RPC의 `jsonb` 인자로 그대로 펼쳐지고, `Json`이 요구하는 암묵적 인덱스
 * 시그니처는 별칭만 싣는다.
 */
export type UploadedImage = {
  id: string
  path: string
  thumb_path: string
  width: number
  height: number
}

/**
 * `set_item_images`가 받는 배열 — 폼의 순서에, 고른 항목마다 그 업로드가 만든 행을 끼운 것.
 *
 * `uploaded`가 고른 항목이 나온 순서대로라 둘을 나란히 걷는 것이 새 사진을 폼이 놓은
 * 자리에 놓는다. 여기를 틀려도 실패하지 않는다 — 화면과 다른 순서로 조용히 저장될 뿐이고,
 * 그 순서가 화면의 전부였다.
 */
export function toImagePayload(
  entries: readonly PhotoEntry[],
  uploaded: readonly UploadedImage[],
): ({ id: string } | UploadedImage)[] {
  let next = 0
  return entries.map((entry) =>
    entry.kind === 'stored' ? { id: entry.image.id } : uploaded[next++],
  )
}
