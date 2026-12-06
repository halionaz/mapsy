import type { UserIdentity } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { providerLabel } from './providerLabel'

function identity(provider: string, lastSignInAt: string): UserIdentity {
  return { provider, last_sign_in_at: lastSignInAt } as UserIdentity
}

describe('providerLabel', () => {
  it('가입한 공급자를 말한다 — Apple로 들어온 사람에게 Google이라 하지 않는다', () => {
    expect(providerLabel({ app_metadata: { provider: 'apple' } })).toBe('Apple 계정으로 로그인됨')
    expect(providerLabel({ app_metadata: { provider: 'google' } })).toBe('Google 계정으로 로그인됨')
    expect(providerLabel({ app_metadata: {} })).toBe('로그인됨')
  })

  it('Google로 가입한 계정에 Apple을 이어 Apple로 들어왔으면 Apple이다', () => {
    expect(
      providerLabel({
        app_metadata: { provider: 'google' },
        identities: [
          identity('google', '2026-12-01T00:00:00Z'),
          identity('apple', '2026-12-06T00:00:00Z'),
        ],
      }),
    ).toBe('Apple 계정으로 로그인됨')
  })
})
