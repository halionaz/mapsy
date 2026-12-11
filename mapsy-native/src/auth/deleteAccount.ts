import { Platform } from 'react-native'

import { deleteAccount } from '@mapsy/core/auth'
import { getSupabase } from '@mapsy/core/supabase'
import { requestAppleAuthorizationCode } from './appleSignIn'

/**
 * 이 기기에서 계정을 지운다. Apple ID가 이어진 계정이면 iOS에서는 Apple 시트로 한 번 더 확인받아 그
 * 연결까지 끊는다. 시트를 닫으면 아무것도 지우지 않는다.
 *
 * 연결 끊기는 시도일 뿐 삭제를 막지 않는다 — 시트가 실패해도(기기에 Apple ID가 없는 등) 코드 없이 지운다.
 * Android와 웹도 코드 없이 지운다. 막으면 그 기기에서는 계정을 지울 길이 없다.
 *
 * 이어진 공급자는 세션이 아니라 서버에 묻는다. 다른 기기에서 Apple로 로그인해 이어진 연결은 이 기기의
 * 세션에 다음 갱신 때에야 실린다.
 */
export async function deleteAccountOnDevice(): Promise<void> {
  if (Platform.OS !== 'ios') return deleteAccount()

  // 묻지 못하면 코드 없이 지운다. 이미 지운 계정의 세션이면 여기서 `user_not_found`가 오는데, 그때
  // 함수가 410으로 답해야 core가 성공으로 보고 로그아웃한다 — 여기서 멈추면 빈 옷장에 갇힌다.
  const { data, error } = await getSupabase().auth.getUserIdentities()
  if (error) {
    console.warn('계정 삭제 전 연결 확인 실패 — 연결을 끊지 않고 지움:', error.message)
    return deleteAccount()
  }
  if (!data.identities.some((identity) => identity.provider === 'apple')) return deleteAccount()

  let code: string | null
  try {
    code = await requestAppleAuthorizationCode()
  } catch (failure) {
    console.warn('삭제 전 Apple 확인 실패 — 연결을 끊지 않고 지움:', failure)
    return deleteAccount()
  }
  if (code === null) return
  await deleteAccount(code)
}
