import { beforeEach, describe, expect, it } from 'vitest'

import { deliverCallback, setSheetWaiting, takeDelivered } from './callbackInbox'

describe('callbackInbox', () => {
  beforeEach(() => {
    setSheetWaiting(false)
    takeDelivered()
  })

  it('시트가 기다리는 동안 들어온 콜백은 시트에 맡긴다', () => {
    // 받아 두면 시트와 여기가 같은 코드를 두 번 교환하고, 둘째는 실패로 보인다.
    setSheetWaiting(true)
    expect(deliverCallback('mapsy://auth-callback?code=abc')).toBe(false)
    expect(takeDelivered()).toBeNull()
  })

  it('시트가 없을 때 들어온 콜백은 받아 두고, 한 번만 꺼내 준다', () => {
    expect(deliverCallback('mapsy://auth-callback?code=abc')).toBe(true)
    expect(takeDelivered()).toEqual({ type: 'code', code: 'abc' })
    expect(takeDelivered()).toBeNull()
  })
})
