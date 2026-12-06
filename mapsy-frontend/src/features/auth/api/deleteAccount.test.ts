import { FunctionsHttpError } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { deleteAccount } from '@mapsy/core/auth'

/**
 * 계정 삭제의 앱 쪽 절반 — 함수를 부르고, 성공했을 때만 이 기기의 세션을 지운다.
 * 무엇을 지우는지는 `supabase/functions/delete-account`의 Deno 테스트가 본다.
 */

const { invoke, signOut } = vi.hoisted(() => ({ invoke: vi.fn(), signOut: vi.fn() }))

vi.mock('@mapsy/core/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({ functions: { invoke }, auth: { signOut } }),
}))

afterEach(() => vi.clearAllMocks())

describe('deleteAccount', () => {
  it('함수가 지우면 이 기기의 세션만 지운다 — 서버에는 이미 계정이 없다', async () => {
    invoke.mockResolvedValue({ data: { deleted: true }, error: null })
    signOut.mockResolvedValue({ error: null })

    await deleteAccount()

    expect(invoke).toHaveBeenCalledWith('delete-account', { method: 'POST' })
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('계정이 이미 없다(410)고 하면 성공으로 본다 — 앞선 요청의 응답을 잃은 경우다', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: new FunctionsHttpError(new Response(null, { status: 410 })),
    })
    signOut.mockResolvedValue({ error: null })

    await deleteAccount()

    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('함수가 실패하면 세션을 남기고 한국어 한 문장으로 던진다', async () => {
    // supabase-js는 2xx가 아닌 응답을 이 영어 문장의 에러로 돌려준다.
    invoke.mockResolvedValue({
      data: null,
      error: new Error('Edge Function returned a non-2xx status code'),
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    await expect(deleteAccount()).rejects.toThrow('계정을 삭제하지 못했어요.')
    expect(signOut).not.toHaveBeenCalled()
  })
})
