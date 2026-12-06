import { describe, expect, it } from 'vitest'

import { findProductUrl } from './findProductUrl'

describe('findProductUrl', () => {
  it('쇼핑 앱이 붙인 글에서 첫 링크만', () => {
    expect(
      findProductUrl(
        '[무신사] 기모 세미와이드 데님\nhttps://www.musinsa.com/products/123?share=1 공유',
      ),
    ).toBe('https://www.musinsa.com/products/123?share=1')
    expect(findProductUrl('a https://a.kr/1 b https://b.kr/2')).toBe('https://a.kr/1')
  })

  it('링크 뒤에 붙은 한글·문장부호·괄호는 떼어 낸다', () => {
    expect(findProductUrl('여기요https://m.a-bly.com/goods/1에서 봤어요')).toBe(
      'https://m.a-bly.com/goods/1',
    )
    expect(findProductUrl('(https://shop.example.kr/p/1).')).toBe('https://shop.example.kr/p/1')
    expect(findProductUrl("'https://a.kr/p/1'")).toBe('https://a.kr/p/1')
  })

  it('주소 안의 따옴표와 짝이 맞는 괄호는 남긴다', () => {
    expect(findProductUrl("https://shop.com/men's-coat/123")).toBe(
      "https://shop.com/men's-coat/123",
    )
    expect(findProductUrl('(https://a.kr/wiki/Foo_(bar))')).toBe('https://a.kr/wiki/Foo_(bar)')
  })

  it('스킴 없는 주소는 글 전체가 주소일 때만', () => {
    expect(findProductUrl(' musinsa.com/products/1 ')).toBe('https://musinsa.com/products/1')
    expect(findProductUrl('이거 musinsa.com/products/1')).toBeNull()
    expect(findProductUrl('1.5')).toBeNull()
  })

  it('링크가 없거나 웹 주소가 아니면 null', () => {
    expect(findProductUrl('그냥 글')).toBeNull()
    expect(findProductUrl('')).toBeNull()
    expect(findProductUrl('http://localhost:3000/a')).toBeNull()
    expect(findProductUrl('mapsy://items/1')).toBeNull()
    expect(findProductUrl('https://user@a.kr/p')).toBeNull()
    expect(findProductUrl('https://a.kr:8443/p')).toBe('https://a.kr:8443/p')
  })
})
