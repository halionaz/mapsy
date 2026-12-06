import { useMutation } from '@tanstack/react-query'

import { DELETE_ACCOUNT_KEY, SIGN_OUT_KEY } from '@mapsy/core/auth'

import * as api from '../api/authApi'

/**
 * 로그인·로그아웃. 세션을 읽고 듣는 쪽은 `@mapsy/core/auth`에 있다.
 *
 * 둘 다 웹의 것이라 여기 남는다 — 로그인은 브라우저 리다이렉트로 OAuth를 왕복하고, 로그아웃은
 * 서비스워커의 사진 캐시를 비운다. 어느 쪽도 세션 캐시에 직접 쓰지 않는다. 결과는
 * `onAuthStateChange`로 돌아와 `useAuthListener`가 싣는다.
 */

export function useSignIn() {
  return useMutation({ mutationFn: api.signInWithGoogle })
}

export function useSignOut() {
  return useMutation({ mutationKey: SIGN_OUT_KEY, mutationFn: api.signOut })
}

/**
 * 실패 알림은 호출부의 `mutate` 콜백이 아니라 여기 옵션으로 받는다 — 화면을 떠난 뒤 실패해도 알린다
 * (TanStack은 언마운트된 관찰자의 `mutate` 콜백을 부르지 않는다).
 */
export function useDeleteAccount({ onError }: { onError: (error: unknown) => void }) {
  return useMutation({ mutationKey: DELETE_ACCOUNT_KEY, mutationFn: api.deleteAccount, onError })
}
