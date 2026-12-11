import { describe, expect, it } from 'vitest'

import { LIMITS } from '../config'
import * as pages from './fixtures'
import { applyJudgment, parseImportJudgment, type ImportJudgment } from './judgment'
import { readProductPage } from './readProductPage'

const reading = readProductPage({
  ...pages.ably,
  images: [{ src: 'https://imgb.a-bly.com/data/goods/detail-1.jpg', width: 800, height: 800 }],
})!

const judgment: ImportJudgment = {
  isProductPage: true,
  title: '레이스 슬림 티',
  categoryId: 'top.tshirt_long',
  colors: ['white'],
  imageIndexes: [1, 0],
  brand: '모델이 읽은 브랜드',
  price: 99000,
  seasons: ['spring', 'fall'],
}

describe('applyJudgment', () => {
  it('판단은 이름·카테고리·색·계절·사진을 정하고, 브랜드·가격은 페이지의 사실이 이긴다', () => {
    expect(applyJudgment(reading, judgment)).toEqual({
      sourceUrl: 'https://m.a-bly.com/goods/78127381',
      draft: {
        purchasePlace: '에이블리',
        title: '레이스 슬림 티',
        categoryId: 'top.tshirt_long',
        colors: ['white'],
        seasons: ['spring', 'fall'],
        brand: '아이레브',
        price: 25080,
      },
      imageUrls: [
        'https://imgb.a-bly.com/data/goods/detail-1.jpg',
        'https://imgb.a-bly.com/data/goods/e0b50a22f27f07812751e0053a9fc2ae.webp',
      ],
    })
  })

  it('사실이 없으면 판단의 브랜드·가격을, 판단이 비운 자리는 규칙의 것을', () => {
    const bare = readProductPage({
      url: 'https://shop.example.kr/p/1',
      title: '코트',
      meta: { 'og:title': '울 코트', 'og:image': 'https://shop.example.kr/a.jpg' },
      jsonLd: [],
      images: [],
      text: '',
    })!
    expect(
      applyJudgment(bare, {
        ...judgment,
        title: null,
        categoryId: null,
        colors: [],
        imageIndexes: [],
        seasons: [],
      }),
    ).toEqual({
      sourceUrl: 'https://shop.example.kr/p/1',
      draft: {
        title: '울 코트',
        categoryId: 'outer.coat',
        brand: '모델이 읽은 브랜드',
        price: 99000,
      },
      imageUrls: ['https://shop.example.kr/a.jpg'],
    })
  })

  it('상품 페이지가 아니라고 하면 null — 아는 쇼핑몰은 주소로 이미 알아 규칙의 초깃값을', () => {
    const unknownShop = readProductPage({ ...pages.ably, url: 'https://shop.example.kr/p/1' })!
    expect(applyJudgment(unknownShop, { ...judgment, isProductPage: false })).toBeNull()
    expect(applyJudgment(reading, { ...judgment, isProductPage: false })).toEqual(reading.prefill)
  })

  it('페이지가 밝힌 가격을 규칙이 일부러 비웠으면 판단도 채우지 않는다', () => {
    const variants = readProductPage({
      ...pages.uniqlo,
      jsonLd: [
        JSON.stringify({
          '@type': 'ProductGroup',
          name: '셔츠',
          hasVariant: [
            { '@type': 'Product', offers: { price: '19900', priceCurrency: 'KRW' } },
            { '@type': 'Product', offers: { price: '29900', priceCurrency: 'KRW' } },
          ],
        }),
      ],
    })!
    expect(variants.prefill.draft.price).toBeUndefined()
    expect(applyJudgment(variants, judgment)?.draft.price).toBeUndefined()
  })

  it('이 요청에 없는 사진 번호는 버린다', () => {
    expect(applyJudgment(reading, { ...judgment, imageIndexes: [7, 0] })?.imageUrls).toEqual([
      'https://imgb.a-bly.com/data/goods/e0b50a22f27f07812751e0053a9fc2ae.webp',
    ])
  })
})

describe('parseImportJudgment', () => {
  it('어휘 밖의 값, 범위 밖·중복 번호를 버리고 상한으로 자른다', () => {
    expect(
      parseImportJudgment(
        {
          isProductPage: true,
          title: '  ',
          categoryId: 'top.unknown',
          colors: ['black', 'teal', 'black', 'white', 'gray', 'navy'],
          imageIndexes: [2, 2, -1, 1.5, 9, 0, 1, 3, 4, 5],
          brand: 'X',
          price: '1,000원',
          seasons: ['winter', 'monsoon', 'winter', 'fall'],
        },
        8,
      ),
    ).toEqual({
      isProductPage: true,
      title: null,
      categoryId: null,
      colors: ['black', 'white', 'gray'],
      imageIndexes: [2, 0, 1, 3, 4],
      brand: 'X',
      price: null,
      seasons: ['winter', 'fall'],
    })
  })

  it('계절이 없으면(프롬프트 v1) 빈 목록 — 규칙도 비워 두므로 폼은 비어 있다', () => {
    expect(parseImportJudgment({ isProductPage: true }, 0)?.seasons).toEqual([])
  })

  it('모델이 읽어 온 자리표시 브랜드는 버린다', () => {
    expect(
      parseImportJudgment({ isProductPage: true, brand: '자체제작 상품' }, 0)?.brand,
    ).toBeNull()
  })

  it('이름은 폼의 상한으로 자른다', () => {
    expect(
      parseImportJudgment({ isProductPage: true, title: '가'.repeat(LIMITS.title + 20) }, 0)?.title,
    ).toHaveLength(LIMITS.title)
  })

  it('모양이 아니면 null', () => {
    expect(parseImportJudgment(null, 1)).toBeNull()
    expect(parseImportJudgment({ isProductPage: 'yes' }, 1)).toBeNull()
  })
})
