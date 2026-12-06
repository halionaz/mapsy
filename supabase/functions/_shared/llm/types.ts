/**
 * LLM 라우터의 공통 모양. 작업(예: `import-product`)은 이 모양으로만 말하고, 어느 회사의 어느
 * 모델인지는 `Route` 한 줄이 정한다.
 */

export const PROVIDERS = ['anthropic', 'openai', 'google'] as const
export type Provider = (typeof PROVIDERS)[number]

/**
 * `provider/model/effort`. effort는 회사마다 이름이 달라 그 회사의 값을 그대로 쓴다
 * (`router.ts`의 `ADAPTERS[*].efforts`). `off`는 어느 회사든 추론을 끈다.
 */
export interface Route {
  provider: Provider
  model: string
  effort: string
}

export interface LlmImage {
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'
  /** base64 */
  data: string
}

/** 사용자 메시지의 조각. 순서대로 실린다 — 사진마다 앞에 번호 글을 둘 수 있게. */
export type LlmPart = { text: string } | { image: LlmImage }

export interface LlmRequest {
  system: string
  parts: LlmPart[]
  /** 출력의 JSON 스키마. 세 회사의 구조화 출력이 공통으로 받는 부분집합으로 쓴다. */
  schema: { name: string; schema: Record<string, unknown> }
  /** 사진을 얼마나 자세히 볼지. 회사마다 사진당 토큰이 크게 달라 비용에 직결된다. */
  imageDetail: 'low' | 'high'
  maxOutputTokens: number
}

/** 회사마다 세는 법이 달라 하나로 맞춘다. */
export interface LlmUsage {
  /** 캐시에서 읽은 것을 포함한 입력 전체. */
  input: number
  cachedInput: number
  /** 추론을 포함한 출력 전체 — 추론도 출력 단가로 과금된다. */
  output: number
  reasoning: number
}

/** 회사 어댑터가 돌려주는 것. */
export interface ProviderReply {
  text: string
  usage: LlmUsage
  /** 출력이 잘렸거나 거절당했으면 그 이유. 정상 종료면 null. */
  incomplete: string | null
}

export interface LlmResult {
  route: string
  /** 파싱한 JSON. 잘렸거나, 거절당했거나, JSON이 아니면 null. */
  output: unknown
  incomplete: string | null
  usage: LlmUsage
  latencyMs: number
  /** 가격표에 없는 모델이면 null. */
  costUsd: number | null
}

/**
 * 회사 호출의 마감 — 재시도까지 합친 전체에 건다(`callLlm`이 신호로 넘긴다). 평가에서 p95가 6초였다.
 * 이것이 없으면 SDK 기본값(10분, Gemini는 무기한) 동안 함수가 붙잡혀, 앱이 규칙의 초깃값으로
 * 넘어가지 못한다. 앱은 여기에 사진 받기(최대 5초)를 더한 만큼 기다린다.
 */
export const LLM_TIMEOUT_MS = 15_000
