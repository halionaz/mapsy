import { afterEach, describe, expect, it, vi } from 'vitest'

import { requestAppleAuthorizationCode, signInWithApple } from './appleSignIn'

const { apple, auth } = vi.hoisted(() => ({
  apple: { signInAsync: vi.fn() },
  auth: { signInWithIdToken: vi.fn(), updateUser: vi.fn() },
}))

vi.mock('expo-apple-authentication', () => ({
  signInAsync: apple.signInAsync,
  formatFullName: (name: { familyName?: string; givenName?: string }) =>
    [name.familyName, name.givenName].filter(Boolean).join(''),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}))
vi.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  randomUUID: () => 'raw-nonce',
  // 알고리즘·인코딩이 바뀌면 Supabase가 토큰 안의 해시와 맞추지 못한다(소문자 hex SHA-256).
  digestStringAsync: async (algorithm: string, value: string, options?: unknown) => {
    if (algorithm !== 'SHA-256' || options !== undefined)
      throw new Error('nonce는 hex SHA-256이어야 함')
    return `sha256(${value})`
  },
}))
vi.mock('@mapsy/core/supabase', () => ({ getSupabase: () => ({ auth }) }))

afterEach(() => vi.clearAllMocks())

describe('signInWithApple', () => {
  it('Apple에는 nonce의 해시를, Supabase에는 원문을 준다 — 토큰을 이 요청에 묶는 것', async () => {
    apple.signInAsync.mockResolvedValue({ identityToken: 'id-token', fullName: null })
    auth.signInWithIdToken.mockResolvedValue({ error: null })

    expect(await signInWithApple()).toBe('signed-in')

    expect(apple.signInAsync.mock.calls[0][0].nonce).toBe('sha256(raw-nonce)')
    expect(auth.signInWithIdToken).toHaveBeenCalledWith({
      provider: 'apple',
      token: 'id-token',
      nonce: 'raw-nonce',
    })
    // 두 번째 로그인부터 Apple은 이름을 주지 않는다 — 그때 덮어써 지우면 안 된다.
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it('시트를 닫으면 실패가 아니라 취소다', async () => {
    apple.signInAsync.mockRejectedValue(
      Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }),
    )

    expect(await signInWithApple()).toBe('cancelled')
    expect(auth.signInWithIdToken).not.toHaveBeenCalled()
  })

  it('시트가 토큰을 준 뒤에만 교환 시작을 알린다 — 닫으면 알리지 않는다', async () => {
    const onAuthorized = vi.fn()
    apple.signInAsync.mockRejectedValueOnce(
      Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }),
    )
    await signInWithApple(onAuthorized)
    expect(onAuthorized).not.toHaveBeenCalled()

    apple.signInAsync.mockResolvedValue({ identityToken: 'id-token', fullName: null })
    auth.signInWithIdToken.mockImplementation(async () => {
      // 교환이 시작될 때는 이미 알렸다.
      expect(onAuthorized).toHaveBeenCalledOnce()
      return { error: null }
    })
    await signInWithApple(onAuthorized)
    expect(onAuthorized).toHaveBeenCalledOnce()
  })

  it('이름은 Apple이 줄 때(첫 로그인)만 적는다', async () => {
    apple.signInAsync.mockResolvedValue({
      identityToken: 'id-token',
      fullName: { familyName: '김', givenName: '맵시' },
    })
    auth.signInWithIdToken.mockResolvedValue({ error: null })
    auth.updateUser.mockResolvedValue({ error: null })

    await signInWithApple()

    expect(auth.updateUser).toHaveBeenCalledWith({
      data: { full_name: '김맵시', given_name: '맵시', family_name: '김' },
    })
  })

  it('교환이 거절되면 영어 원문 대신 한국어 한 문장으로 던진다', async () => {
    apple.signInAsync.mockResolvedValue({ identityToken: 'id-token', fullName: null })
    auth.signInWithIdToken.mockResolvedValue({
      error: new Error('Unacceptable audience in id_token'),
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    await expect(signInWithApple()).rejects.toThrow('Apple로 로그인하지 못했어요.')
  })
})

describe('requestAppleAuthorizationCode', () => {
  it('시트가 준 인증 코드를 돌려준다 — 이름·이메일은 묻지 않는다', async () => {
    apple.signInAsync.mockResolvedValue({ authorizationCode: 'code-1' })

    expect(await requestAppleAuthorizationCode()).toBe('code-1')
    expect(apple.signInAsync).toHaveBeenCalledWith({ requestedScopes: [] })
  })

  it('시트를 닫으면 null — 삭제를 그만둔 것이다', async () => {
    apple.signInAsync.mockRejectedValue(
      Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }),
    )

    expect(await requestAppleAuthorizationCode()).toBeNull()
  })

  it('취소가 아닌 실패는 그대로 던진다 — 삭제를 이어 갈지는 부른 쪽이 정한다', async () => {
    const failure = Object.assign(new Error('x'), { code: 'ERR_REQUEST_UNKNOWN' })
    apple.signInAsync.mockRejectedValue(failure)

    await expect(requestAppleAuthorizationCode()).rejects.toBe(failure)
  })
})
