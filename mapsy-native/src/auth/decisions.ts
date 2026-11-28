import type { AuthCallback } from './parseAuthCallback'

/**
 * 로그인·로그아웃에서 무엇을 할지 정하는 판단만 — 훅과 Supabase 호출에서 떼어 둔 것은
 * 테스트하려고다. 둘 다 리뷰에서 한 번씩 틀렸던 자리다.
 */

/**
 * 로그아웃은 auth-js의 반환값이 아니라 이 기기의 세션이 실제로 끝났는지로 성공이다.
 *
 * 서버에 닿지 못해도 auth-js가 세션을 먼저 지우고 에러를 돌려줄 때가 있고(이미 로그인 화면이다),
 * 액세스 토큰이 만료된 채 오프라인이면 세션을 지우지 않고 에러만 돌려줄 때가 있다(옷장에 그대로다).
 * 둘을 가르는 것은 그 호출 동안 `SIGNED_OUT`이 왔는가다 — `getSession()`은 둘 다 null을 준다.
 */
export function signOutSucceeded(error: unknown, signedOutDuringCall: boolean): boolean {
  return error == null || signedOutDuringCall
}

export type DeliveredPlan =
  | { kind: 'ignore' }
  | { kind: 'reset' }
  | { kind: 'fail'; detail: string }
  | { kind: 'exchange'; code: string }

/**
 * 시트 밖으로 들어온 로그인 콜백으로 무엇을 할지(`callbackInbox.ts`).
 *
 * 이미 로그인돼 있으면 기다리던 로그인이 없다 — 남은 탭이나 다른 앱이 연 링크라 무시한다.
 * 취소는 실패가 아니라 상태를 비우는 것이다. 실패는 URL의 문구를 화면에 보이지 않도록 이유를
 * `detail`로만 넘긴다(누구나 이 딥링크를 열 수 있다).
 */
export function planDelivered(callback: AuthCallback, signedIn: boolean): DeliveredPlan {
  if (signedIn) return { kind: 'ignore' }
  if (callback.type === 'cancelled') return { kind: 'reset' }
  if (callback.type === 'error') return { kind: 'fail', detail: callback.message }
  return { kind: 'exchange', code: callback.code }
}
