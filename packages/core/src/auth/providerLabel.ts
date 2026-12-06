import type { User } from '@supabase/supabase-js'

/**
 * 계정 카드에 적는 "어떤 계정으로 들어왔는지". iOS에는 Apple로 로그인이 있어 Google로 단정할 수 없다.
 *
 * `app_metadata.provider`는 처음 가입한 공급자다. 같은 이메일로 다른 공급자를 이어 붙였어도 처음 것을
 * 말하는데, 그 사람이 계정을 만든 길이라 틀린 말은 아니다.
 */
export function providerLabel(user: Pick<User, 'app_metadata'>): string {
  switch (user.app_metadata.provider) {
    case 'apple':
      return 'Apple 계정으로 로그인됨'
    case 'google':
      return 'Google 계정으로 로그인됨'
    default:
      return '로그인됨'
  }
}
