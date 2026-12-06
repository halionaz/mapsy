import { describe, expect, it } from 'vitest'

import { planDelivered, planIncomingLink, signOutSucceeded } from './decisions'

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
  it('로그인 전에 들어온 코드는 교환한다', () => {
    // 콜드 스타트·늦게 끝난 탭의 로그인을 마무리하는 유일한 길이다. 무시하면 방금 마친 로그인을
    // 다시 해야 한다.
    expect(planDelivered({ type: 'code', code: 'abc' }, false)).toEqual({
      kind: 'exchange',
      code: 'abc',
    })
  })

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

describe('planIncomingLink', () => {
  const item = 'mapsy://items/abc'

  it('로그인 전에 실행 중 열린 링크는 무시한다', () => {
    // 열면 라우터가 상세를 push하고 가드가 그 자리를 로그인으로 바꿔, 로그인 화면이 하나 더 쌓인다.
    expect(planIncomingLink(item, false, false)).toBeNull()
  })

  it('새로 켜질 때는 들어가지 못해도 그대로 연다 — 쌓일 스택이 없다', () => {
    expect(planIncomingLink(item, true, false)).toBe(item)
  })

  it('들어간 사람에게는 그대로 연다', () => {
    expect(planIncomingLink(item, false, true)).toBe(item)
  })

  it('로그인 링크는 실행 중이면 머물고, 새로 켜졌으면 홈으로', () => {
    expect(planIncomingLink('mapsy://login', false, true)).toBeNull()
    expect(planIncomingLink('mapsy:///login?x=1', true, false)).toBe('/')
  })
})
