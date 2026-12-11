import {
  createClient,
  isAuthApiError,
  isAuthSessionMissingError,
} from 'npm:@supabase/supabase-js@2.111.0'

import { fetchImages, readCapped } from '../_shared/llm/images.ts'
import { apiKeyEnv, parseRoute } from '../_shared/llm/router.ts'
import { judge, parseImportRequest, PROMPTS } from './task.ts'

/**
 * 앱이 기기 웹뷰에서 모은 상품 페이지(`ImportRequest`)를 LLM에 보여 판단(`ImportJudgment`)을
 * 받는다. 판단의 검증과 적용은 앱이 core의 `parseImportJudgment`·`applyJudgment`로 한다 —
 * 여기서 실패하면 앱은 규칙으로 채운 초깃값을 그대로 쓴다.
 *
 * 모델과 프롬프트는 배포 없이 바꾼다: `IMPORT_PRODUCT_ROUTE`(예: `google/gemini-3.1-flash-lite/minimal`),
 * `IMPORT_PRODUCT_PROMPT`(예: `v1`). 무엇이 나은지는 `eval/`이 잰다.
 *
 * 응답: 200 `{ judgment, imageCount }` · 400 요청 모양이 아니다 · 401 세션이 아니다(익명 포함) ·
 * 429 오늘 쓸 수 있는 만큼 썼다(`DAILY_LIMIT`) · 502 모델이 답하지 않았거나(마감 포함) 답이
 * JSON이 아니다. 판단은 앱의 core가 검증한다 — 서버는 각 키를 스키마의 값으로 좁히고
 * 길이·개수를 묶는다(`boundJudgment`).
 */

/**
 * 평가(`eval/`) 결과로 고른다. 바꿀 때 eval 결과 파일 이름을 커밋 메시지에 남긴다.
 * 2026-12-06 평가 세트 35건, 사진 5장(결과 `2026-12-06T13-04-32-024Z-…-img5.json`): 상품 판별
 * 35/35·카테고리 33/33·대표색 30/31·첫 사진 33/33·브랜드 23/23, 건당 $0.0011, p50 1.8초·p95 4.6초.
 * 무료 등급에서는 실행마다 0~1건이 15초 마감에 걸려 규칙으로 떨어진다. 상품 아님을 가려야 하는
 * 사례는 아직 두 건뿐이고, 이보다 비싼 모델은 끝까지 재지 못했다(3.8 Flash는 무료 한도에 걸림).
 */
const DEFAULT_ROUTE = 'google/gemini-3.1-flash-lite/minimal'
/**
 * v2는 v1에 계절과 "자체제작이면 쇼핑몰(입점몰이면 판매자)이 브랜드"를 더했다. 2026-12-12 무료 등급
 * 평가는 모델 과부하(503)로 사례 일부만 답을 받았다 — 받은 것에서 계절은 대부분 맞고(긴소매 티를
 * 비운 것 하나), 나머지 항목은 v1과 같은 자리에서 맞고 틀렸다.
 */
const DEFAULT_PROMPT = 'v2'

/**
 * 한 사람이 하루(서울 기준)에 부를 수 있는 횟수. 건당 약 $0.0011이라 매일 다 써도 한 달에 1달러
 * 남짓이다. 넘으면 앱은 규칙으로만 채운다. 셈은 `take_import_product_call`(DB)이 한다.
 */
const DAILY_LIMIT = 30

/** 정상 요청은 20KB 남짓이다(글 4000자, 사진 주소 5개). 큰 본문은 다 읽기 전에 끊는다. */
const MAX_BODY_BYTES = 64 * 1024

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function reply(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

function secretKey(): string {
  const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>
  const key = keys.default
  if (!key) throw new Error('SUPABASE_SECRET_KEYS에 default 키가 없음')
  return key
}

// 잘못된 설정은 요청마다 사진을 받은 뒤가 아니라 함수가 뜰 때 드러나게.
const route = parseRoute(Deno.env.get('IMPORT_PRODUCT_ROUTE') ?? DEFAULT_ROUTE)
const promptVersion = Deno.env.get('IMPORT_PRODUCT_PROMPT') ?? DEFAULT_PROMPT
if (!PROMPTS[promptVersion]) throw new Error(`프롬프트 ${promptVersion}가 없음`)
if (!Deno.env.get(apiKeyEnv(route))) throw new Error(`${apiKeyEnv(route)}가 없음`)

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' })

  const jwt = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!jwt) return reply(401, { error: 'unauthorized' })
  // 게이트웨이의 JWT 검사는 끄고 Auth 서버에 묻는다 — 이유는 `delete-account`와 같다.
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await admin.auth.getUser(jwt)
  if (!data.user) {
    if (isAuthApiError(error) || isAuthSessionMissingError(error)) {
      return reply(401, { error: 'unauthorized' })
    }
    return reply(502, { error: 'auth_unavailable' })
  }
  // 앱은 익명 로그인을 쓰지 않는다. 켜지더라도 익명 세션은 얼마든지 새로 만들 수 있어, 호출
  // 상한을 계정에 거는 의미가 없어진다.
  if (data.user.is_anonymous) return reply(401, { error: 'unauthorized' })

  // 받는 도중 끊긴 연결은 던진다 — 모양이 틀린 요청과 같이 400으로.
  const body = await readCapped(request, MAX_BODY_BYTES).catch(() => null)
  const importRequest = parseImportRequest(body && parseJson(new TextDecoder().decode(body)))
  if (!importRequest) return reply(400, { error: 'bad_request' })

  // 모양을 본 뒤에 센다 — 잘못된 요청은 비용이 들지 않는다. 모델이 실패한 호출도 센다: 실패도
  // 사진을 받고 모델을 부른 뒤의 일이고, 되돌려 주면 실패를 일으키는 요청으로 상한을 넘을 수 있다.
  const { data: allowed, error: quotaError } = await admin.rpc('take_import_product_call', {
    p_user_id: data.user.id,
    p_daily_limit: DAILY_LIMIT,
  })
  if (quotaError) {
    console.error('import-product quota', quotaError)
    return reply(502, { error: 'quota_unavailable' })
  }
  if (allowed !== true) return reply(429, { error: 'daily_limit' })

  try {
    const images = await fetchImages(importRequest.images)
    const { judgment, result } = await judge(importRequest, images, {
      route,
      promptVersion,
      imageDetail: 'low',
      env: (name) => Deno.env.get(name),
    })
    // 비용 추적용 한 줄. 페이지 내용과 사용자 id는 싣지 않는다.
    console.log(
      JSON.stringify({
        task: 'import-product',
        route: result.route,
        prompt: promptVersion,
        images: images.filter(Boolean).length,
        usage: result.usage,
        costUsd: result.costUsd,
        latencyMs: result.latencyMs,
        incomplete: result.incomplete,
      }),
    )
    if (judgment === null) return reply(502, { error: 'no_judgment' })
    return reply(200, { judgment, imageCount: importRequest.images.length })
  } catch (failure) {
    console.error('import-product', failure)
    return reply(502, { error: 'llm_failed' })
  }
})

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
