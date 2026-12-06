import type { User } from '@supabase/supabase-js'

/**
 * 계정 카드에 적는 "어떤 계정으로 들어왔는지". iOS에는 Apple로 로그인이 있어 Google로 단정할 수 없다.
 *
 * 가장 최근에 로그인한 연결(identity)의 공급자다. 같은 이메일로 Google과 Apple이 한 계정에 이어지면
 * `app_metadata.provider`는 처음 가입한 쪽에 머물러, Apple로 들어온 사람에게 Google이라 말한다.
 * 연결 목록이 없으면(세션에 실리지 않았을 때) 그 가입 공급자로 물러선다.
 */
export function providerLabel(user: Pick<User, 'app_metadata' | 'identities'>): string {
  const latest = [...(user.identities ?? [])].sort((a, b) =>
    (b.last_sign_in_at ?? '').localeCompare(a.last_sign_in_at ?? ''),
  )[0]
  switch (latest?.provider ?? user.app_metadata.provider) {
    case 'apple':
      return 'Apple 계정으로 로그인됨'
    case 'google':
      return 'Google 계정으로 로그인됨'
    default:
      return '로그인됨'
  }
}
