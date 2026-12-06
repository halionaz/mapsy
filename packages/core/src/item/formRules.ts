import { LIMITS } from '../config'

/**
 * 등록·편집 폼이 입력을 읽는 법과 막는 기준 — 웹과 네이티브의 폼이 같은 것을 쓴다. 한쪽만 고치면
 * 같은 옷이 한 앱에서는 저장되고 다른 앱에서는 막힌다.
 *
 * 필수(사진·이름·카테고리)는 여기 없다. 빠졌는지는 폼이 한 줄로 안다.
 */

/**
 * 선택 칸의 글자를 저장할 값으로 — 앞뒤 공백을 떼고, 남는 것이 없으면 null. 공백만 친 메모가
 * "입력됨"으로 저장되면 상세에 빈 줄이 그려지고 검색에도 걸린다.
 */
export function optionalText(value: string): string | null {
  return value.trim() || null
}

/** `"출근용, #러닝"` → `['출근용', '러닝']`. 빈 조각은 버린다. */
export function parseTags(text: string): string[] {
  return text
    .split(',')
    .map((tag) => tag.trim().replace(/^#/, ''))
    .filter(Boolean)
}

/**
 * 숫자만 남겨 읽는다 — `"220,000원"`도 220000이다. 비면 null.
 *
 * 콤마·통화 기호를 거부하지 않는 것은 그것이 사람이 가격을 적는 방식이기 때문이다.
 */
export function parsePrice(text: string): number | null {
  const digits = text.replace(/[^\d]/g, '')
  return digits === '' ? null : Number(digits)
}

/** 태그가 DB 제약(`items_tags_*`)을 넘는지. 넘으면 그 이유를 사람의 말로. */
export function tagProblem(tags: readonly string[]): string | null {
  if (tags.length > LIMITS.tagCount) return `태그는 최대 ${LIMITS.tagCount}개까지예요.`
  if (tags.some((tag) => tag.length > LIMITS.tagLength)) {
    return `태그 하나는 ${LIMITS.tagLength}자를 넘을 수 없어요.`
  }
  return null
}

/** 가격이 DB 제약(`items_price_max`)을 넘는지. */
export function priceProblem(price: number | null): string | null {
  return price != null && price > LIMITS.price ? '가격이 너무 커요.' : null
}
