import { describe, expect, it } from 'vitest'

import { parseAuthCallback } from './parseAuthCallback'

describe('parseAuthCallback', () => {
  it('PKCE 콜백의 코드를 꺼낸다', () => {
    expect(parseAuthCallback('mapsy://auth-callback?code=abc-123')).toEqual({
      type: 'code',
      code: 'abc-123',
    })
  })

  it('프래그먼트로 온 거절을 코드 없음이 아니라 그 이유로 보고한다', () => {
    // 사용자가 Google 동의 화면에서 취소하면 이 모양이 돌아온다. 쿼리만 읽으면 "인증
    // 코드가 없어요"가 되어 무엇이 일어났는지 숨긴다.
    expect(
      parseAuthCallback(
        'mapsy://auth-callback#error=access_denied&error_description=User+denied+access',
      ),
    ).toEqual({ type: 'error', message: 'User denied access' })
  })

  it('에러와 코드가 함께 오면 에러가 이긴다', () => {
    expect(parseAuthCallback('mapsy://auth-callback?code=abc&error=server_error')).toEqual({
      type: 'error',
      message: 'server_error',
    })
  })

  it('아무것도 없으면 실패다', () => {
    expect(parseAuthCallback('mapsy://auth-callback')).toMatchObject({ type: 'error' })
  })
})
