import { describe, expect, it } from 'vitest'

import { isAuthCallbackUrl, linkPath, parseAuthCallback } from './parseAuthCallback'

describe('parseAuthCallback', () => {
  it('PKCE 콜백의 코드를 꺼낸다', () => {
    expect(parseAuthCallback('mapsy://auth-callback?code=abc-123')).toEqual({
      type: 'code',
      code: 'abc-123',
    })
  })

  it('동의 화면의 취소는 실패가 아니라 취소다', () => {
    // 사용자가 Google 동의 화면에서 취소하면 이 모양이 프래그먼트로 돌아온다. 실패로 보면
    // "다시 시도해주세요"가 뜨는데, 시트를 닫은 것과 같은 마음을 바꾼 것이다.
    expect(
      parseAuthCallback(
        'mapsy://auth-callback#error=access_denied&error_description=User+denied+access',
      ),
    ).toEqual({ type: 'cancelled' })
  })

  it('같은 access_denied라도 Supabase가 실패 코드를 붙이면 실패다', () => {
    // 차단된 계정을 취소로 삼키면 사용자는 아무 말 없이 로그인 화면에 돌아온다.
    expect(
      parseAuthCallback(
        'mapsy://auth-callback#error=access_denied&error_code=user_banned&error_description=User+is+banned',
      ),
    ).toEqual({ type: 'error', message: 'User is banned' })
  })

  it('프래그먼트로 온 실패를 코드 없음이 아니라 그 이유로 보고한다', () => {
    // 쿼리만 읽으면 "인증 코드가 없어요"가 되어 무엇이 일어났는지 숨긴다.
    expect(
      parseAuthCallback('mapsy://auth-callback#error=server_error&error_description=Boom'),
    ).toEqual({ type: 'error', message: 'Boom' })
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

describe('isAuthCallbackUrl', () => {
  it('스킴으로도 경로로도 들어오는 콜백을 알아본다', () => {
    expect(isAuthCallbackUrl('mapsy://auth-callback?code=abc')).toBe(true)
    expect(isAuthCallbackUrl('/auth-callback#error=access_denied')).toBe(true)
  })

  it('이름이 비슷한 다른 경로는 콜백이 아니다', () => {
    // 부분 문자열로 보면 걸린다 — 그러면 어떤 링크든 로그인 콜백 행세를 한다.
    expect(isAuthCallbackUrl('mapsy://auth-callback-x?code=abc')).toBe(false)
    expect(isAuthCallbackUrl('mapsy://items/auth-callback')).toBe(false)
  })
})

describe('linkPath', () => {
  it('스킴으로 오든 /로 오든 같은 경로다', () => {
    // 라우터는 이 모두를 같은 로그인 화면으로 연다. 하나라도 놓치면 그 모양의 링크만 게이트를
    // 거치지 않는다(`+native-intent.tsx`).
    for (const url of [
      'mapsy://login',
      'mapsy:///login',
      'mapsy:////login',
      '/login',
      'login',
      'mapsy://login/?from=mail#x',
    ]) {
      expect(linkPath(url)).toBe('login')
    }
    expect(linkPath('mapsy://items/login')).toBe('items/login')
    expect(linkPath('mapsy://items//x')).toBe('items/x')
  })
})
