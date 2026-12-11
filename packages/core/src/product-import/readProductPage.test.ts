import { describe, expect, it } from 'vitest'

import { LIMITS } from '../config'
import type { ItemDraft } from '../item'
import type { RawPageMeta } from './collect'
import * as pages from './fixtures'
import { IMPORT_REQUEST_LIMITS, readProductPage, type ProductPrefill } from './readProductPage'

// 초깃값의 키는 전부 ItemDraft의 것이고 타입도 맞는다 — 폼 쪽 이름이 바뀌면 여기서 컴파일이 깨진다.
// 키가 하나라도 겹치면 TS는 나머지가 어긋나도 대입을 허용해, 앱의 호출부에서는 조용히 빠진다.
type PrefillFitsDraft =
  ProductPrefill extends Pick<Partial<ItemDraft>, keyof ProductPrefill> ? true : never
const prefillFitsDraft: PrefillFitsDraft = true
void prefillFitsDraft

function prefillOf(page: RawPageMeta) {
  return readProductPage(page)?.prefill
}

describe('readProductPage — 실제 상품 페이지의 규칙 초깃값', () => {
  it('무신사: JSON-LD에서 이름·브랜드·가격·분류·상세 컷까지', () => {
    expect(prefillOf(pages.musinsa)).toEqual({
      sourceUrl: 'https://www.musinsa.com/products/7703944',
      draft: {
        purchasePlace: '무신사',
        title: '브러쉬드 헨리넥 버튼 오버핏 니트 민트',
        categoryId: 'top.knit',
        brand: '칙스',
        price: 42700,
        // "민트"는 팔레트 사이의 색이라 채우지 않는다.
      },
      imageUrls: [
        'https://image.msscdn.net/images/goods_img/20261104/7703944/7703944_17937700075614_500.jpg',
        'https://image.msscdn.net/images/prd_img/20261104/7703944/detail_7703944_17937700082578_500.jpg',
        'https://image.msscdn.net/images/prd_img/20261104/7703944/detail_7703944_17937700084033_500.jpg',
        'https://image.msscdn.net/images/prd_img/20261104/7703944/detail_7703944_17937700085542_500.jpg',
      ],
    })
  })

  it('에이블리: JSON-LD가 없어 OG·product 메타와 keywords로', () => {
    expect(prefillOf(pages.ably)).toEqual({
      sourceUrl: 'https://m.a-bly.com/goods/78127381',
      draft: {
        purchasePlace: '에이블리',
        title: 'REBE MADE 에블린 레이스 슬림 핏티',
        categoryId: 'top.tshirt_long',
        brand: '아이레브',
        price: 25080,
      },
      imageUrls: ['https://imgb.a-bly.com/data/goods/e0b50a22f27f07812751e0053a9fc2ae.webp'],
    })
  })

  it('스파오: 앞머리 꼬리표와 끝의 품번을 떼고, 색 목록은 채우지 않는다', () => {
    expect(prefillOf(pages.spao)).toEqual({
      sourceUrl: 'https://www.spao.com/i/item?itemNo=2607013428&lowerVendNo=LV26000002',
      draft: {
        purchasePlace: '스파오',
        title: '후드 재킷',
        categoryId: 'outer.jacket',
        brand: '스파오',
        price: 56900,
      },
      imageUrls: [
        'https://spao-item.elandrs.com/r/image/item/2026-11-25/6d0df925-23c2-407d-a411-99641136e1a1.jpg',
      ],
    })
  })

  it('유니클로: 가격은 변형에만 있고, 페이지가 기본으로 고른 색·사이즈는 채우지 않는다', () => {
    const prefill = prefillOf(pages.uniqlo)
    expect(prefill?.sourceUrl).toBe('https://www.uniqlo.com/kr/ko/products/E465185-000')
    expect(prefill?.draft).toEqual({
      purchasePlace: '유니클로',
      title: 'AIRism코튼오버사이즈크루넥T(5부)',
      categoryId: 'top.tshirt_short',
      brand: 'UNIQLO',
      price: 19900,
    })
    // og:image가 대표 컷이고, JSON-LD의 것은 착용·상세 컷이다. 올리는 것은 다섯 장까지.
    expect(prefill?.imageUrls[0]).toBe(
      'https://image.uniqlo.com/UQ/ST3/kr/imagesgoods/465185/item/krgoods_69_465185_3x4.jpg',
    )
    expect(prefill?.imageUrls).toHaveLength(5)
  })
})

describe('readProductPage — LLM 요청', () => {
  it('사실은 코드가 뽑아 넘기고, 사진 후보는 og → JSON-LD → 페이지 순으로 겹치지 않게', () => {
    const reading = readProductPage({
      ...pages.musinsa,
      images: [
        // og:image와 같은 주소는 한 번만
        {
          src: 'https://image.msscdn.net/images/goods_img/20261104/7703944/7703944_17937700075614_500.jpg',
          width: 500,
          height: 600,
        },
        // 상세 페이지를 길게 자른 조각과 가로 배너는 사진이 아니다 — 빼지 않으면 이것들이
        // 다섯 번째 자리를 차지한다.
        { src: 'https://image.msscdn.net/detail/slice.jpg', width: 800, height: 5734 },
        { src: 'https://image.msscdn.net/banner/wide.jpg', width: 6480, height: 864 },
        { src: 'https://image.msscdn.net/recommend/other.jpg', width: 600, height: 600 },
      ],
      text: '칙스\n브러쉬드 헨리넥 버튼 오버핏 니트 민트\n42,700원',
    })
    expect(reading?.request).toEqual({
      url: 'https://www.musinsa.com/products/7703944',
      siteName: '무신사',
      facts: {
        name: '브러쉬드 헨리넥 버튼 오버핏 니트 민트',
        brand: '칙스',
        price: 42700,
        categoryPath: ['상의', '니트/스웨터'],
        colorName: '민트',
      },
      images: [
        'https://image.msscdn.net/images/goods_img/20261104/7703944/7703944_17937700075614_500.jpg',
        'https://image.msscdn.net/images/prd_img/20261104/7703944/detail_7703944_17937700082578_500.jpg',
        'https://image.msscdn.net/images/prd_img/20261104/7703944/detail_7703944_17937700084033_500.jpg',
        'https://image.msscdn.net/images/prd_img/20261104/7703944/detail_7703944_17937700085542_500.jpg',
        'https://image.msscdn.net/recommend/other.jpg',
      ],
      text: '칙스\n브러쉬드 헨리넥 버튼 오버핏 니트 민트\n42,700원',
    })
  })
})

describe('readProductPage — 받는 것과 받지 않는 것', () => {
  it('모르는 사이트도 받는다 — 구매처는 og:site_name, 상품인지는 LLM이 본다', () => {
    const reading = readProductPage({
      url: 'https://shop.example.kr/product/detail.html?product_no=123&utm_source=kakao',
      title: '울 블렌드 코트',
      meta: { 'og:title': '울 블렌드 코트', 'og:site_name': '예시샵' },
      jsonLd: [],
      images: [],
      text: '',
    })
    expect(reading?.prefill.sourceUrl).toBe(
      'https://shop.example.kr/product/detail.html?product_no=123',
    )
    expect(reading?.prefill.draft).toEqual({
      purchasePlace: '예시샵',
      title: '울 블렌드 코트',
      categoryId: 'outer.coat',
    })
  })

  it('모르는 사이트의 keywords는 사이트 공통 단어라 규칙이 분류로 읽지 않는다 — LLM에는 넘긴다', () => {
    const reading = readProductPage({
      url: 'https://shop.example.kr/p/1',
      title: '',
      meta: {
        'og:title': '와이드 팬츠',
        keywords: '여성의류, 원피스, 블라우스, 니트, 가디건, 코트, 자켓, 스커트, 팬츠, 20대쇼핑몰',
      },
      jsonLd: [],
      images: [],
      text: '',
    })
    expect(reading?.prefill.draft.categoryId).toBeUndefined()
    expect(reading?.request.facts.categoryPath).toHaveLength(IMPORT_REQUEST_LIMITS.categoryPath)
    expect(reading?.request.facts.categoryPath[0]).toBe('여성의류')
  })

  it('LLM 요청은 서버의 상한 안으로 자른다 — 넘으면 서버가 요청을 거절한다', () => {
    const long = '가'.repeat(IMPORT_REQUEST_LIMITS.short + 50)
    const request = readProductPage({
      ...pages.musinsa,
      jsonLd: [
        JSON.stringify({
          '@type': 'Product',
          name: long,
          color: long,
          category: Array.from({ length: 15 }, (_, i) => `단계${i}`).join(' > '),
        }),
      ],
      images: [
        { src: `https://image.msscdn.net/${'a'.repeat(2000)}.jpg`, width: 600, height: 600 },
      ],
      // 끝에서 서로게이트 쌍이 갈린다
      text: `${'가'.repeat(IMPORT_REQUEST_LIMITS.text - 1)}👕`,
    })!.request
    expect(request.facts.name).toHaveLength(IMPORT_REQUEST_LIMITS.short)
    expect(request.facts.colorName).toHaveLength(IMPORT_REQUEST_LIMITS.short)
    expect(request.facts.categoryPath).toHaveLength(IMPORT_REQUEST_LIMITS.categoryPath)
    expect(request.facts.categoryPath.at(-1)).toBe('단계9')
    expect(request.images.every((url) => url.length <= IMPORT_REQUEST_LIMITS.imageUrl)).toBe(true)
    expect(request.text).toBe('가'.repeat(IMPORT_REQUEST_LIMITS.text - 1))

    const longUrl = readProductPage({
      ...pages.musinsa,
      url: `https://shop.example.kr/p/1?q=${'x'.repeat(IMPORT_REQUEST_LIMITS.url)}`,
    })!
    expect(longUrl.request.url).toHaveLength(IMPORT_REQUEST_LIMITS.url)
    expect(longUrl.prefill.sourceUrl.length).toBeGreaterThan(IMPORT_REQUEST_LIMITS.url)
  })

  it('JSON-LD: 페이지의 mainEntity와 IRI 모양의 타입, 소수점·소문자 통화의 가격', () => {
    const prefill = prefillOf({
      url: 'https://shop.example.kr/p/1',
      title: '',
      meta: {},
      jsonLd: [
        JSON.stringify({
          '@type': 'ItemPage',
          mainEntity: {
            '@type': 'https://schema.org/Product',
            name: '울 코트',
            offers: { price: '39000.00', priceCurrency: 'krw' },
          },
        }),
      ],
      images: [],
      text: '',
    })
    expect(prefill?.draft).toEqual({ title: '울 코트', categoryId: 'outer.coat', price: 39000 })
  })

  it('offers에 가격이 없으면 메타의 가격, DB 상한을 넘는 가격은 버린다', () => {
    const page = {
      url: 'https://shop.example.kr/p/1',
      title: '',
      jsonLd: [JSON.stringify({ '@type': 'Product', name: '코트', offers: { '@type': 'Offer' } })],
      images: [],
      text: '',
    }
    expect(prefillOf({ ...page, meta: { 'product:price:amount': '59,000' } })?.draft.price).toBe(
      59000,
    )
    expect(
      prefillOf({ ...page, meta: { 'product:price:amount': String(LIMITS.price + 1) } })?.draft
        .price,
    ).toBeUndefined()
  })

  it('가격: 읽지 못한 값은 밝히지 않은 것이고, 외화와 통화 없는 소수점은 원으로 읽지 않는다', () => {
    const read = (offers: unknown, meta: Record<string, string> = {}) =>
      readProductPage({
        url: 'https://shop.example.kr/p/1',
        title: '',
        meta,
        jsonLd: [JSON.stringify({ '@type': 'Product', name: '코트', offers })],
        images: [],
        text: '',
      })!
    const priceOf = (reading: ReturnType<typeof read>) => [
      reading.prefill.draft.price,
      reading.priceListed,
    ]
    // 품절 변형 하나가 빈 값이어도 나머지의 가격, 통화가 null이면 원
    expect(
      priceOf(
        read([
          { price: 39000, priceCurrency: null },
          { price: '', priceCurrency: 'KRW' },
        ]),
      ),
    ).toEqual([39000, true])
    // 읽지 못한 값 — 판단이 채울 수 있다
    expect(priceOf(read(undefined, { 'product:price:amount': '₩39,000' }))).toEqual([
      undefined,
      false,
    ])
    expect(priceOf(read({ price: '39.000' }))).toEqual([undefined, false])
    expect(priceOf(read({ price: '39.00' }))).toEqual([undefined, false])
    // 외화는 밝힌 것이라 판단도 채우지 않는다 — 기호로 적은 것도
    expect(priceOf(read({ price: '40', priceCurrency: 'USD' }))).toEqual([undefined, true])
    expect(priceOf(read({ price: '29.99', priceCurrency: '$' }))).toEqual([undefined, true])
    // 소수점을 쉼표로 쓴 외국 표기는 원으로 읽지 않는다
    expect(priceOf(read({ price: '39,00' }))).toEqual([undefined, false])
    expect(priceOf(read({ price: '39000', priceCurrency: '￦' }))).toEqual([39000, true])
    // offer에 통화가 없으면(빈 문자열도) 메타의 통화
    expect(priceOf(read({ price: '39' }, { 'product:price:currency': 'USD' }))).toEqual([
      undefined,
      true,
    ])
    expect(
      priceOf(read({ price: '39', priceCurrency: '' }, { 'product:price:currency': 'USD' })),
    ).toEqual([undefined, true])
    // 원을 한국어로 적어도 원이다
    expect(
      priceOf(read(undefined, { 'product:price:amount': '39000', 'product:price:currency': '원' })),
    ).toEqual([39000, true])
    // offers의 값을 읽지 못하면 메타의 가격
    expect(priceOf(read({ price: '0' }, { 'product:price:amount': '39000' }))).toEqual([
      39000,
      true,
    ])
  })

  it('꼬리표만 있는 og:title은 이름이 아니라 문서 제목으로, 자리표시 브랜드는 비운다', () => {
    const reading = readProductPage({
      url: 'https://shop.example.kr/p/1',
      title: '[하시에]CLOUD TRENCH GOOSE DOWN COAT [IVORY]',
      meta: { 'og:title': '[W CONCEPT]', 'product:brand': '기타' },
      jsonLd: [],
      images: [],
      text: '',
    })!
    expect(reading.prefill.draft.title).toBe('CLOUD TRENCH GOOSE DOWN COAT [IVORY]')
    expect(reading.prefill.draft.brand).toBeUndefined()
  })

  it('이름이 곧 품번이면 그것이 이름이고, 자리표시 브랜드면 다음 출처의 브랜드를', () => {
    const draft = readProductPage({
      url: 'https://shop.example.kr/p/1',
      title: '뉴발란스 공식 온라인스토어',
      meta: { 'product:brand': '뉴발란스' },
      jsonLd: [
        JSON.stringify({ '@type': 'Product', name: 'M991HT1', sku: 'M991HT1', brand: '자체 제작' }),
      ],
      images: [],
      text: '',
    })!.prefill.draft
    expect(draft.title).toBe('M991HT1')
    expect(draft.brand).toBe('뉴발란스')
  })

  it('"자체제작"이면 쇼핑몰이 브랜드다 — 입점몰이면 판매자의 것이라 비워 둔다', () => {
    const brandAt = (url: string) =>
      readProductPage({
        url,
        title: '',
        meta: {
          'og:site_name': '데일리쥬',
          'og:title': '부츠컷 데님',
          'product:brand': '자체 제작',
        },
        jsonLd: [],
        images: [],
        text: '',
      })!.prefill.draft.brand
    expect(brandAt('https://dailyjou.example.kr/p/1')).toBe('데일리쥬')
    expect(brandAt('https://smartstore.naver.com/dailyjou/products/1')).toBeUndefined()
  })

  it('품번뿐인 이름보다 다른 이름을, 품번은 낱말로 붙은 것만 뗀다', () => {
    const titleOf = (name: string, sku: string, ogTitle?: string) =>
      readProductPage({
        url: 'https://shop.example.kr/p/1',
        title: '',
        meta: ogTitle ? { 'og:title': ogTitle } : {},
        jsonLd: [JSON.stringify({ '@type': 'Product', name, sku })],
        images: [],
        text: '',
      })!.prefill.draft.title
    expect(titleOf('M991HT1', 'M991HT1', '하운드투스 스니커즈')).toBe('하운드투스 스니커즈')
    expect(titleOf('나이키 에어포스 1', '1')).toBe('나이키 에어포스 1')
    expect(titleOf('후드 재킷_SPJPG4TC24', 'SPJPG4TC24')).toBe('후드 재킷')
  })

  it('쇼핑몰 분류는 "»"로도 나눈다', () => {
    expect(
      readProductPage({
        url: 'https://shop.example.kr/p/1',
        title: '',
        meta: {},
        jsonLd: [
          JSON.stringify({
            '@type': 'Product',
            name: 'X',
            category: '여성 » 티셔츠 » 긴소매 티셔츠',
          }),
        ],
        images: [],
        text: '',
      })?.request.facts.categoryPath,
    ).toEqual(['여성', '티셔츠', '긴소매 티셔츠'])
  })

  it('og:title 앞에 사이트 이름이 오면 뒤의 것이 이름이다', () => {
    expect(
      prefillOf({
        url: 'https://shop.example.kr/p/1',
        title: '',
        meta: { 'og:title': '마이샵 | 울 코트', 'og:site_name': '마이샵' },
        jsonLd: [],
        images: [],
        text: '',
      })?.draft.title,
    ).toBe('울 코트')
  })

  it('아는 쇼핑몰의 상품이 아닌 주소와 https가 아닌 주소는 null', () => {
    expect(readProductPage({ ...pages.musinsa, url: 'https://www.musinsa.com/main' })).toBeNull()
    expect(readProductPage({ ...pages.musinsa, url: 'http://shop.example.kr/p/1' })).toBeNull()
  })

  it('https가 아닌 사진과 원화가 아닌 가격은 버린다', () => {
    const prefill = prefillOf({
      ...pages.ably,
      meta: {
        ...pages.ably.meta,
        'og:image': 'http://imgb.a-bly.com/x.jpg',
        'product:price:currency': 'USD',
      },
    })
    expect(prefill?.imageUrls).toEqual([])
    expect(prefill?.draft.price).toBeUndefined()
  })

  it('색 이름이 팔레트에 있을 때만 대표색으로', () => {
    const withColor = (color: string) =>
      prefillOf({
        ...pages.musinsa,
        jsonLd: [pages.musinsa.jsonLd[0].replace('"color": "민트"', `"color": "${color}"`)],
      })?.draft.colors
    expect(withColor('Off White')).toEqual(['white'])
    expect(withColor('constructor')).toBeUndefined()
  })

  it('변형마다 가격이 다르면 어느 것을 샀는지 모르니 비운다', () => {
    const jsonLd = [
      JSON.stringify({
        '@type': 'ProductGroup',
        name: '셔츠',
        hasVariant: [
          { '@type': 'Product', offers: { price: '19900', priceCurrency: 'KRW' } },
          { '@type': 'Product', offers: { price: '29900', priceCurrency: 'KRW' } },
        ],
      }),
    ]
    expect(prefillOf({ ...pages.uniqlo, jsonLd })?.draft.price).toBeUndefined()
  })
})
