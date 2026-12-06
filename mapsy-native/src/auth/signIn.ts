import { useEffect, useSyncExternalStore } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Image } from 'expo-image'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'

import { authKeys, SIGN_OUT_KEY } from '@mapsy/core/auth'
import { getSupabase, isSupabaseConfigured } from '@mapsy/core/supabase'
import { errorMessage } from '@mapsy/core/lib'
import {
  getExchangeState,
  resetExchangeState,
  setExchangeState,
  setSheetWaiting,
  subscribe,
  takeDelivered,
  type ExchangeState,
} from './callbackInbox'
import { signInWithApple } from './appleSignIn'
import { planDelivered, signOutSucceeded } from './decisions'
import { AUTH_CALLBACK_PATH, parseAuthCallback } from './parseAuthCallback'

/**
 * 로그인·로그아웃 — 웹의 `features/auth`에 해당하는 네이티브 쪽.
 *
 * 어느 쪽도 세션 캐시에 직접 쓰지 않는다. 결과는 `onAuthStateChange`로 돌아와 core의
 * `useAuthListener`가 싣고, 루트 레이아웃의 `Stack.Protected`가 그것을 보고 화면을 바꾼다.
 */

type SignInResult = 'signed-in' | 'cancelled'

/**
 * 콜백이 실패를 알리거나 교환이 실패했을 때 화면에 보이는 유일한 문구. 콜백 URL은 다른 앱이나
 * 웹도 열 수 있어서(`callbackInbox.ts`) 거기 실린 문구도, auth-js의 영어 오류도 그대로 보이지
 * 않는다. 자세한 이유는 콘솔에만 남긴다.
 */
const CALLBACK_FAILED = '로그인을 마치지 못했어요. 다시 시도해주세요.'

/**
 * Google OAuth를 시스템 브라우저로 왕복한다 — PKCE.
 *
 * TODO(긴급): 네이티브 계정 선택기로 바꿔야 한다 — `@react-native-google-signin/google-signin`
 *   으로 ID 토큰을 받아 `supabase.auth.signInWithIdToken({ provider: 'google', token })`.
 *   지금 방식은 로그인마다 브라우저 시트가 뜨고(iOS는 "mapsy가 로그인하려고 합니다" 확인까지),
 *   Google 계정이 이미 기기에 있어도 다시 고르게 한다(MAPSY-30). 남은 것은 번들 ID
 *   `com.halion.mapsy`로 만드는 Google Cloud의 iOS·Android OAuth 클라이언트 ID다.
 *   그 둘이 생기면 이 함수와 `parseAuthCallback`·`callbackInbox`·`+native-intent.tsx`가 함께
 *   사라진다.
 */
async function signInWithGoogle(): Promise<SignInResult> {
  // 시트 밖 콜백의 지난 실패가 이번 시도 아래에 남아 보이지 않게.
  resetExchangeState()
  const auth = getSupabase().auth
  const redirectTo = Linking.createURL(AUTH_CALLBACK_PATH)

  // 브라우저를 supabase-js가 아니라 여기서 연다. 그래야 돌아오는 URL을 받아 코드를
  // 교환할 수 있다. 검증자는 이 호출이 `localStorage`에 적어 둔다.
  const { data, error } = await auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  })
  if (error) throw error

  // 시트가 기다리는 동안 딥링크로도 들어오는 같은 콜백은 시트의 것이다(`callbackInbox`).
  setSheetWaiting(true)
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo).finally(() =>
    setSheetWaiting(false),
  )
  // 사용자가 시트를 닫았다. 실패가 아니라 마음을 바꾼 것이라 아무것도 알리지 않는다.
  if (result.type !== 'success') return 'cancelled'

  // Android에서는 시트가 기다리는 동안 `mapsy://auth-callback`으로 시작하는 아무 링크나 시트의
  // 답이 된다(expo-web-browser가 앞부분만 본다). 그래서 이 경로도 URL의 문구를 보이지 않는다.
  const callback = parseAuthCallback(result.url)
  if (callback.type === 'cancelled') return 'cancelled'
  if (callback.type === 'error') {
    console.warn('로그인 콜백이 실패를 알림:', callback.message)
    throw new Error(CALLBACK_FAILED)
  }

  // `flowId`로 이 로그인이 적어 둔 검증자를 정확히 집는다. 없으면 auth-js는 마지막으로
  // 시작된 흐름의 것을 읽는데, 그 사이 시트를 두 번 연 사람에게는 그것이 다른 흐름이다.
  const { error: exchangeError } = await auth.exchangeCodeForSession(
    callback.code,
    data.flowId ? { flowId: data.flowId } : undefined,
  )
  if (exchangeError) {
    console.warn('로그인 코드 교환 실패:', exchangeError.message)
    throw new Error(CALLBACK_FAILED)
  }
  return 'signed-in'
}

export function useSignIn() {
  return useMutation({ mutationFn: signInWithGoogle })
}

/** 변수는 시트가 닫히고 교환이 시작될 때 부를 콜백이다(`signInWithApple`). */
export function useAppleSignIn() {
  return useMutation({ mutationFn: (onAuthorized: () => void) => signInWithApple(onAuthorized) })
}

export function useSignOut() {
  return useMutation({
    mutationKey: SIGN_OUT_KEY,
    mutationFn: async () => {
      const auth = getSupabase().auth
      // 성공은 이 호출 동안 `SIGNED_OUT`이 왔는지로 정한다 — 이유는 `decisions.ts`.
      let signedOut = false
      const { data } = auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') signedOut = true
      })
      try {
        const { error } = await auth.signOut()
        if (signOutSucceeded(error, signedOut)) {
          if (error) console.warn('로그아웃이 서버에 닿지 못함:', error.message)
          return
        }
        console.warn('로그아웃 실패:', error?.message)
        throw new Error('잠시 후 다시 시도해주세요.')
      } finally {
        data.subscription.unsubscribe()
      }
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
 * - **쿼리 캐시.** 세션 엔트리만 남긴다 — 지우면 게이트가 한 번 `loading`으로 떨어져 화면
 *   전체가 내려갔다 올라오고, 리스너가 이미 `null`을 써 두었다.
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
      // 시트 밖 콜백의 교환 상태도 사람이 바뀌는 자리에서 비운다 — 앞 사람의 실패가 다음
      // 로그인 화면에 뜨지 않게.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') resetExchangeState()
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
 * 시트 밖으로 들어온 로그인 콜백을 교환한다 — 왜 그런 콜백이 있는지는 `callbackInbox.ts`.
 *
 * 마운트될 때(앱이 콜백으로 새로 켜졌을 때)와 콜백이 새로 들어올 때마다 꺼내 본다. 교환하는
 * 동안과 실패는 `ExchangeState`로 로그인 화면에 보인다 — 버튼이 눌리는 상태로 남거나, 실패가
 * 콘솔에만 남아 사용자가 이유 없이 로그인 화면으로 돌아오면 안 된다.
 */
export function useExchangeDeliveredCallback() {
  useEffect(() => {
    async function exchange() {
      const callback = takeDelivered()
      if (callback === null || !isSupabaseConfigured()) return
      const auth = getSupabase().auth
      const { data } = await auth.getSession()
      const plan = planDelivered(callback, data.session != null)
      if (plan.kind === 'ignore') return
      if (plan.kind === 'reset') {
        resetExchangeState()
        return
      }
      if (plan.kind === 'fail') {
        console.warn('로그인 콜백이 실패를 알림:', plan.detail)
        setExchangeState({ exchanging: false, error: CALLBACK_FAILED })
        return
      }
      setExchangeState({ exchanging: true, error: null })
      const { error } = await auth
        .exchangeCodeForSession(plan.code)
        .catch((thrown: unknown) => ({ error: thrown }))
      if (error) console.warn('로그인 콜백 교환 실패:', errorMessage(error))
      setExchangeState({ exchanging: false, error: error ? CALLBACK_FAILED : null })
    }
    void exchange()
    return subscribe(() => void exchange())
  }, [])
}

export function useExchangeState(): ExchangeState {
  return useSyncExternalStore(subscribe, getExchangeState)
}
