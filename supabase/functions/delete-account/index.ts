import { createClient } from 'npm:@supabase/supabase-js@2.111.0'

import { deleteAccount } from './deleteAccount.ts'

/**
 * 호출한 사람의 계정을 지운다(PRD §6.4, App Review 5.1.1(v)).
 *
 * 누구의 계정인지는 요청 본문이 아니라 `Authorization`의 세션이 정한다 — 남의 id를 보낼 자리가
 * 없다. 게이트웨이의 JWT 검사는 끄고(`--no-verify-jwt`) 여기서 Auth 서버에 묻는다. 이 프로젝트의
 * 세션은 비대칭 서명 키로 서명되는데, 게이트웨이 검사는 예전 대칭 키를 전제한다.
 *
 * 비밀 키는 함수 런타임이 넣어 주는 `SUPABASE_SECRET_KEYS`에서 읽는다. 앱에는 절대 실리지 않는다.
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
  if (error || !data.user) return reply(401, { error: 'unauthorized' })

  try {
    await deleteAccount(admin, data.user.id)
    return reply(200, { deleted: true })
  } catch (failure) {
    // 사용자에게는 이유를 싣지 않는다 — 앱이 한국어 한 문장으로 말한다. 이유는 함수 로그에.
    console.error('delete-account', data.user.id, failure)
    return reply(500, { error: 'delete_failed' })
  }
})
