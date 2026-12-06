import {
  createClient,
  isAuthApiError,
  isAuthSessionMissingError,
} from 'npm:@supabase/supabase-js@2.111.0'

import { deleteAccount } from './deleteAccount.ts'

/**
 * 호출한 사람의 계정을 지운다(PRD §6.4, App Review 5.1.1(v)).
 *
 * 누구의 계정인지는 요청 본문이 아니라 `Authorization`의 세션이 정한다 — 남의 id를 보낼 자리가
 * 없다. 게이트웨이의 JWT 검사는 끄고(`--no-verify-jwt`) 여기서 Auth 서버에 묻는다. 이 프로젝트의
 * 세션은 비대칭 서명 키로 서명되는데, 게이트웨이 검사는 예전 대칭 키를 전제한다.
 *
 * 비밀 키는 함수 런타임이 넣어 주는 `SUPABASE_SECRET_KEYS`에서 읽는다. 앱에는 절대 실리지 않는다.
 *
 * 응답:
 * - 200 지웠다.
 * - 410 이 세션의 계정이 이미 없다 — 앞선 요청이 지웠는데 응답이 유실된 경우다. 앱은 성공으로 본다.
 * - 401 세션이 아니다. 502 Auth 서버에 닿지 못했다. 500 지우다 실패했다(계정은 남는다).
 */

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

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' })

  const jwt = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!jwt) return reply(401, { error: 'unauthorized' })

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data, error } = await admin.auth.getUser(jwt)
  if (!data.user) {
    // Auth 서버는 서명과 만료를 확인한 뒤에야 "그 사람이 없다"(`user_not_found`)고 답한다 — 지운 계정의
    // 아직 살아 있는 세션이다. 거절(그 밖의 `AuthApiError`, 폐기된 세션의 `AuthSessionMissingError`)은
    // 401, 닿지 못한 것은 502 — 앞의 것과 섞으면 앱이 둘을 구분할 수 없다.
    if (isAuthApiError(error) && error.code === 'user_not_found') {
      return reply(410, { error: 'account_gone' })
    }
    if (isAuthApiError(error) || isAuthSessionMissingError(error)) {
      return reply(401, { error: 'unauthorized' })
    }
    return reply(502, { error: 'auth_unavailable' })
  }

  try {
    await deleteAccount(admin, data.user.id)
    return reply(200, { deleted: true })
  } catch (failure) {
    // 사용자에게는 이유를 싣지 않는다 — 앱이 한국어 한 문장으로 말한다. 이유는 함수 로그에.
    console.error('delete-account', data.user.id, failure)
    return reply(500, { error: 'delete_failed' })
  }
})
