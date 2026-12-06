import { describe, expect, it } from 'vitest'

import { parseRawPageMeta } from './collect'
import * as pages from './fixtures'

describe('parseRawPageMeta', () => {
  it('수집한 모양 그대로 받고, 사진에 붙은 다른 필드는 버린다', () => {
    const page = {
      ...pages.ably,
      images: [{ src: 'https://a/1.jpg', width: 400, height: 500, onload: 'x' }],
      text: '본문',
    }
    expect(parseRawPageMeta(JSON.stringify(page))).toEqual({
      ...page,
      images: [{ src: 'https://a/1.jpg', width: 400, height: 500 }],
    })
  })

  it('모양이 다르면 null — 페이지의 아무 스크립트나 같은 통로로 보낼 수 있다', () => {
    expect(parseRawPageMeta('not json')).toBeNull()
    expect(parseRawPageMeta('null')).toBeNull()
    expect(parseRawPageMeta(JSON.stringify({ ...pages.ably, meta: { 'og:title': 1 } }))).toBeNull()
    expect(parseRawPageMeta(JSON.stringify({ ...pages.ably, jsonLd: [{}] }))).toBeNull()
    expect(parseRawPageMeta(JSON.stringify({ ...pages.ably, images: [{ src: 1 }] }))).toBeNull()
    const { text: _text, ...withoutText } = pages.ably
    expect(parseRawPageMeta(JSON.stringify(withoutText))).toBeNull()
  })
})
