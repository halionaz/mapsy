import type { UserIdentity } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { providerLabel } from './providerLabel'

function identity(provider: string): UserIdentity {
  return { provider } as UserIdentity
}

describe('providerLabel', () => {
  it('이어진 공급자가 하나면 그것으로 — Apple로 들어온 사람에게 Google이라 하지 않는다', () => {
    expect(providerLabel({ app_metadata: {}, identities: [identity('apple')] })).toBe(
      'Apple 계정으로 로그인됨',
    )
    expect(providerLabel({ app_metadata: {}, identities: [identity('google')] })).toBe(
      'Google 계정으로 로그인됨',
    )
  })

  it('같은 이메일로 둘이 이어졌으면 어느 쪽으로 들어왔는지 단정하지 않는다', () => {
    // 연결마다의 마지막 로그인 시각을 GoTrue가 갱신하지 않아 "이번 로그인"은 알 수 없다.
    expect(
      providerLabel({ app_metadata: {}, identities: [identity('google'), identity('apple')] }),
    ).toBe('Google·Apple 계정에 연결됨')
    expect(
      providerLabel({ app_metadata: {}, identities: [identity('apple'), identity('google')] }),
    ).toBe('Google·Apple 계정에 연결됨')
  })

  it('연결 목록이 없으면 가입 공급자로 물러선다', () => {
    expect(providerLabel({ app_metadata: { provider: 'apple' } })).toBe('Apple 계정으로 로그인됨')
    expect(providerLabel({ app_metadata: {} })).toBe('로그인됨')
  })
})
