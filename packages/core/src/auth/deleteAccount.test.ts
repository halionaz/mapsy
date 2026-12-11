import { afterEach, describe, expect, it, vi } from 'vitest'
import { FunctionsHttpError } from '@supabase/supabase-js'

import { deleteAccount } from './deleteAccount'

const { supabase } = vi.hoisted(() => ({
  supabase: {
    functions: { invoke: vi.fn() },
    auth: { signOut: vi.fn() },
  },
}))

vi.mock('../supabase', () => ({ getSupabase: () => supabase }))
vi.mock('../item', () => ({ usePendingUploads: () => [] }))

afterEach(() => vi.clearAllMocks())

describe('deleteAccount', () => {
  it('Apple 코드가 없으면 본문 없이 부른다 — 웹·Android', async () => {
    supabase.functions.invoke.mockResolvedValue({ error: null })
    supabase.auth.signOut.mockResolvedValue({ error: null })

    await deleteAccount()

    expect(supabase.functions.invoke).toHaveBeenCalledWith('delete-account', {
      method: 'POST',
      body: undefined,
    })
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })

  it('Apple 코드를 본문에 실어 보낸다', async () => {
    supabase.functions.invoke.mockResolvedValue({ error: null })
    supabase.auth.signOut.mockResolvedValue({ error: null })

    await deleteAccount('code-1')

    expect(supabase.functions.invoke).toHaveBeenCalledWith('delete-account', {
      method: 'POST',
      body: { appleAuthorizationCode: 'code-1' },
    })
  })

  it('이미 지워진 계정(410)은 성공으로 보고 로그아웃한다', async () => {
    supabase.functions.invoke.mockResolvedValue({
      error: new FunctionsHttpError({ status: 410 }),
    })
    supabase.auth.signOut.mockResolvedValue({ error: null })

    await deleteAccount()

    expect(supabase.auth.signOut).toHaveBeenCalled()
  })

  it('그 밖의 실패는 한국어 한 문장으로 던지고 세션을 남긴다', async () => {
    supabase.functions.invoke.mockResolvedValue({
      error: new FunctionsHttpError({ status: 500 }),
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    await expect(deleteAccount()).rejects.toThrow('계정을 삭제하지 못했어요.')
    expect(supabase.auth.signOut).not.toHaveBeenCalled()
  })
})
