import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto'

/**
 * supabase-js의 PKCE가 쓰는 Web Crypto 두 조각을 expo-crypto로 채운다.
 *
 * Hermes에는 `crypto`가 없다. 그때 auth-js(`generatePKCEVerifier`·`generatePKCEChallenge`)는
 * 에러 없이 물러선다 — 검증자를 `Math.random`으로 짓고, 경고 한 줄과 함께 챌린지를 S256이
 * 아니라 `plain`으로 보낸다. 로그인은 되지만 PKCE가 막으려던 것(가로챈 인가 코드의 교환)을
 * 예측 가능한 검증자로 막는 셈이다.
 *
 * 그 두 함수가 실제로 부르는 것만 채운다 — `crypto.getRandomValues`와
 * `crypto.subtle.digest('SHA-256', …)`. 런타임이 진짜를 갖게 되면 아무것도 하지 않는다.
 */
export function installWebCrypto(): void {
  if (globalThis.crypto?.subtle) return

  const subtle = {
    digest: (algorithm: string, data: BufferSource) => {
      if (algorithm !== 'SHA-256') {
        return Promise.reject(new Error(`${algorithm}은(는) 채우지 않았음 — SHA-256만 있다`))
      }
      return digest(CryptoDigestAlgorithm.SHA256, data)
    },
  }

  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { getRandomValues, subtle },
  })
}
