/**
 * 세션 상태 — 읽기와 그것을 최신으로 두는 리스너.
 *
 * 로그인·로그아웃은 앱마다 다르다. 웹은 OAuth를 브라우저 리다이렉트로 왕복하고 로그아웃이
 * 서비스워커 사진 캐시를 비운다. 그래서 둘은 각 앱에 있고, 여기는 그 결과가 실리는
 * `onAuthStateChange`만 듣는다.
 */

export { authKeys } from './queryKeys'
export { providerLabel } from './providerLabel'
export {
  DELETE_ACCOUNT_KEY,
  deleteAccount,
  SIGN_OUT_KEY,
  useDeleteAccountBlocked,
} from './deleteAccount'
export { useAuthListener, useSession, type SessionState } from './queries'
export { useCurrentUserId } from './useCurrentUserId'
