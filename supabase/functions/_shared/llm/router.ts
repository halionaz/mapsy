import { costOf } from './pricing.ts'
import {
  LLM_TIMEOUT_MS,
  type LlmRequest,
  type LlmResult,
  type Provider,
  PROVIDERS,
  type ProviderReply,
  type Route,
} from './types.ts'

/**
 * 회사·모델·effort를 문자열 한 줄로 바꿔 끼운다. 작업은 기본 경로를 코드에 두고, 배포 없이
 * 바꿀 때는 환경 변수로 덮는다(`import-product`의 `IMPORT_PRODUCT_ROUTE`).
 *
 * 한 회사가 실패하면 다른 회사로 넘기지 않는다 — 이 작업들은 LLM 없이도 규칙의 결과로 돌아갈
 * 수 있다. 품질 차이가 실패보다 커지면 경로 목록으로 바꾼다.
 */

type Call = (
  route: Route,
  request: LlmRequest,
  apiKey: string,
  signal: AbortSignal,
) => Promise<ProviderReply>

/**
 * effort는 그 회사의 이름 그대로다. `off`는 추론을 끈다(Gemini는 끄는 값이 없어 가장 낮은 값).
 * SDK는 쓸 때 불러온다 — 함수가 실제로 부르는 회사 하나만 콜드 스타트에 실린다.
 */
const ADAPTERS: Record<
  Provider,
  { efforts: readonly string[]; keyEnv: string; load: () => Promise<Call> }
> = {
  anthropic: {
    efforts: ['off', 'low', 'medium', 'high'],
    keyEnv: 'ANTHROPIC_API_KEY',
    load: async () => (await import('./providers/anthropic.ts')).callAnthropic,
  },
  openai: {
    efforts: ['off', 'minimal', 'low', 'medium', 'high'],
    keyEnv: 'OPENAI_API_KEY',
    load: async () => (await import('./providers/openai.ts')).callOpenAI,
  },
  google: {
    efforts: ['off', 'minimal', 'low', 'medium', 'high'],
    keyEnv: 'GEMINI_API_KEY',
    load: async () => (await import('./providers/google.ts')).callGoogle,
  },
}

/** `anthropic/claude-haiku-5-5/low` → Route. 모르는 회사나 그 회사에 없는 effort면 던진다. */
export function parseRoute(value: string): Route {
  const [provider, model, effort, ...rest] = value.trim().split('/')
  if (!PROVIDERS.includes(provider as Provider) || !model || !effort || rest.length > 0) {
    throw new Error(`경로는 provider/model/effort: ${value}`)
  }
  const route = { provider: provider as Provider, model, effort }
  if (!ADAPTERS[route.provider].efforts.includes(effort)) {
    throw new Error(
      `${provider}의 effort는 ${ADAPTERS[route.provider].efforts.join('|')}: ${value}`,
    )
  }
  return route
}

/** 경로의 회사 키를 담는 환경 변수 이름. 함수가 뜰 때 키가 있는지 보는 데 쓴다. */
export function apiKeyEnv(route: Route): string {
  return ADAPTERS[route.provider].keyEnv
}

export function formatRoute(route: Route): string {
  return `${route.provider}/${route.model}/${route.effort}`
}

/**
 * 회사의 API 에러는 그대로 던진다 — 재시도는 회사마다 한 번(SDK의 `maxRetries`, Gemini는
 * `providers/retry.ts`). 마감(`LLM_TIMEOUT_MS`)은 재시도까지 합친 전체에 건다.
 */
export async function callLlm(
  route: Route,
  request: LlmRequest,
  env: (name: string) => string | undefined,
): Promise<LlmResult> {
  const adapter = ADAPTERS[route.provider]
  const apiKey = env(adapter.keyEnv)
  if (!apiKey) throw new Error(`${adapter.keyEnv}가 없음`)

  const call = await adapter.load()
  const started = performance.now()
  const reply = await call(route, request, apiKey, AbortSignal.timeout(LLM_TIMEOUT_MS))
  const latencyMs = Math.round(performance.now() - started)

  return {
    route: formatRoute(route),
    output: reply.incomplete ? null : parseJson(reply.text),
    incomplete: reply.incomplete,
    usage: reply.usage,
    latencyMs,
    costUsd: costOf(route, reply.usage),
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
