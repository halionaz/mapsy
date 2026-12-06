import { afterEach, describe, expect, it, vi } from 'vitest'

import { authKeys } from '@mapsy/core/auth'
import { redirectSystemPath } from '@/app/+native-intent'
import { queryClient } from '@/lib/queryClient'
import { importPath } from '@/product-import/shareLink'

/**
 * `+native-intent`가 게이트와 같은 답을 캐시에서 읽는지. 판단 자체는 `decisions.test.ts`의
 * `planIncomingLink`가 덮는다 — 여기는 쿼리 키와 "세션이 있다"의 조건이 틀리지 않았는지다.
 */

const { configured } = vi.hoisted(() => ({ configured: { value: true } }))
vi.mock('@mapsy/core/supabase', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mapsy/core/supabase')>()),
  isSupabaseConfigured: () => configured.value,
}))

const { shared, blocked } = vi.hoisted(() => ({
  shared: { url: null as string | null },
  blocked: vi.fn(),
}))
vi.mock('@/product-import/incomingShare', () => ({
  takeSharedProductUrl: () => shared.url,
  tellShareBlocked: blocked,
}))

const item = 'mapsy://items/abc'

afterEach(() => {
  queryClient.clear()
  configured.value = true
  shared.url = null
  blocked.mockClear()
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

describe('공유로 받은 링크', () => {
  const share = 'mapsy://expo-sharing'
  const target = importPath('https://a.kr/p/1')

  it('상품 링크면 링크 화면으로 — 새로 켜졌으면 게이트가 로그인을 맡는다', () => {
    shared.url = 'https://a.kr/p/1'
    expect(redirectSystemPath({ path: share, initial: true })).toBe(target)
    queryClient.setQueryData(authKeys.session(), { user: { id: 'u1' } })
    expect(redirectSystemPath({ path: share, initial: false })).toBe(target)
    expect(blocked).not.toHaveBeenCalled()
  })

  it('실행 중인데 들어갈 수 없으면 열지 않고 알린다', () => {
    shared.url = 'https://a.kr/p/1'
    expect(redirectSystemPath({ path: share, initial: false })).toBeNull()
    expect(blocked).toHaveBeenCalledOnce()
  })

  it('링크가 없는 공유도 링크 화면이 "찾지 못했어요"로 받는다', () => {
    queryClient.setQueryData(authKeys.session(), { user: { id: 'u1' } })
    expect(redirectSystemPath({ path: share, initial: false })).toBe('/items/import')
  })
})
