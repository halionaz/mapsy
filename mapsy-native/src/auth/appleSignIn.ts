import * as AppleAuthentication from 'expo-apple-authentication'
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto'

import { getSupabase } from '@mapsy/core/supabase'
import { resetExchangeState } from './callbackInbox'

/**
 * Apple로 로그인 — iOS의 시스템 시트에서 받은 ID 토큰을 Supabase 세션으로 바꾼다.
 *
 * App Review 4.8: Google 같은 제3자 로그인만 있는 앱은 이메일을 숨길 수 있는 로그인을 함께 내야 한다.
 * 브라우저를 거치지 않으므로 Google 쪽의 콜백·교환 장치가 필요 없다.
 *
 * nonce는 토큰을 이 요청에 묶는다 — Apple에는 해시를 주고 Supabase에는 원문을 줘, Supabase가 토큰 안의
 * 해시와 맞춰 본다. 가로챈 토큰을 다른 로그인에 다시 쓰지 못한다.
 *
 * Apple은 이름을 처음 로그인할 때 한 번만 준다. 그때 사용자 메타데이터에 적어 둔다 — 놓치면 다시 받을
 * 길이 없다(Apple ID 설정에서 이 앱의 연결을 끊었다 다시 맺기 전까지). 실패해도 로그인은 된 것이다.
 */
/**
 * `onAuthorized`는 시스템 시트가 닫히고 Apple이 토큰을 준 순간 불린다 — 그 뒤의 교환이 화면이
 * "로그인하는 중"이라 말할 구간이다. 시트가 떠 있는 동안은 시트가 말한다.
 */
export async function signInWithApple(
  onAuthorized: () => void = () => {},
): Promise<'signed-in' | 'cancelled'> {
  // Google 시도와 같이, 시트 밖 콜백의 지난 실패가 이번 시도 위에 남아 보이지 않게.
  resetExchangeState()
  const rawNonce = randomUUID()
  const hashedNonce = await digestStringAsync(CryptoDigestAlgorithm.SHA256, rawNonce)

  let credential: AppleAuthentication.AppleAuthenticationCredential
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    })
  } catch (error) {
    // 시트를 닫은 것은 실패가 아니라 마음을 바꾼 것이다.
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled'
    console.warn('Apple 로그인 실패:', error)
    throw new Error('Apple로 로그인하지 못했어요. 다시 시도해주세요.')
  }
  if (!credential.identityToken) throw new Error('Apple로 로그인하지 못했어요. 다시 시도해주세요.')
  onAuthorized()

  const auth = getSupabase().auth
  const { error } = await auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  })
  if (error) {
    console.warn('Apple 토큰 교환 실패:', error.message)
    throw new Error('Apple로 로그인하지 못했어요. 다시 시도해주세요.')
  }

  const name = credential.fullName
  if (name?.givenName || name?.familyName) {
    const { error: nameError } = await auth.updateUser({
      data: {
        full_name: AppleAuthentication.formatFullName(name),
        given_name: name.givenName,
        family_name: name.familyName,
      },
    })
    if (nameError) console.warn('Apple 이름 저장 실패:', nameError.message)
  }
  return 'signed-in'
}

/**
 * 계정 삭제 직전에 Apple 시트를 한 번 더 띄워 인증 코드를 받는다. 삭제 함수가 그 코드로 이 앱과 Apple ID의
 * 연결을 끊는다(App Review 5.1.1(v), `supabase/functions/delete-account/appleRevoke.ts`). 로그인 때의
 * 토큰은 보관하지 않아 지금 새로 받아야 한다. 코드는 5분짜리라 받자마자 보낸다.
 *
 * 시트를 닫으면 null — 삭제를 그만둔 것이다.
 */
export async function requestAppleAuthorizationCode(): Promise<string | null> {
  let credential: AppleAuthentication.AppleAuthenticationCredential
  try {
    credential = await AppleAuthentication.signInAsync({ requestedScopes: [] })
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null
    console.warn('삭제 전 Apple 확인 실패:', error)
    throw new Error('Apple 계정을 확인하지 못했어요. 다시 시도해주세요.')
  }
  if (!credential.authorizationCode)
    throw new Error('Apple 계정을 확인하지 못했어요. 다시 시도해주세요.')
  return credential.authorizationCode
}
