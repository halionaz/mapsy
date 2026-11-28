import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Image } from 'expo-image'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'

import { authKeys } from '@mapsy/core/auth'
import { getSupabase } from '@mapsy/core/supabase'
import { AUTH_CALLBACK_PATH, parseAuthCallback } from './parseAuthCallback'

/**
 * 로그인·로그아웃 — 웹의 `features/auth`에 해당하는 네이티브 쪽.
 *
 * 어느 쪽도 세션 캐시에 직접 쓰지 않는다. 결과는 `onAuthStateChange`로 돌아와 core의
 * `useAuthListener`가 싣고, 루트 레이아웃의 `Stack.Protected`가 그것을 보고 화면을 바꾼다.
 */

type SignInResult = 'signed-in' | 'cancelled'

/**
 * Google OAuth를 시스템 브라우저로 왕복한다 — PKCE.
 *
 * TODO(긴급): 네이티브 계정 선택기로 바꿔야 한다 — `@react-native-google-signin/google-signin`
 *   으로 ID 토큰을 받아 `supabase.auth.signInWithIdToken({ provider: 'google', token })`.
 *   지금 방식은 로그인마다 브라우저 시트가 뜨고(iOS는 "mapsy가 로그인하려고 합니다" 확인까지),
 *   Google 계정이 이미 기기에 있어도 다시 고르게 한다(MAPSY-30). 남은 것은 번들 ID
 *   `com.halion.mapsy`로 만드는 Google Cloud의 iOS·Android OAuth 클라이언트 ID다.
 *   그 둘이 생기면 이 함수와 `parseAuthCallback`·`+native-intent.tsx`가 함께 사라진다.
 */
async function signInWithGoogle(): Promise<SignInResult> {
  const auth = getSupabase().auth
  const redirectTo = Linking.createURL(AUTH_CALLBACK_PATH)

  // 브라우저를 supabase-js가 아니라 여기서 연다. 그래야 돌아오는 URL을 받아 코드를
  // 교환할 수 있다. 검증자는 이 호출이 `localStorage`에 적어 둔다.
  const { data, error } = await auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  })
  if (error) throw error

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo)
  // 사용자가 시트를 닫았다. 실패가 아니라 마음을 바꾼 것이라 아무것도 알리지 않는다.
  if (result.type !== 'success') return 'cancelled'

  const callback = parseAuthCallback(result.url)
  if (callback.type === 'error') throw new Error(callback.message)

  // `flowId`로 이 로그인이 적어 둔 검증자를 정확히 집는다. 없으면 auth-js는 마지막으로
  // 시작된 흐름의 것을 읽는데, 그 사이 시트를 두 번 연 사람에게는 그것이 다른 흐름이다.
  const { error: exchangeError } = await auth.exchangeCodeForSession(
    callback.code,
    data.flowId ? { flowId: data.flowId } : undefined,
  )
  if (exchangeError) throw exchangeError
  return 'signed-in'
}

export function useSignIn() {
  return useMutation({ mutationFn: signInWithGoogle })
}

/**
 * 세션을 끝내고 그 사람의 것을 기기에서 치운다.
 *
 * 둘 다 세션이 실제로 끝난 뒤에만 — 실패한 로그아웃은 아직 그 사람의 세션이다.
 *
 * - **사진 캐시.** 웹이 서비스워커 캐시를 비우는 것과 같은 이유다. expo-image의 디스크
 *   캐시는 서명 토큰을 뗀 스토리지 경로로 키를 잡아(`ui/StoragePhoto.tsx`) 앱을 지워야만
 *   사라진다.
 * - **쿼리 캐시.** 옷장의 `staleTime`이 30분이라, 같은 기기에서 다음 사람이 로그인하면 앞
 *   사람의 옷장이 그만큼 보인다. 세션 엔트리는 남긴다 — 지우면 게이트가 한 번 `loading`으로
 *   떨어져 스플래시가 깜빡인다. 리스너가 이미 `null`을 써 두었다.
 */
async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut()
  if (error) throw error
  await Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()])
}

export function useSignOut() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: signOut,
    onSuccess: () =>
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== authKeys.all[0] }),
  })
}
