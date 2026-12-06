import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'

import { forgetPendingUploads } from '../item'
import { getSupabase, isSupabaseConfigured } from '../supabase'
import { fetchSession } from './fetchSession'
import { authKeys } from './queryKeys'

/**
 * 인증의 쿼리 계층 — PRD §3.
 *
 * 세션도 서버 상태라 캐시 엔트리 하나에 둔다. 훅마다 `useState` + `getSession`을 두던
 * 시절에는 호출부마다 따로 물었다. 이제 몇 곳에서 부르든 요청은 한 번이고 답은 하나다.
 *
 * 그 엔트리에 쓰는 것이 둘이다 — 최초 `getSession`, 그리고 `useAuthListener`. 후자가
 * OAuth 리다이렉트로 돌아온 세션과 로그아웃을 모두 실어 나른다.
 */

/**
 * 현재 인증 상태.
 *
 * `unconfigured`가 에러가 아니라 일급 상태인 것은, 그것이 없으면 Supabase 프로젝트가
 * 생기기 전까지 앱을 쓸 수 없어 UI를 만들 수 없기 때문이다. 화면은 그것을 미리보기 모드로
 * 취급하고 그냥 그린다.
 *
 * `loading`이 필요한 것은 저장된 토큰을 읽는 일이 비동기이기 때문이다. `anonymous`로
 * 합치면 이미 로그인한 사람이 콜드 스타트마다 한 프레임씩 로그인 화면으로 튕긴다.
 *
 * `offline`은 로그인돼 있는데 지금은 그 세션을 쓸 수 없는 상태다. 액세스 토큰이 만료된 채(한
 * 시간 넘게 안 쓴 뒤) 오프라인으로 켜면 auth-js는 갱신에 실패한다. 저장된 세션은 지우지 않지만
 * `getSession()`은 세션 없이 에러만 준다. 이것을 `anonymous`로 읽으면 로그아웃하지 않은 사람에게
 * 로그인 화면을 보인다. 연결이 돌아와 갱신되면 `authenticated`가 된다 — 리스너가 받는
 * `TOKEN_REFRESHED`로든, 아래의 다시 묻기로든.
 */
export type SessionState =
  | { status: 'loading' }
  | { status: 'authenticated'; session: Session }
  | { status: 'anonymous' }
  | { status: 'unconfigured' }
  | {
      status: 'offline'
      /**
       * 지금 다시 묻는다. 묻는 중인지는 일부러 싣지 않는다 — 아래 간격의 다시 묻기도 그것을 켜서,
       * 버튼이 15초마다 한 프레임씩 스피너로 깜빡인다.
       */
      retry: () => void
    }

/**
 * 오프라인으로 남아 있는 동안 다시 묻는 간격.
 *
 * 네이티브에서는 auth-js의 자동 갱신 타이머가 앱이 한 번 백그라운드를 다녀와야 돈다
 * (`mapsy-native/src/app/_layout.tsx`의 `startAutoRefresh`). 그래서 기다리기만 하면 연결이
 * 돌아와도 들어가지 못한다. auth-js는 같은 갱신 토큰의 실패를 60초 동안 캐시하므로
 * (`REFRESH_FAILURE_COOLDOWN_MS`) 그보다 촘촘해도 서버에는 닿지 않는다.
 */
const OFFLINE_RETRY_MS = 15_000

export function useSession(): SessionState {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: authKeys.session(),
    queryFn: fetchSession,
    enabled: isSupabaseConfigured(),
    // 세션은 시간이 지나 낡지 않는다 — 바뀌면 `useAuthListener`가 말해준다.
    staleTime: Infinity,
    gcTime: Infinity,
    // 저장된 토큰을 읽는 일이라 다시 물어도 대개 같은 답이다. 예외는 네이티브에서 잠긴 기기의
    // Keychain이 열쇠를 주지 않을 때(`mapsy-native/src/lib/encryptedStorage.ts`) — 드물어서 그때는
    // 로그인 화면을 한 번 보이는 것으로 받아들였다.
    retry: false,
    refetchInterval: (query) => (isOffline(query.state.error) ? OFFLINE_RETRY_MS : false),
  })

  if (!isSupabaseConfigured()) return { status: 'unconfigured' }
  if (isPending) return { status: 'loading' }
  if (data) return { status: 'authenticated', session: data }
  if (isOffline(error)) {
    return { status: 'offline', retry: () => void refetch() }
  }
  return { status: 'anonymous' }
}

/** 세션을 읽지 못한 이유가 연결인지 — 저장된 세션이 남아 있다는 뜻이다(auth-js의 `_callRefreshToken`). */
function isOffline(error: unknown): boolean {
  return isAuthRetryableFetchError(error)
}

/**
 * 세션 캐시에 쓰는 유일한 리스너. 앱이 프로바이더 안에서 한 번만 마운트한다 — 웹은
 * `AppProviders`.
 *
 * `useSession` 안이 아니라 밖에 있는 것은, 안에 두면 호출부 하나마다 구독이 하나씩 붙고
 * 인증 이벤트가 올 때마다 같은 쓰기가 그 수만큼 반복되기 때문이다. 그리고 읽기만 하는
 * 시그니처가 전역 구독을 설치하는 것은 호출부에서 보이지 않는다.
 */
export function useAuthListener() {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!isSupabaseConfigured()) return

    const { data: listener } = getSupabase().auth.onAuthStateChange((event, session) => {
      // 세션이 끝나면 그 사람의 진행 중인 등록도 끝난다 — 이벤트로 끝난 세션(다른 기기의 전역
      // 로그아웃, 거절된 갱신)도 같다. 웹과 네이티브가 이 리스너를 함께 쓰므로 여기 한 곳이다.
      if (event === 'SIGNED_OUT') forgetPendingUploads()
      // 취소하지 않으면 아직 날아가고 있는 `getSession`이 로그인 직후에 도착해, 방금 쓴
      // 세션을 로그인 전 스냅숏으로 덮는다. 웹의 `features/auth/model/queries.test.tsx`가
      // 붙들고 있다.
      void queryClient.cancelQueries({ queryKey: authKeys.all })
      queryClient.setQueryData(authKeys.session(), session)
    })

    return () => listener.subscription.unsubscribe()
  }, [queryClient])
}
