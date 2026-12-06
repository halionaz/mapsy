import { afterEach, describe, expect, it, vi } from 'vitest'

import { authKeys } from '@mapsy/core/auth'
import { redirectSystemPath } from '@/app/+native-intent'
import { queryClient } from '@/lib/queryClient'

/**
 * `+native-intent`가 게이트와 같은 답을 캐시에서 읽는지. 판단 자체는 `decisions.test.ts`의
 * `planIncomingLink`가 덮는다 — 여기는 쿼리 키와 "세션이 있다"의 조건이 틀리지 않았는지다.
 */

const { configured } = vi.hoisted(() => ({ configured: { value: true } }))
vi.mock('@mapsy/core/supabase', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mapsy/core/supabase')>()),
  isSupabaseConfigured: () => configured.value,
}))

const item = 'mapsy://items/abc'

afterEach(() => {
  queryClient.clear()
  configured.value = true
})

describe('redirectSystemPath', () => {
  it('세션이 캐시에 있으면 실행 중에 연 링크를 연다', () => {
    queryClient.setQueryData(authKeys.session(), { user: { id: 'u1' } })
    expect(redirectSystemPath({ path: item, initial: false })).toBe(item)
  })

  it('세션이 없다고 답했거나 아직 모르면 무시한다', () => {
    expect(redirectSystemPath({ path: item, initial: false })).toBeNull()
    queryClient.setQueryData(authKeys.session(), null)
    expect(redirectSystemPath({ path: item, initial: false })).toBeNull()
  })

  it('미리보기 모드는 들어간 것이다', () => {
    configured.value = false
    expect(redirectSystemPath({ path: item, initial: false })).toBe(item)
  })
})
