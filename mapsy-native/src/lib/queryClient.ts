import { QueryClient } from '@tanstack/react-query'

/**
 * 앱의 쿼리 캐시 하나. 웹의 `AppProviders`와 같은 기본값이다 — 옷장은 한 번 통째로 받아
 * 클라이언트에서 거른다(PRD §8.4).
 *
 * 루트 레이아웃 밖에 두는 것은, 라우터보다 먼저 도는 `+native-intent.tsx`가 세션을 동기로 읽어야
 * 해서다. 훅이 닿지 않는 자리다.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 60 * 1000,
      gcTime: 60 * 60 * 1000,
      retry: 2,
    },
  },
})
