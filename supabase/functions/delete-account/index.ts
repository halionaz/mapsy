import { createClient, isAuthApiError } from 'npm:@supabase/supabase-js@2.111.0'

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

type AuthAdmin = ReturnType<typeof createClient>['auth']

/**
 * 세션이 거절된 이유가 계정이 없어서인지. JWT의 `sub`를 검증 없이 읽지만, 그것으로 하는 일은 그 id의
 * 계정이 *없다*고 답하는 것뿐이다 — 아무것도 지우지 않는다.
 */
async function isGone(admin: { auth: AuthAdmin }, jwt: string): Promise<boolean> {
  const sub = subjectOf(jwt)
  if (!sub) return false
  const { data, error } = await admin.auth.admin.getUserById(sub)
  return !data.user && isAuthApiError(error) && error.status === 404
}

function subjectOf(jwt: string): string | null {
  try {
    const payload = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const sub = (JSON.parse(atob(payload)) as { sub?: unknown }).sub
    return typeof sub === 'string' ? sub : null
  } catch {
    return null
  }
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
    // 닿지 못한 것과 거절된 것을 가른다 — 앞의 것을 401로 말하면 앱이 둘을 구분할 수 없다.
    if (error && !isAuthApiError(error)) return reply(502, { error: 'auth_unavailable' })
    return (await isGone(admin, jwt))
      ? reply(410, { error: 'account_gone' })
      : reply(401, { error: 'unauthorized' })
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
