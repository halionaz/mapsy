import { describe, expect, it } from 'vitest'

import { heldImportLink, importPath, isShareUrl, pageHost, sharedProductUrl } from './shareLink'

describe('isShareUrl', () => {
  it('expo-sharing이 여는 주소만', () => {
    expect(isShareUrl('mapsy://expo-sharing')).toBe(true)
    expect(isShareUrl('mapsy:///expo-sharing?x=1')).toBe(true)
    expect(isShareUrl('mapsy://items/expo-sharing')).toBe(false)
  })
})

describe('sharedProductUrl', () => {
  it('링크로 온 것도, 글에 섞인 것도', () => {
    expect(sharedProductUrl([{ shareType: 'url', value: 'https://a.kr/p/1' }])).toBe(
      'https://a.kr/p/1',
    )
    expect(
      sharedProductUrl([{ shareType: 'text', value: '[29CM] 니트\nhttps://29cm.co.kr/p/2' }]),
    ).toBe('https://29cm.co.kr/p/2')
  })

  it('사진·파일은 건너뛰고 첫 상품 링크를', () => {
    expect(
      sharedProductUrl([
        { shareType: 'image', value: 'file:///tmp/a.jpg' },
        { shareType: 'text', value: '링크 없음' },
        { shareType: 'url', value: 'https://b.kr/p/3' },
      ]),
    ).toBe('https://b.kr/p/3')
    expect(sharedProductUrl([{ shareType: 'image', value: 'https://c.kr/a.jpg' }])).toBeNull()
    expect(sharedProductUrl([])).toBeNull()
  })
})

describe('importPath', () => {
  it('링크 대신 표를 싣고, 화면은 표로 링크를 찾는다', () => {
    const path = importPath('https://a.kr/p?x=1&y=2')
    const ticket = path.match(/^\/items\/import\?link=(\w+)$/)?.[1]
    expect(heldImportLink(ticket)).toBe('https://a.kr/p?x=1&y=2')
    expect(importPath('https://a.kr/p?x=1&y=2')).toBe(path)
    expect(importPath('https://b.kr/p')).not.toBe(path)
    expect(importPath(null)).toBe('/items/import')
  })

  it('만들지 않은 표나 배열은 링크가 없다', () => {
    expect(heldImportLink('999')).toBeNull()
    // 표 자리에 링크를 넣어도 열리지 않는다 — 딥링크로 아무 페이지나 띄우는 길.
    expect(heldImportLink('https://a.kr/p')).toBeNull()
    expect(heldImportLink(['1', '2'])).toBeNull()
    expect(heldImportLink(undefined)).toBeNull()
  })
})

describe('pageHost', () => {
  it('사용자 정보를 건너뛴 호스트', () => {
    expect(pageHost('https://www.Musinsa.com/products/1?x=1')).toBe('www.musinsa.com')
    expect(pageHost('https://www.musinsa.com@evil.kr/login')).toBe('evil.kr')
    expect(pageHost('https://a.kr:8443')).toBe('a.kr')
    expect(pageHost('about:blank')).toBeNull()
  })
})
