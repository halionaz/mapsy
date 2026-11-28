import type { SubscribeResume } from '@mapsy/core/lib'

/**
 * 브라우저에서 "앱이 다시 앞으로 왔다" — `useToday`가 자정 타이머 위에 얹는 신호.
 *
 * `visibilitychange`는 절전이라 타이머가 울리지 않은 폰을, `focus`는 숨겨진 적 없이 떠나
 * 있던 데스크톱 탭을 덮는다. 모듈 수준이라 identity가 늘 같다 — `useToday`의 effect가
 * 렌더마다 다시 걸리지 않는다.
 */
export const subscribeWindowResume: SubscribeResume = (onResume) => {
  document.addEventListener('visibilitychange', onResume)
  window.addEventListener('focus', onResume)
  return () => {
    document.removeEventListener('visibilitychange', onResume)
    window.removeEventListener('focus', onResume)
  }
}
