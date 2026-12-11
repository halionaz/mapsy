import { afterEach, describe, expect, it, vi } from 'vitest'

import { deleteAccountOnDevice } from './deleteAccount'

const { platform, core, apple } = vi.hoisted(() => ({
  platform: { OS: 'ios' },
  core: { deleteAccount: vi.fn() },
  apple: { requestAppleAuthorizationCode: vi.fn() },
}))

vi.mock('react-native', () => ({ Platform: platform }))
vi.mock('@mapsy/core/auth', () => core)
vi.mock('./appleSignIn', () => apple)

afterEach(() => {
  vi.clearAllMocks()
  platform.OS = 'ios'
})

const appleUser = { identities: [{ provider: 'google' }, { provider: 'apple' }] } as never
const googleUser = { identities: [{ provider: 'google' }] } as never

describe('deleteAccountOnDevice', () => {
  it('Apple ID가 이어진 계정은 iOS에서 Apple 코드를 받아 함께 보낸다', async () => {
    apple.requestAppleAuthorizationCode.mockResolvedValue('code-1')

    await deleteAccountOnDevice(appleUser)

    expect(core.deleteAccount).toHaveBeenCalledWith('code-1')
  })

  it('Apple 시트를 닫으면 지우지 않는다', async () => {
    apple.requestAppleAuthorizationCode.mockResolvedValue(null)

    await deleteAccountOnDevice(appleUser)

    expect(core.deleteAccount).not.toHaveBeenCalled()
  })

  it('Apple ID가 없는 계정은 시트 없이 지운다', async () => {
    await deleteAccountOnDevice(googleUser)

    expect(apple.requestAppleAuthorizationCode).not.toHaveBeenCalled()
    expect(core.deleteAccount).toHaveBeenCalledWith()
  })

  it('Android에는 Apple 시트가 없어 끊지 않고 지운다', async () => {
    platform.OS = 'android'

    await deleteAccountOnDevice(appleUser)

    expect(apple.requestAppleAuthorizationCode).not.toHaveBeenCalled()
    expect(core.deleteAccount).toHaveBeenCalledWith()
  })
})
