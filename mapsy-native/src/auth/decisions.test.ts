import { describe, expect, it } from 'vitest'

import { planDelivered, signOutSucceeded } from './decisions'

describe('signOutSucceeded', () => {
  it('에러가 있어도 그 호출 동안 세션이 끝났으면 성공이다', () => {
    // 오프라인·5xx에서 auth-js는 세션을 지우고 에러를 돌려준다. 실패로 보면 이미 로그인 화면에
    // 있는 사람에게 "로그아웃하지 못했어요"를 띄운다.
    expect(signOutSucceeded(new Error('network'), true)).toBe(true)
  })

  it('에러가 있고 세션이 끝나지 않았으면 실패다', () => {
    // 만료된 토큰으로 오프라인일 때. 성공으로 보면 사용자는 아무 안내 없이 옷장에 남고, 다시
    // 온라인이 되면 계속 로그인 상태다.
    expect(signOutSucceeded(new Error('network'), false)).toBe(false)
  })
})

describe('planDelivered', () => {
  it('이미 로그인돼 있으면 들어온 콜백을 무시한다', () => {
    expect(planDelivered({ type: 'code', code: 'abc' }, true)).toEqual({ kind: 'ignore' })
  })

  it('취소는 실패를 띄우지 않고 상태만 비운다', () => {
    expect(planDelivered({ type: 'cancelled' }, false)).toEqual({ kind: 'reset' })
  })

  it('실패의 이유는 화면이 아니라 detail로만 넘긴다', () => {
    expect(planDelivered({ type: 'error', message: '남의 문장' }, false)).toEqual({
      kind: 'fail',
      detail: '남의 문장',
    })
  })
})
