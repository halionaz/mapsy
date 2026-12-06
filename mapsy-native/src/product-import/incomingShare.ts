import { Alert } from 'react-native'
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing'

import { sharedProductUrl } from './shareLink'

/**
 * 공유로 받아 둔 것에서 상품 링크를 꺼내고 비운다 — 다음에 앱을 열 때 같은 링크로 다시 가지 않게.
 * 받는 쪽(`expo-sharing`)은 실험 기능이라, 읽다 실패하면 링크가 없는 것으로 본다.
 */
export function takeSharedProductUrl(): string | null {
  try {
    const url = sharedProductUrl(getSharedPayloads())
    clearSharedPayloads()
    return url
  } catch (error) {
    console.warn('공유 받은 것을 읽지 못함:', error)
    return null
  }
}

/**
 * 앱이 켜져 있는데 들어갈 수 없어(로그인 전·세션 확인 중·서버에 닿지 않음) 링크 화면을 열지
 * 못했다. 공유 확장은 늘 앱으로 넘어오므로, 알리지 않으면 아무 일 없이 앱만 열린 것으로 보인다.
 * 받은 링크는 이미 비웠다.
 */
export function tellShareBlocked(): void {
  Alert.alert('공유한 링크를 열지 못했어요', '로그인돼 있는지 확인하고, 잠시 후 다시 공유해주세요.')
}
