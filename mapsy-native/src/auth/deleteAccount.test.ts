import { afterEach, describe, expect, it, vi } from 'vitest'

import { deleteAccountOnDevice } from './deleteAccount'

const { platform, core, apple, auth } = vi.hoisted(() => ({
  platform: { OS: 'ios' },
  core: { deleteAccount: vi.fn() },
  apple: { requestAppleAuthorizationCode: vi.fn() },
  auth: { getUserIdentities: vi.fn() },
}))

vi.mock('react-native', () => ({ Platform: platform }))
vi.mock('@mapsy/core/auth', () => core)
vi.mock('@mapsy/core/supabase', () => ({ getSupabase: () => ({ auth }) }))
vi.mock('./appleSignIn', () => apple)

afterEach(() => {
  vi.clearAllMocks()
  platform.OS = 'ios'
})

function linked(...providers: string[]) {
  auth.getUserIdentities.mockResolvedValue({
    data: { identities: providers.map((provider) => ({ provider })) },
    error: null,
  })
}

describe('deleteAccountOnDevice', () => {
  it('Apple ID가 이어진 계정은 iOS에서 Apple 코드를 받아 함께 보낸다', async () => {
    linked('google', 'apple')
    apple.requestAppleAuthorizationCode.mockResolvedValue('code-1')

    await deleteAccountOnDevice()

    expect(core.deleteAccount).toHaveBeenCalledWith('code-1')
  })

  it('Apple 시트를 닫으면 지우지 않는다', async () => {
    linked('apple')
    apple.requestAppleAuthorizationCode.mockResolvedValue(null)

    await deleteAccountOnDevice()

    expect(core.deleteAccount).not.toHaveBeenCalled()
  })

  it('Apple 시트가 실패하면 연결을 끊지 않고 지운다 — 그 기기에서 못 지우게 되지 않게', async () => {
    linked('apple')
    apple.requestAppleAuthorizationCode.mockRejectedValue(new Error('no apple id'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    await deleteAccountOnDevice()

    expect(core.deleteAccount).toHaveBeenCalledWith()
  })

  it('Apple ID가 없는 계정은 시트 없이 지운다', async () => {
    linked('google')

    await deleteAccountOnDevice()

    expect(apple.requestAppleAuthorizationCode).not.toHaveBeenCalled()
    expect(core.deleteAccount).toHaveBeenCalledWith()
  })

  it('이어진 연결을 묻지 못하면 코드 없이 지운다 — 이미 지운 계정이면 함수의 410이 로그아웃시킨다', async () => {
    auth.getUserIdentities.mockResolvedValue({ data: null, error: new Error('user_not_found') })
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    await deleteAccountOnDevice()

    expect(apple.requestAppleAuthorizationCode).not.toHaveBeenCalled()
    expect(core.deleteAccount).toHaveBeenCalledWith()
  })

  it('Android에는 Apple 시트가 없어 묻지 않고 지운다', async () => {
    platform.OS = 'android'

    await deleteAccountOnDevice()

    expect(auth.getUserIdentities).not.toHaveBeenCalled()
    expect(core.deleteAccount).toHaveBeenCalledWith()
  })
})
