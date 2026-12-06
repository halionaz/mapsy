import { linkPath, type AuthCallback } from './parseAuthCallback'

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

/**
 * 딥링크를 어디로 열지(`app/+native-intent.tsx`). null은 지금 화면에 머문다는 뜻이다. 로그인
 * 콜백은 여기 오기 전에 빠진다.
 *
 * - `mapsy://login`은 열지 않는다. 로그인 화면은 게이트가 정하는 자리라, 로그인된 채 그리로 가면
 *   게이트가 옷장으로 되돌리며 스택에 옷장이 둘 쌓인다. 새로 켜졌으면 홈으로 — 게이트가 고른다.
 * - 들어가지 못하는 사람이 실행 중에 연 링크는 무시한다. 라우터가 그 화면을 push하고 가드가 그
 *   자리를 로그인으로 REPLACE하는데, expo-router의 REPLACE는 포커스된 자리만 바꾸고 중복을 지우지
 *   않아 로그인 화면이 하나씩 쌓인다(MAPSY-32). 새로 켜질 때는 쌓일 것이 없어 그대로 둔다.
 *   버린 링크는 로그인 뒤에도 열리지 않는다(웹의 `from`과 다르다). 세션을 아직 읽는 중이거나
 *   `offline`일 때 들어온 링크도 같이 버려진다 — 그때도 들어갈 화면이 없다.
 */
export function planIncomingLink(path: string, initial: boolean, canEnter: boolean): string | null {
  if (linkPath(path) === 'login') return initial ? '/' : null
  if (!initial && !canEnter) return null
  return path
}
