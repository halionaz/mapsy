import { describe, expect, it } from 'vitest'

import { locateProduct } from './shops'

describe('locateProduct', () => {
  it('아는 쇼핑몰: 어디서 들어왔든 같은 상품은 같은 정규 주소로', () => {
    for (const url of [
      'https://www.musinsa.com/products/7703944',
      'https://www.musinsa.com/products/7703944?utm_source=share',
      'https://www.musinsa.com/app/goods/7703944',
    ]) {
      expect(locateProduct(url)).toEqual({
        url: 'https://www.musinsa.com/products/7703944',
        shopLabel: '무신사',
        marketplace: true,
      })
    }
    expect(locateProduct('https://mobile.a-bly.com/goods/78127381')?.url).toBe(
      'https://m.a-bly.com/goods/78127381',
    )
    expect(
      locateProduct('https://www.uniqlo.com/kr/ko/products/E465185-000/00?colorDisplayCode=69')
        ?.url,
    ).toBe('https://www.uniqlo.com/kr/ko/products/E465185-000')
    expect(
      locateProduct('https://www.spao.com/i/item?lowerVendNo=LV26000002&itemNo=2607013428')?.url,
    ).toBe('https://www.spao.com/i/item?itemNo=2607013428&lowerVendNo=LV26000002')
  })

  it('입점몰은 도메인과 그 하위 도메인으로 안다 — 이름이 비슷한 남의 도메인은 아니다', () => {
    expect(locateProduct('https://smartstore.naver.com/shop/products/1')?.marketplace).toBe(true)
    expect(locateProduct('https://www.29cm.co.kr/products/1')?.marketplace).toBe(true)
    expect(locateProduct('https://www.spao.com/i/item?itemNo=1&lowerVendNo=V')?.marketplace).toBe(
      false,
    )
    expect(locateProduct('https://notnaver.com/p/1')?.marketplace).toBe(false)
  })

  it('아는 쇼핑몰의 상품이 아닌 페이지는 null', () => {
    expect(locateProduct('https://www.musinsa.com/main')).toBeNull()
    // lowerVendNo 없이는 스파오가 상품을 보여주지 않는다.
    expect(locateProduct('https://www.spao.com/i/item?itemNo=2607013428')).toBeNull()
  })

  it('모르는 사이트: 추적용 쿼리만 떼고, 상품 번호가 있는 쿼리는 남긴다', () => {
    expect(
      locateProduct(
        'https://Shop.Example.kr/product/detail.html?utm_source=kakao&product_no=123&fbclid=x#review',
      ),
    ).toEqual({
      url: 'https://shop.example.kr/product/detail.html?product_no=123',
      shopLabel: null,
      marketplace: false,
    })
    expect(locateProduct('https://shop.example.kr/p/1?utm_medium=share')?.url).toBe(
      'https://shop.example.kr/p/1',
    )
  })

  it('모르는 사이트: 해시로 길을 찾는 상품 주소와 포트는 상품의 일부다', () => {
    expect(locateProduct('https://shop.example.kr/#/product/123')?.url).toBe(
      'https://shop.example.kr/#/product/123',
    )
    expect(locateProduct('https://shop.example.kr/#!/product/456')?.url).toBe(
      'https://shop.example.kr/#!/product/456',
    )
    expect(locateProduct('https://shop.example.kr:8443/p/1')?.url).toBe(
      'https://shop.example.kr:8443/p/1',
    )
    expect(locateProduct('https://shop.example.kr:443/p/1')?.url).toBe(
      'https://shop.example.kr/p/1',
    )
  })

  it('호스트를 정확히 본다 — 비슷한 이름은 그 쇼핑몰이 아니고, https가 아니면 받지 않는다', () => {
    expect(locateProduct('https://www.musinsa.com.evil.io/products/1')?.shopLabel).toBeNull()
    expect(locateProduct('https://evil.io/www.musinsa.com/products/1')?.shopLabel).toBeNull()
    expect(locateProduct('http://www.musinsa.com/products/1')).toBeNull()
  })
})
