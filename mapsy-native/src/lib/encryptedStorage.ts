import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'

/**
 * Supabase 세션을 암호화해 두는 저장소 — auth-js의 `storage` 자리에 들어간다.
 *
 * Supabase의 Expo 가이드는 세션을 `expo-sqlite/localStorage`에 평문으로 둔다. 그 파일은 iOS에서
 * 백업되는 폴더(`Documents/SQLite`)에 있어서, 갱신 토큰이 iCloud·iTunes 백업에 함께 들어간다.
 * 백업을 손에 넣은 사람은 그 토큰으로 그 계정의 옷장에 들어갈 수 있다.
 *
 * 그래서 본문은 그대로 `localStorage`에 두되 AES-GCM으로 잠그고, 열쇠는 Keychain(SecureStore)에
 * **이 기기 전용**으로 둔다 — `WHEN_UNLOCKED_THIS_DEVICE_ONLY`는 백업에서 같은 기기로만 되살아나고
 * 새 기기로는 따라가지 않는다. 다른 기기에서 그 백업을 열면 열쇠 없는 암호문뿐이다. Supabase 문서의 `LargeSecureStore`와
 * 같은 생각인데, 세션이 SecureStore의 2KB 권장 크기를 넘어서 본문까지 거기 넣지 않는다. 암호는
 * expo-crypto의 네이티브 AES-GCM이라 위·변조도 걸러진다(aes-js의 CTR과 달리).
 *
 * 열쇠를 읽지 못하면(잠긴 기기의 Keychain) 지우지 않고 던진다 — 잠깐의 실패라 다음 호출이 다시
 * 읽는다. 복호화가 실패하면 그 값을 지우고 없는 셈 친다. 백업에서 복원한 기기(열쇠가 없다)와, 이 저장소
 * 이전의 평문 세션이 그렇다 — 둘 다 다시 로그인하면 된다. 다만 지운 평문은 SQLite 페이지에 바이트로
 * 남을 수 있다(시뮬레이터에서 행 0개인 파일에 토큰 문자열이 보였다). 평문을 쓴 것은 출시 전 개발
 * 기기뿐이라 그대로 두고, 그 기기는 앱을 지우면 사라진다.
 */

const KEY_NAME = 'mapsy.session-key'
const KEY_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
}

let sessionKey: Promise<AESEncryptionKey> | null = null

/** 열쇠는 앱이 사는 동안 한 번만 읽거나 만든다 — 첫 실행에 둘이 따로 만들어 엇갈리지 않게. */
function getSessionKey(): Promise<AESEncryptionKey> {
  sessionKey ??= (async () => {
    const stored = await SecureStore.getItemAsync(KEY_NAME, KEY_OPTIONS)
    if (stored !== null) return AESEncryptionKey.import(stored, 'base64')
    const created = await AESEncryptionKey.generate()
    await SecureStore.setItemAsync(KEY_NAME, await created.encoded('base64'), KEY_OPTIONS)
    return created
  })().catch((error: unknown) => {
    // 실패를 기억하지 않는다 — 다음 호출이 다시 시도하게.
    sessionKey = null
    throw error
  })
  return sessionKey
}

export const encryptedStorage = {
  async getItem(name: string): Promise<string | null> {
    const sealed = localStorage.getItem(name)
    if (sealed === null) return null
    const key = await getSessionKey()
    try {
      const bytes = await aesDecryptAsync(AESSealedData.fromCombined(sealed), key)
      return new TextDecoder().decode(bytes)
    } catch {
      localStorage.removeItem(name)
      return null
    }
  },

  async setItem(name: string, value: string): Promise<void> {
    const sealed = await aesEncryptAsync(new TextEncoder().encode(value), await getSessionKey())
    localStorage.setItem(name, await sealed.combined('base64'))
  },

  async removeItem(name: string): Promise<void> {
    localStorage.removeItem(name)
  },
}
