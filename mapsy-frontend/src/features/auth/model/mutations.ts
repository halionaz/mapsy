import { useMutation } from '@tanstack/react-query'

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
  return useMutation({ mutationFn: api.signOut })
}

export function useDeleteAccount() {
  return useMutation({ mutationFn: api.deleteAccount })
}
