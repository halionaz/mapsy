import type { User } from '@supabase/supabase-js'

const NAMES: Record<string, string> = { google: 'Google', apple: 'Apple' }

/**
 * 계정 카드에 적는 "어떤 계정으로 들어오는지". iOS에는 Apple로 로그인이 있어 Google로 단정할 수 없다.
 *
 * 이번에 어느 공급자로 들어왔는지는 세션에 믿을 만한 값이 없다 — 연결(identity)마다 붙은
 * `last_sign_in_at`은 GoTrue가 연결을 만들 때만 쓰고 다시 로그인해도 바꾸지 않는다. 그래서 사실만
 * 말한다: 이 계정에 이어진 공급자들. 같은 이메일로 Google과 Apple이 한 계정에 이어지면 둘 다다.
 */
export function providerLabel(user: Pick<User, 'app_metadata' | 'identities'>): string {
  const providers = new Set(
    user.identities?.length
      ? user.identities.map((identity) => identity.provider)
      : [user.app_metadata.provider].filter((provider) => provider != null),
  )
  // `NAMES`의 순서로 — GoTrue가 연결을 순서 없이 읽어 같은 계정이 "Apple·Google"로도 보이지 않게.
  const names = Object.keys(NAMES)
    .filter((provider) => providers.has(provider))
    .map((provider) => NAMES[provider])

  if (names.length === 0) return '로그인됨'
  if (names.length === 1) return `${names[0]} 계정으로 로그인됨`
  return `${names.join('·')} 계정에 연결됨`
}
