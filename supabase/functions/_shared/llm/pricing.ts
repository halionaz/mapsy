import type { LlmUsage, Route } from './types.ts'

/** 1M 토큰당 달러. `cachedInput`이 없으면 캐시 읽기도 입력 단가로 셈한다(상한 추정). */
interface Price {
  input: number
  cachedInput?: number
  output: number
}

/**
 * 공식 가격 페이지 기준, 2026-12-06 확인. 가격이 바뀌면 여기만 고친다.
 *
 * - Anthropic: Haiku 5.5는 프롬프트 100K 토큰 이하 구간(이 작업은 그 아래다).
 * - Google: 유료 티어(무료 티어는 입력을 제품 개선에 쓴다). Gemini 3.8 Flash는 2027-01-01부터
 *   1.50 / 7.50으로 오른다 — 오른 값으로 적어 둔다.
 */
const PRICES: Record<string, Price> = {
  'anthropic/claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'anthropic/claude-sonnet-5-5': { input: 2, cachedInput: 0.1, output: 10 },
  'openai/gpt-5-nano': { input: 0.05, output: 0.4 },
  'openai/gpt-6-luna': { input: 0.1, output: 0.5 },
  'openai/gpt-6.2-sol': { input: 2, output: 10 },
  'google/gemini-3.1-flash-lite': { input: 0.25, output: 1.5 },
  'google/gemini-3.8-flash': { input: 1.5, output: 7.5 },
}

export function costOf(route: Route, usage: LlmUsage): number | null {
  const price = PRICES[`${route.provider}/${route.model}`]
  if (!price) return null
  const fresh = usage.input - usage.cachedInput
  const cached = usage.cachedInput * (price.cachedInput ?? price.input)
  return (fresh * price.input + cached + usage.output * price.output) / 1_000_000
}
