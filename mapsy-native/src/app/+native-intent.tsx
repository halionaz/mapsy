import { AUTH_CALLBACK_PATH } from '@/auth/parseAuthCallback'
import { holdColdStartCallback } from '@/auth/signIn'

/**
 * 시스템 브라우저가 로그인 뒤 여는 `mapsy://auth-callback?code=…`를 라우터가 화면으로 열지
 * 않게 한다.
 *
 * 코드를 받는 것은 `openAuthSessionAsync`다. 그런데 Android에서는 같은 URL이 딥링크로도
 * 앱에 들어와, 그대로 두면 라우터가 없는 경로로 가 "찾을 수 없음" 화면을 띄운다. 실행 중이면
 * 지금 화면에 머문다(세션이 생기면 게이트가 옷장으로 옮긴다). 그 URL로 앱이 새로 켜졌다면
 * 코드를 맡겨 두고 홈으로 간다 — 교환은 `useFinishColdStartSignIn`이 한다.
 *
 * 기본 내보내기가 없는 파일이라 라우트가 아니다.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!path.includes(AUTH_CALLBACK_PATH)) return path
  if (!initial) return null
  holdColdStartCallback(path)
  return '/'
}
