/**
 * 계정을 지울 때 이 앱과 그 사람 Apple ID의 연결을 끊는다(App Review 5.1.1(v) — Apple로 로그인을
 * 지원하는 앱은 계정 삭제 때 Apple REST API로 토큰을 철회해야 한다).
 *
 * 철회할 토큰을 따로 보관하지 않는다. 로그인은 ID 토큰만 Supabase에 넘겨 Apple의 갱신 토큰이 어디에도
 * 남지 않는다. 대신 앱이 삭제 직전에 Apple 시트를 한 번 더 띄워 받은 인증 코드(5분짜리, 한 번 쓰는 것)를
 * 보내고, 여기서 그 코드를 토큰으로 바꿔 바로 철회한다.
 *
 * 바꾼 토큰의 `sub`이 이 계정에 이어진 Apple ID인지 본다 — 다른 Apple ID로 시트를 통과하면 끊어야 할
 * 연결은 그대로 남는다.
 */

const APPLE = 'https://appleid.apple.com'

export interface AppleKey {
  teamId: string
  /** 앱의 번들 ID. 네이티브 로그인의 토큰은 이것을 `aud`로 받는다. */
  clientId: string
  keyId: string
  /** Sign in with Apple 키(.p8)의 PEM. */
  privateKey: string
}

export class AppleRevokeError extends Error {
  constructor(
    readonly reason: 'mismatch' | 'apple',
    message: string,
  ) {
    super(message)
  }
}

/** 함수 시크릿에서 읽는다. 하나라도 없으면 null — 철회할 수 없다. */
export function appleKeyFromEnv(get: (name: string) => string | undefined): AppleKey | null {
  const teamId = get('APPLE_TEAM_ID')
  const clientId = get('APPLE_CLIENT_ID')
  const keyId = get('APPLE_KEY_ID')
  const privateKey = get('APPLE_PRIVATE_KEY')
  if (!teamId || !clientId || !keyId || !privateKey) return null
  return { teamId, clientId, keyId, privateKey }
}

export async function revokeAppleAuthorization(
  key: AppleKey,
  code: string,
  subjects: string[],
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const clientSecret = await clientSecretFor(key)

  const tokens = await post(fetchFn, '/auth/token', {
    client_id: key.clientId,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
  })
  const { refresh_token, access_token, id_token } = (await tokens.json()) as Record<string, string>

  // Apple에서 TLS로 바로 받은 토큰이라 서명을 다시 확인하지 않는다.
  const subject = jwtPayload(id_token).sub
  if (!subjects.includes(subject)) {
    throw new AppleRevokeError('mismatch', '이 계정에 이어진 Apple ID가 아님')
  }

  await post(fetchFn, '/auth/revoke', {
    client_id: key.clientId,
    client_secret: clientSecret,
    token: refresh_token ?? access_token,
    token_type_hint: refresh_token ? 'refresh_token' : 'access_token',
  })
}

async function post(
  fetchFn: typeof fetch,
  path: string,
  form: Record<string, string>,
): Promise<Response> {
  const response = await fetchFn(`${APPLE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
  })
  if (!response.ok) {
    throw new AppleRevokeError(
      'apple',
      `Apple ${path} ${response.status}: ${await response.text()}`,
    )
  }
  return response
}

/** Apple이 요구하는 클라이언트 비밀 — 키로 서명한 ES256 JWT. 요청마다 새로 만들어 5분만 산다. */
export async function clientSecretFor(key: AppleKey, now = Date.now()): Promise<string> {
  const issuedAt = Math.floor(now / 1000)
  const header = { alg: 'ES256', kid: key.keyId }
  const payload = {
    iss: key.teamId,
    iat: issuedAt,
    exp: issuedAt + 300,
    aud: APPLE,
    sub: key.clientId,
  }
  const input = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(payload))}`

  const signingKey = await crypto.subtle.importKey(
    'pkcs8',
    pemBody(key.privateKey),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )
  // WebCrypto의 ECDSA 서명은 r‖s 64바이트 — JWS의 ES256이 원하는 모양 그대로다.
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    new TextEncoder().encode(input),
  )
  return `${input}.${base64url(new Uint8Array(signature))}`
}

/** 시크릿에 넣으며 줄바꿈이 `\n` 글자로 바뀌어도 읽는다. */
function pemBody(pem: string): Uint8Array<ArrayBuffer> {
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '')
  return Uint8Array.from(atob(body), (char) => char.charCodeAt(0))
}

function jwtPayload(jwt: string): { sub: string } {
  const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  return JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')))
}

function base64url(value: string | Uint8Array): string {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}
