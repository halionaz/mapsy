import type { User } from '@supabase/supabase-js'
import { Platform } from 'react-native'

import { deleteAccount } from '@mapsy/core/auth'
import { requestAppleAuthorizationCode } from './appleSignIn'

/**
 * 이 기기에서 계정을 지운다. Apple ID가 이어진 계정이면 iOS에서는 Apple 시트로 한 번 더 확인받아 그
 * 연결까지 끊는다. Android에는 Apple 시트가 없어 끊지 않고 지운다 — 막으면 지울 길이 없다.
 *
 * 시트를 닫으면 아무것도 지우지 않고 끝난다.
 */
export async function deleteAccountOnDevice(user: Pick<User, 'identities'>): Promise<void> {
  const linkedToApple = user.identities?.some((identity) => identity.provider === 'apple') ?? false
  if (Platform.OS !== 'ios' || !linkedToApple) return deleteAccount()

  const code = await requestAppleAuthorizationCode()
  if (code === null) return
  await deleteAccount(code)
}
