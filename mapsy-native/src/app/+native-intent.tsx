import { deliverCallback } from '@/auth/callbackInbox'
import { AUTH_CALLBACK_PATH } from '@/auth/parseAuthCallback'

/**
 * 시스템 브라우저가 로그인 뒤 여는 `mapsy://auth-callback?code=…`를 라우터가 화면으로 열지
 * 않게 한다.
 *
 * Android에서는 이 URL이 딥링크로도 앱에 들어와, 그대로 두면 라우터가 없는 경로로 가 "찾을 수
 * 없음" 화면을 띄운다. 코드는 `callbackInbox`에 넘긴다 — 시트가 기다리는 중이면 시트의 것이라
 * 버려지고, 아니면(앱이 새로 켜졌거나 시트가 먼저 끝났으면) 받아 두었다가 교환한다. 실행 중이면
 * 지금 화면에 머물고, 새로 켜졌다면 홈으로 — 세션이 생기면 게이트가 옷장으로 옮긴다.
 *
 * 기본 내보내기가 없는 파일이라 라우트가 아니다.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!path.includes(AUTH_CALLBACK_PATH)) return path
  deliverCallback(path)
  return initial ? '/' : null
}
