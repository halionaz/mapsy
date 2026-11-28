/**
 * 커버는 `sort_order`가 가장 작은 것이지, 글자 그대로 0이 아니다.
 *
 * `set_item_images`가 위치로 번호를 매기니 보통은 같지만, "0번 아니면 없음"으로 읽으면
 * 어떤 틈이든 사진은 있는데 썸네일이 빈 카드가 된다.
 *
 * 옷장 로드와 웹의 쓰기 경로(등록·사진 편집)가 같은 규칙으로 커버를 서명해야 해서 공개한다 —
 * 둘이 다르게 고르면 저장 직후의 격자와 새로고침 뒤의 격자가 다른 사진을 그린다.
 */
export function coverOf<T extends { sortOrder: number }>(images: T[]): T | undefined {
  return images.reduce<T | undefined>(
    (lowest, image) => (!lowest || image.sortOrder < lowest.sortOrder ? image : lowest),
    undefined,
  )
}
