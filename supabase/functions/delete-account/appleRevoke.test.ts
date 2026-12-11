import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19'

import {
  type AppleKey,
  appleKeyFromEnv,
  clientSecretFor,
  revokeAppleAuthorization,
} from './appleRevoke.ts'

/** 테스트마다 새 P-256 키 — Apple의 .p8과 같은 PKCS#8 PEM. */
async function testKey(): Promise<{ key: AppleKey; publicKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
  const body = btoa(String.fromCharCode(...der)).replace(/(.{64})/g, '$1\n')
  return {
    key: {
      teamId: 'TEAM123456',
      clientId: 'com.halion.mapsy',
      keyId: 'KEY1234567',
      privateKey: `-----BEGIN PRIVATE KEY-----\n${body}\n-----END PRIVATE KEY-----\n`,
    },
    publicKey: pair.publicKey,
  }
}

function decode(part: string): Uint8Array<ArrayBuffer> {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (c) =>
    c.charCodeAt(0),
  )
}

function idToken(sub: string): string {
  const payload = btoa(JSON.stringify({ sub })).replace(/=+$/, '')
  return `header.${payload}.signature`
}

/** Apple을 흉내 낸다. 받은 요청을 경로와 폼으로 남긴다. */
function fakeApple(responses: Record<string, Response>) {
  const calls: { path: string; form: Record<string, string> }[] = []
  const fetchFn = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname
    calls.push({ path, form: Object.fromEntries(init.body as URLSearchParams) })
    // 응답이 걸려도 삭제가 이어지도록 모든 요청에 시한이 있다.
    assertEquals(init.signal instanceof AbortSignal, true)
    return responses[path]
  }) as typeof fetch
  return { fetchFn, calls }
}

Deno.test('클라이언트 비밀은 그 키로 서명한 ES256 JWT다', async () => {
  const { key, publicKey } = await testKey()

  const jwt = await clientSecretFor(key, 1_700_000_000_000)
  const [header, payload, signature] = jwt.split('.')

  assertEquals(JSON.parse(new TextDecoder().decode(decode(header))), {
    alg: 'ES256',
    kid: 'KEY1234567',
  })
  assertEquals(JSON.parse(new TextDecoder().decode(decode(payload))), {
    iss: 'TEAM123456',
    iat: 1_700_000_000,
    exp: 1_700_000_300,
    aud: 'https://appleid.apple.com',
    sub: 'com.halion.mapsy',
  })
  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    publicKey,
    decode(signature),
    new TextEncoder().encode(`${header}.${payload}`),
  )
  assertEquals(valid, true)
})

Deno.test('시크릿에서 줄바꿈이 \\n 글자로 와도 키를 읽는다', async () => {
  const { key } = await testKey()
  await clientSecretFor({ ...key, privateKey: key.privateKey.replace(/\n/g, '\\n') })
})

Deno.test('코드를 토큰으로 바꾸고 갱신 토큰을 철회한다', async () => {
  const { key } = await testKey()
  const { fetchFn, calls } = fakeApple({
    '/auth/token': Response.json({
      access_token: 'access',
      refresh_token: 'refresh',
      id_token: idToken('apple-sub'),
    }),
    '/auth/revoke': new Response(null, { status: 200 }),
  })

  await revokeAppleAuthorization(key, 'code-1', ['apple-sub'], fetchFn)

  assertEquals(
    calls.map((call) => call.path),
    ['/auth/token', '/auth/revoke'],
  )
  assertEquals(calls[0].form.code, 'code-1')
  assertEquals(calls[0].form.grant_type, 'authorization_code')
  assertEquals(calls[0].form.client_id, 'com.halion.mapsy')
  assertEquals(calls[1].form.token, 'refresh')
  assertEquals(calls[1].form.token_type_hint, 'refresh_token')
})

Deno.test('다른 Apple ID의 코드면 철회하지 않는다 — 그 사람의 다른 mapsy 계정 연결을 끊지 않게', async () => {
  const { key } = await testKey()
  const { fetchFn, calls } = fakeApple({
    '/auth/token': Response.json({ refresh_token: 'refresh', id_token: idToken('someone-else') }),
  })

  await assertRejects(
    () => revokeAppleAuthorization(key, 'code-1', ['apple-sub'], fetchFn),
    Error,
    '이 계정에 이어진 Apple ID가 아님',
  )
  assertEquals(
    calls.map((call) => call.path),
    ['/auth/token'],
  )
})

Deno.test('Apple이 거절하면 실패다 — 이유는 로그에 남도록 응답 본문째', async () => {
  const { key } = await testKey()
  const { fetchFn } = fakeApple({
    '/auth/token': Response.json({ error: 'invalid_grant' }, { status: 400 }),
  })

  await assertRejects(
    () => revokeAppleAuthorization(key, 'expired', ['apple-sub'], fetchFn),
    Error,
    'invalid_grant',
  )
})

Deno.test('시크릿이 하나라도 없으면 키가 없다', () => {
  const env: Record<string, string> = {
    APPLE_TEAM_ID: 't',
    APPLE_CLIENT_ID: 'c',
    APPLE_KEY_ID: 'k',
    APPLE_PRIVATE_KEY: 'p',
  }
  assertEquals(
    appleKeyFromEnv((name) => env[name]),
    {
      teamId: 't',
      clientId: 'c',
      keyId: 'k',
      privateKey: 'p',
    },
  )
  delete env.APPLE_KEY_ID
  assertEquals(
    appleKeyFromEnv((name) => env[name]),
    null,
  )
})
