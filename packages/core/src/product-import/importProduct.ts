import { getSupabase } from '../supabase'
import { applyJudgment, parseImportJudgment } from './judgment'
import type { ImportedProduct, ProductReading } from './readProductPage'

/**
 * 서버 판단을 기다리는 한도. 함수는 사진 받기(5초)와 모델(15초) 안에 끝난다 — 그 위에 로그인
 * 확인과 왕복의 여유.
 */
const JUDGE_TIMEOUT_MS = 25_000

/**
 * 규칙으로 읽은 페이지에 서버의 판단(`import-product`)을 얹는다. null은 상품 페이지가 아니라는
 * 판단이다.
 *
 * 판단을 받지 못하면(함수가 없음·실패·시간 초과) 규칙의 초깃값이다 — 링크 등록은 LLM 없이도
 * 된다. 사람이 고칠 폼을 채우는 것이라, 이유를 알릴 만한 실패가 아니다. 다만 사진은 첫 장만:
 * 평가에서 규칙의 첫 사진은 33건 모두 맞았지만, 나머지에는 다른 상품·배너가 15번 섞였다.
 */
export async function importProduct(
  reading: ProductReading,
  signal?: AbortSignal,
): Promise<ImportedProduct | null> {
  let data: unknown = null
  try {
    const response = await getSupabase().functions.invoke('import-product', {
      body: reading.request,
      timeout: JUDGE_TIMEOUT_MS,
      signal,
    })
    if (response.error) console.warn('상품 판단 실패:', response.error)
    else data = response.data
  } catch (error) {
    console.warn('상품 판단 실패:', error)
  }
  return judgedProduct(reading, data)
}

/** 함수의 응답(`{ judgment, imageCount }`)을 얹는다. 사진 수는 응답이 아니라 보낸 요청의 것으로 본다. */
export function judgedProduct(reading: ProductReading, data: unknown): ImportedProduct | null {
  const judgment =
    typeof data === 'object' && data !== null
      ? parseImportJudgment(
          (data as { judgment?: unknown }).judgment,
          reading.request.images.length,
        )
      : null
  if (judgment) return applyJudgment(reading, judgment)
  return { ...reading.prefill, imageUrls: reading.prefill.imageUrls.slice(0, 1) }
}
