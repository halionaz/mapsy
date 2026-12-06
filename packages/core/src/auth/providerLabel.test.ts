import { describe, expect, it } from 'vitest'

import { providerLabel } from './providerLabel'

describe('providerLabel', () => {
  it('가입한 공급자를 말한다 — Apple로 들어온 사람에게 Google이라 하지 않는다', () => {
    expect(providerLabel({ app_metadata: { provider: 'apple' } })).toBe('Apple 계정으로 로그인됨')
    expect(providerLabel({ app_metadata: { provider: 'google' } })).toBe('Google 계정으로 로그인됨')
    expect(providerLabel({ app_metadata: {} })).toBe('로그인됨')
  })
})
