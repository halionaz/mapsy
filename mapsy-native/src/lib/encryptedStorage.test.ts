import { beforeEach, describe, expect, it, vi } from 'vitest'

// 네이티브 모듈은 노드에서 돌지 않는다 — 판단(복호화 실패를 어떻게 다루나)만 본다.
const decrypt = vi.fn()
const readKey = vi.fn(async (..._args: unknown[]) => 'stored-key')
vi.mock('expo-crypto', () => ({
  AESEncryptionKey: { import: vi.fn(async () => 'key'), generate: vi.fn(async () => 'key') },
  AESSealedData: { fromCombined: vi.fn((value: string) => value) },
  aesDecryptAsync: (...args: unknown[]) => decrypt(...args),
  aesEncryptAsync: vi.fn(),
}))
vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 0,
  getItemAsync: (...args: unknown[]) => readKey(...args),
  setItemAsync: vi.fn(),
}))

const memory = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (name: string) => memory.get(name) ?? null,
  setItem: (name: string, value: string) => memory.set(name, value),
  removeItem: (name: string) => memory.delete(name),
})

describe('encryptedStorage', () => {
  // 열쇠는 모듈이 기억한다 — 테스트마다 새로 불러와 앞 테스트가 읽어 둔 열쇠를 물려받지 않게.
  let encryptedStorage: (typeof import('./encryptedStorage'))['encryptedStorage']
  beforeEach(async () => {
    memory.clear()
    decrypt.mockReset()
    vi.resetModules()
    ;({ encryptedStorage } = await import('./encryptedStorage'))
  })

  it('열쇠를 읽지 못하면 세션을 남기고 던지며, 다음 호출은 다시 읽는다', async () => {
    // 잠긴 기기의 Keychain처럼 잠깐의 실패다. 복호화 실패처럼 지우면 말없이 로그아웃되고,
    // 실패를 기억하면 앱을 다시 켤 때까지 읽기·쓰기가 모두 실패해 다시 로그인할 수도 없다.
    memory.set('sb-session', 'sealed')
    readKey.mockRejectedValueOnce(new Error('interaction not allowed'))

    await expect(encryptedStorage.getItem('sb-session')).rejects.toThrow('interaction not allowed')
    expect(memory.get('sb-session')).toBe('sealed')

    decrypt.mockResolvedValueOnce(new TextEncoder().encode('세션'))
    await expect(encryptedStorage.getItem('sb-session')).resolves.toBe('세션')
  })

  it('열 수 없는 값은 지우고 없는 셈 친다', async () => {
    // 백업에서 복원한 기기(열쇠가 없다)나 암호화 이전의 평문 세션. 남겨 두면 매 실행마다
    // 복호화에 실패하고, 던지면 앱이 세션을 읽는 자리에서 죽는다 — 다시 로그인하면 된다.
    memory.set('sb-session', '{"access_token":"평문"}')
    decrypt.mockRejectedValueOnce(new Error('authentication failed'))

    await expect(encryptedStorage.getItem('sb-session')).resolves.toBeNull()
    expect(memory.has('sb-session')).toBe(false)
  })

  it('열리는 값은 UTF-8 그대로 돌려준다', async () => {
    memory.set('sb-session', 'sealed')
    decrypt.mockResolvedValueOnce(new TextEncoder().encode('{"name":"하리온"}'))

    await expect(encryptedStorage.getItem('sb-session')).resolves.toBe('{"name":"하리온"}')
  })
})
