import { useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Image } from 'expo-image'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'

import { authKeys } from '@mapsy/core/auth'
import { getSupabase, isSupabaseConfigured } from '@mapsy/core/supabase'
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

export function useSignOut() {
  return useMutation({
    mutationFn: async () => {
      const { error } = await getSupabase().auth.signOut()
      if (error) throw error
    },
  })
}

/**
 * 세션이 끝나면 그 사람의 것을 기기에서 치운다 — 로그아웃 버튼으로 끝났든 아니든.
 *
 * auth-js는 버튼 밖에서도 `SIGNED_OUT`을 낸다. 다른 기기의 전역 로그아웃이 이 기기의 갱신
 * 토큰을 무효로 만들거나, 갱신이 거절되면 세션이 이벤트로만 끝난다. 그때도 치우지 않으면
 * 같은 기기에서 다음 사람이 로그인했을 때 앞 사람의 옷장이 신선한 캐시(`staleTime` 30분)로
 * 남아 다시 불러오지도 않고 보인다. 그래서 버튼이 아니라 이 이벤트가 치우는 유일한 자리다.
 *
 * - **쿼리 캐시.** 세션 엔트리만 남긴다 — 지우면 게이트가 한 번 `loading`으로 떨어져
 *   스플래시가 깜빡이고, 리스너가 이미 `null`을 써 두었다.
 * - **사진 캐시.** 웹이 로그아웃 때 서비스워커 캐시를 비우는 것과 같은 이유다. expo-image는
 *   서명 토큰을 뗀 스토리지 경로로 키를 잡아(`ui/SquarePhoto.tsx`) 재서명해도 남는다 — iOS는
 *   기본 일주일, Android는 용량이 찰 때까지.
 *
 * 둘은 서로를 기다리지 않는다. 사진 캐시를 못 지웠다고 남의 옷장 목록이 남으면 안 된다.
 */
export function useForgetOnSignOut() {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!isSupabaseConfigured()) return
    const { data } = getSupabase().auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_OUT') return
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== authKeys.all[0] })
      for (const clear of [Image.clearMemoryCache, Image.clearDiskCache]) {
        clear().catch((error: unknown) => console.warn('사진 캐시를 비우지 못함:', error))
      }
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])
}

/**
 * 로그인 콜백 URL로 앱이 새로 켜졌을 때의 인가 코드. `app/+native-intent.tsx`가 맡겨 두고
 * `useFinishColdStartSignIn`이 교환한다.
 *
 * Android는 브라우저 탭이 열린 사이 앱을 죽일 수 있다. 그때 로그인을 마치면 콜백 URL이 앱을
 * 새로 켜고, 코드를 기다리던 `openAuthSessionAsync`는 이미 없다. 그래도 교환은 된다 — 검증자는
 * SQLite 위 `localStorage`에 남아 있고, `flowId` 없이 부르면 auth-js가 마지막으로 저장한 것을
 * 읽는다. 버리면 사용자는 방금 마친 로그인을 다시 해야 한다.
 *
 * 받는 자리(`+native-intent`)는 Supabase 클라이언트가 등록되기 전에 돌 수 있어서 바로 교환하지
 * 않고, 세션을 듣는 쪽이 마운트된 뒤로 미룬다.
 */
let coldStartCode: string | null = null

export function holdColdStartCallback(url: string): void {
  const callback = parseAuthCallback(url)
  if (callback.type === 'code') coldStartCode = callback.code
}

export function useFinishColdStartSignIn() {
  useEffect(() => {
    const code = coldStartCode
    coldStartCode = null
    if (code === null || !isSupabaseConfigured()) return
    getSupabase()
      .auth.exchangeCodeForSession(code)
      .then(({ error }) => {
        if (error) console.warn('콜드 스타트 로그인 교환 실패:', error.message)
      })
  }, [])
}
