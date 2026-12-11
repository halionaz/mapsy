import { FunctionsHttpError } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { isDailyLimit, judgedProduct } from './importProduct'
import { readProductPage } from './readProductPage'

const unknownShop = readProductPage({
  url: 'https://shop.example.kr/p/1',
  title: '코트',
  meta: { 'og:title': '울 코트', 'og:image': 'https://shop.example.kr/a.jpg' },
  jsonLd: [],
  images: [{ src: 'https://shop.example.kr/b.jpg', width: 800, height: 800 }],
  text: '',
})!

const judgment = {
  isProductPage: true,
  title: '울 롱 코트',
  categoryId: 'outer.coat',
  colors: ['black'],
  imageIndexes: [1],
  brand: '',
  price: 0,
}

describe('judgedProduct', () => {
  it('판단을 받으면 규칙의 초깃값에 얹는다', () => {
    // 사진 수는 응답이 아니라 보낸 요청의 것으로 센다 — 응답의 1을 믿으면 [1]이 버려진다.
    expect(judgedProduct(unknownShop, { judgment, imageCount: 1 })).toMatchObject({
      draft: { title: '울 롱 코트', categoryId: 'outer.coat', colors: ['black'] },
      imageUrls: [unknownShop.request.images[1]],
    })
  })

  it('판단을 받지 못했거나 모양이 틀리면 규칙의 초깃값 — 사진은 첫 장만', () => {
    const rulesOnly = { ...unknownShop.prefill, imageUrls: [unknownShop.prefill.imageUrls[0]] }
    expect(unknownShop.prefill.imageUrls.length).toBeGreaterThan(1)
    expect(judgedProduct(unknownShop, null)).toEqual(rulesOnly)
    expect(judgedProduct(unknownShop, { error: 'no_judgment' })).toEqual(rulesOnly)
    expect(judgedProduct(unknownShop, { judgment: { title: 'x' } })).toEqual(rulesOnly)
  })

  it('상품 페이지가 아니라고 하면 null', () => {
    expect(
      judgedProduct(unknownShop, { judgment: { ...judgment, isProductPage: false } }),
    ).toBeNull()
  })
})

describe('isDailyLimit', () => {
  const failed = (status: number, body: unknown) =>
    new FunctionsHttpError(new Response(JSON.stringify(body), { status }))

  it('함수가 낸 daily_limit만 오늘 다 쓴 것이다 — 플랫폼의 429는 아니다', async () => {
    expect(await isDailyLimit(failed(429, { error: 'daily_limit' }))).toBe(true)
    expect(await isDailyLimit(failed(429, { message: 'Too Many Requests' }))).toBe(false)
    expect(await isDailyLimit(failed(502, { error: 'daily_limit' }))).toBe(false)
    expect(await isDailyLimit(new Error('network'))).toBe(false)
  })
})
