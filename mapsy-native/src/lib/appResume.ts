import { AppState } from 'react-native'

import type { SubscribeResume } from '@mapsy/core/lib'

/**
 * 앱이 다시 앞으로 왔다 — `useToday`가 자정 타이머 위에 얹는 신호. 웹의
 * `visibilitychange`·`focus` 자리다.
 *
 * 모듈 수준이라 identity가 늘 같다 — `useToday`의 effect가 렌더마다 다시 걸리지 않는다.
 */
export const subscribeAppResume: SubscribeResume = (onResume) => {
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') onResume()
  })
  return () => subscription.remove()
}
