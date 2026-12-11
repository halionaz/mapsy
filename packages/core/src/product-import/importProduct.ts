import { FunctionsHttpError } from '@supabase/supabase-js'

import { getSupabase } from '../supabase'
import { applyJudgment, parseImportJudgment } from './judgment'
import type { ImportedProduct, ProductReading } from './readProductPage'

/**
 * 서버 판단을 기다리는 한도. 함수는 사진 받기(5초)와 모델(15초) 안에 끝난다 — 그 위에 로그인
 * 확인과 왕복의 여유.
 */
const JUDGE_TIMEOUT_MS = 25_000

export interface ImportOutcome {
  product: ImportedProduct
  /**
   * 오늘 판단을 다 써서(함수의 429, 하루 30번) 규칙으로만 채웠다. 다른 실패와 달리 알린다 —
   * 이유를 모르면 같은 링크를 다시 넣어도 똑같이 덜 채워지는 것을 고장으로 읽는다.
   */
  dailyLimitReached: boolean
  /** 판단을 받았다. 아니면 규칙으로만 읽은 것이라, 상품 페이지가 맞는지 아무도 보지 않았다. */
  judged: boolean
}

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
): Promise<ImportOutcome | null> {
  let data: unknown = null
  let dailyLimitReached = false
  try {
    const response = await getSupabase().functions.invoke('import-product', {
      body: reading.request,
      timeout: JUDGE_TIMEOUT_MS,
      signal,
    })
    if (await isDailyLimit(response.error)) dailyLimitReached = true
    else if (response.error) console.warn('상품 판단 실패:', response.error)
    else data = response.data
  } catch (error) {
    console.warn('상품 판단 실패:', error)
  }
  const judgment = judgmentOf(reading, data)
  const product = judgment ? applyJudgment(reading, judgment) : rulesOnly(reading)
  return product && { product, dailyLimitReached, judged: judgment !== null }
}

/** 상태만 보지 않는다 — 플랫폼이 낸 429(요청 과다)를 "오늘 다 썼다"로 알리지 않게. */
export async function isDailyLimit(error: unknown): Promise<boolean> {
  if (!(error instanceof FunctionsHttpError)) return false
  // core는 DOM 타입 없이 돈다(`lib: ES2023`) — 쓰는 것만 적는다.
  const response = error.context as { status: number; json(): Promise<unknown> }
  if (response.status !== 429) return false
  const body: unknown = await response.json().catch(() => null)
  return (body as { error?: unknown } | null)?.error === 'daily_limit'
}

/** 함수의 응답(`{ judgment, imageCount }`)을 얹는다. 사진 수는 응답이 아니라 보낸 요청의 것으로 본다. */
export function judgedProduct(reading: ProductReading, data: unknown): ImportedProduct | null {
  const judgment = judgmentOf(reading, data)
  return judgment ? applyJudgment(reading, judgment) : rulesOnly(reading)
}

function judgmentOf(reading: ProductReading, data: unknown) {
  return typeof data === 'object' && data !== null
    ? parseImportJudgment((data as { judgment?: unknown }).judgment, reading.request.images.length)
    : null
}

function rulesOnly(reading: ProductReading): ImportedProduct {
  return { ...reading.prefill, imageUrls: reading.prefill.imageUrls.slice(0, 1) }
}
