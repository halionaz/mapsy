/**
 * 시스템 브라우저가 앱으로 돌려준 URL에서 OAuth의 답을 꺼낸다.
 *
 * PKCE라 성공의 답은 `?code=…` 하나다. 실패는 Supabase가 `error`·`error_description`로
 * 싣는데, 쿼리로 올 때와 프래그먼트(`#error=…`)로 올 때가 있어 둘 다 읽는다 — 하나만 보면
 * 거절된 로그인이 "코드 없음"이라는 엉뚱한 이유로 보고된다.
 *
 * `URL`을 쓰지 않는 것은 `mapsy://` 같은 커스텀 스킴의 해석이 런타임마다 달라서다. 필요한
 * 것은 `?`와 `#` 뒤뿐이다.
 */

/**
 * 시스템 브라우저가 돌려줄 경로. `app.json`의 `scheme`과 합쳐 개발 빌드에서는
 * `mapsy://auth-callback`이다 — Supabase 대시보드의 Redirect URLs에 `mapsy://**`가 있어야
 * 한다(README). 라우터가 이것을 화면으로 열지 않게 하는 것은 `app/+native-intent.tsx`.
 */
export const AUTH_CALLBACK_PATH = 'auth-callback'

/**
 * 이 URL이 로그인 콜백인가 — 경로가 정확히 `auth-callback`일 때만.
 *
 * 부분 문자열로 보면 `mapsy://items/auth-callback-x` 같은 것도 걸린다. 경로 전체를 비교한다.
 */
export function isAuthCallbackUrl(url: string): boolean {
  return linkPath(url) === AUTH_CALLBACK_PATH
}

/**
 * 딥링크의 경로만 — 스킴·앞뒤 `/`·쿼리·프래그먼트를 뗀다. `mapsy://login?x` → `login`.
 *
 * 라우터의 해석(WHATWG `URL`)과 흔한 모양에서만 같다. `mapsy:login`·`./`·`..`·`user@`처럼
 * 손으로 만든 링크는 다르게 읽을 수 있다 — 앱이 만드는 링크가 아니고, 어긋나도 스택에 옷장이
 * 하나 더 쌓일 뿐이라 맞추지 않는다.
 */
export function linkPath(url: string): string {
  // `mapsy:///login`도 흔하다(`Linking.createURL('/login')`). 라우터처럼 겹친 `/`도 하나로 본다.
  const path = url
    .replace(/^[^:/?#]+:\/\//, '')
    .split(/[?#]/, 1)[0]
    .replace(/\/{2,}/g, '/')
  return path.replace(/^\/|\/$/g, '')
}

export type AuthCallback =
  | { type: 'code'; code: string }
  | { type: 'cancelled' }
  | { type: 'error'; message: string }

export function parseAuthCallback(url: string): AuthCallback {
  const params = callbackParams(url)

  // 에러가 코드보다 먼저다. 둘이 함께 오면 코드는 교환할 수 없는 것이다.
  // `access_denied`는 동의 화면에서 취소를 누른 것일 때만 취소다 — 시트를 닫은 것과 같은 마음을
  // 바꾼 것이지 실패가 아니다. Supabase는 진짜 거절(가입 막힘·차단된 계정·이메일 미확인·이미 있는
  // 이메일, 그 밖의 403)에도 같은 `error`를 붙이는데, 그때는 늘 `error_code`가 함께 온다. 공급자
  // 쪽 취소에는 그것이 없다.
  if (params.get('error') === 'access_denied' && !params.has('error_code')) {
    return { type: 'cancelled' }
  }
  const error = params.get('error_description') ?? params.get('error')
  if (error) return { type: 'error', message: error }

  const code = params.get('code')
  if (code) return { type: 'code', code }

  return { type: 'error', message: '로그인 응답에 인증 코드가 없어요.' }
}

/** 쿼리와 프래그먼트를 하나로. 같은 키가 둘에 있으면 쿼리 쪽이 이긴다. */
function callbackParams(url: string): URLSearchParams {
  const hashIndex = url.indexOf('#')
  const beforeHash = hashIndex === -1 ? url : url.slice(0, hashIndex)
  const queryIndex = beforeHash.indexOf('?')

  const params = new URLSearchParams(queryIndex === -1 ? '' : beforeHash.slice(queryIndex + 1))
  const fragment = new URLSearchParams(hashIndex === -1 ? '' : url.slice(hashIndex + 1))
  for (const [key, value] of fragment) {
    if (!params.has(key)) params.set(key, value)
  }
  return params
}
