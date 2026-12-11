import { LIMITS, MAX_PHOTOS, type ColorId, type SeasonId, type SubcategoryId } from '../config'
import { inferCategory } from './category'
import type { PageImage, RawPageMeta } from './collect'
import { colorFromName } from './color'
import { locateProduct } from './shops'

/** 폼을 미리 채울 값. 키는 전부 `ItemDraft`의 것이다(테스트가 컴파일로 붙든다). */
export interface ProductPrefill {
  title?: string
  categoryId?: SubcategoryId
  brand?: string
  price?: number
  colors?: ColorId[]
  /** 규칙은 채우지 않는다 — 판단만 채운다. */
  seasons?: SeasonId[]
  purchasePlace?: string
}

export interface ImportedProduct {
  /** 정규 주소. 같은 상품인지 이것으로 본다. */
  sourceUrl: string
  /** 확신하지 못한 것은 비운다 — 이름과 카테고리도. */
  draft: ProductPrefill
  /** 올릴 사진, 대표 사진부터. 최대 `MAX_PHOTOS`장. */
  imageUrls: string[]
}

/**
 * LLM에 보내는 것. 페이지에 적힌 사실은 코드가 뽑아 `facts`로 넘긴다 — 가격 같은 것을 모델이
 * 다시 읽게 하면 틀릴 자리만 생긴다. 모델은 판단(카테고리·색·사진·이름)을 한다.
 */
export interface ImportRequest {
  url: string
  siteName: string | null
  facts: {
    name: string | null
    brand: string | null
    price: number | null
    /** 쇼핑몰의 분류, 넓은 것부터. 없으면 페이지의 `keywords`. */
    categoryPath: string[]
    colorName: string | null
  }
  /** 사진 후보. 모델은 이 순서의 번호로 고른다 — 주소를 지어낼 자리가 없다. */
  images: string[]
  text: string
}

export interface ProductReading {
  /** 규칙만으로 채운 것. LLM 판단이 없거나 실패하면 이것을 쓴다. */
  prefill: ImportedProduct
  request: ImportRequest
  /** 주소 모양으로 상품 페이지임을 이미 안다(`shops.ts`의 쇼핑몰). */
  knownShop: boolean
  /**
   * 페이지가 구조화 데이터로 가격을 밝혔다. 그런데도 초깃값에 가격이 없으면 일부러 비운 것이다
   * (변형마다 다름, 원화가 아님) — 판단이 다시 채우면 안 된다.
   */
  priceListed: boolean
}

/**
 * LLM 요청의 상한. 서버(`import-product/task.ts`)가 이것을 넘는 요청을 거절하므로 여기서 자른다.
 * 서버 테스트가 두 쪽의 값이 같은지 본다. 길이는 UTF-16 단위(`String.length`)다.
 *
 * 사진 후보는 페이지가 앞에 둔 것부터 자른다. 평가 세트(35건)에서 5장이 10장보다 덜
 * 틀렸고(카테고리·색·대표 사진 각 1건), 지연 p50이 3.6초→2.3초, 비용이 14% 줄었다.
 */
export const IMPORT_REQUEST_LIMITS = {
  images: 5,
  url: 2000,
  imageUrl: 2000,
  short: 300,
  categoryPath: 10,
  text: 4000,
} as const

/**
 * 페이지 사진 중 세로/가로 비율이 이 범위 밖인 것은 후보에서 뺀다 — 상세 페이지를 길게 자른
 * 조각, 썸네일을 이어 붙인 띠, 가로 배너다. 평가 세트(35건)에서 이 범위가 "넣으면 틀리는 사진"
 * 16장을 빼고 "첫 사진으로 괜찮은 사진"은 하나도 빼지 않았다(위아래 두 컷을 붙인 2.7이 가장 길었다).
 * og:image·JSON-LD 사진은 크기를 몰라 거르지 않는다. 대개 쇼핑몰이 고른 대표 사진이고, 작은
 * 쇼핑몰에서 로고일 때는 판단이 뺀다.
 */
const PAGE_IMAGE_RATIO = { min: 0.4, max: 3 }

function isPhotoShaped(image: PageImage): boolean {
  const ratio = image.height / image.width
  return ratio >= PAGE_IMAGE_RATIO.min && ratio <= PAGE_IMAGE_RATIO.max
}

/**
 * 웹뷰가 모은 페이지를 폼의 초깃값과 LLM 요청으로.
 *
 * schema.org `Product`(JSON-LD)를 먼저 보고 OG·`product:*` 메타로 메운다. 쇼핑몰마다 다른 것은
 * 정규 주소(`shops.ts`)뿐이고, 나머지는 공통 표준만 읽는다.
 *
 * null이면 상품 페이지가 아니다 — https가 아니거나, 아는 쇼핑몰의 상품이 아닌 주소다. 모르는
 * 사이트의 페이지는 받고, 상품인지는 LLM이 판단한다.
 */
export function readProductPage(page: RawPageMeta): ProductReading | null {
  const location = locateProduct(page.url)
  if (!location) return null
  const knownShop = location.shopLabel !== null

  const product = findProduct(page.jsonLd)
  const siteName = location.shopLabel ?? text(page.meta['og:site_name'])
  const sku = text(product?.sku)
  // 꼬리표만 있는 것("[W CONCEPT]" — W컨셉의 og:title)은 이름이 아니라 다음 후보로 넘어간다.
  // 품번뿐인 것("M991HT1")은 다른 이름이 없을 때만. 문서 제목은 사이트 공통 제목일 때가 많아
  // 상품의 이름이 하나도 없을 때만 쓴다.
  const isName = (candidate: string | null): candidate is string =>
    candidate !== null && shortTitle(candidate, sku) !== ''
  const named = [text(product?.name), withoutSiteSuffix(page.meta['og:title'], siteName)].filter(
    isName,
  )
  const pageTitle = withoutSiteSuffix(page.title, siteName)
  const name =
    named.find((candidate) => shortTitle(candidate, sku) !== sku) ??
    named[0] ??
    (isName(pageTitle) ? pageTitle : null)
  const brandCandidates = [
    text(firstOf(product?.brand)),
    text(asRecord(firstOf(product?.brand))?.name),
    text(page.meta['product:brand']),
  ]
  // "자체제작"은 그 쇼핑몰이 만들었다는 뜻이라 쇼핑몰이 브랜드다. 입점몰에서는 판매자의 것이라
  // 비워 두고 판단(판매자 이름을 읽는다)에 맡긴다.
  const brand =
    brandCandidates.map(realBrand).find((candidate) => candidate !== null) ??
    (brandCandidates.some(isSelfMade) && !location.marketplace ? siteName : null)
  const { price, listed: priceListed } = priceOf(product, page.meta)
  const colorName = text(product?.color)
  const shopCategory = text(product?.category)
  const categoryPath = splitCategory(shopCategory ?? page.meta.keywords ?? '')
  // `keywords`로 규칙이 카테고리를 짐작하는 것은 아는 쇼핑몰에서만이다(에이블리는 거기에 분류를
  // 싣는다). 작은 쇼핑몰은 사이트 공통 SEO 단어("원피스, 블라우스, …, 팬츠")를 넣어 틀린다. LLM에는
  // 그대로 넘긴다 — 목록 페이지를 가려내는 단서가 되어, 빼자 평가의 목록 페이지를 4번 중 3번
  // 상품이라고 했다.
  const ruleCategoryPath = shopCategory || knownShop ? categoryPath : []

  const images = [
    ...new Set(
      [
        page.meta['og:image'],
        ...asArray(product?.image).map(imageUrlOf),
        ...page.images.filter(isPhotoShaped).map((image) => image.src),
      ].filter(
        (url): url is string =>
          typeof url === 'string' &&
          url.startsWith('https://') &&
          url.length <= IMPORT_REQUEST_LIMITS.imageUrl,
      ),
    ),
  ].slice(0, IMPORT_REQUEST_LIMITS.images)

  const draft: ProductPrefill = {}
  if (siteName) draft.purchasePlace = clip(siteName, LIMITS.purchasePlace)
  const title = name ? shortTitle(name, sku) : null
  if (title) draft.title = clip(title, LIMITS.title)
  const categoryId = inferCategory([...(title ? [title] : []), ...[...ruleCategoryPath].reverse()])
  if (categoryId) draft.categoryId = categoryId
  if (brand) draft.brand = clip(brand, LIMITS.brand)
  if (price !== null) draft.price = price
  const colorId = colorName ? colorFromName(colorName) : null
  if (colorId) draft.colors = [colorId]

  return {
    prefill: { sourceUrl: location.url, draft, imageUrls: images.slice(0, MAX_PHOTOS) },
    request: {
      // 프롬프트의 한 줄일 뿐이라 잘라도 된다. 정규 주소(`prefill.sourceUrl`)는 그대로.
      url: clipUnits(location.url, IMPORT_REQUEST_LIMITS.url),
      siteName: shortOrNull(siteName),
      facts: {
        name: shortOrNull(name),
        brand: shortOrNull(brand),
        price,
        // 앞에서부터 — keywords는 상품명·종류를 앞에 둔다. 분류 경로는 10단계까지 가지 않는다.
        categoryPath: categoryPath
          .slice(0, IMPORT_REQUEST_LIMITS.categoryPath)
          .map((part) => clipUnits(part, IMPORT_REQUEST_LIMITS.short)),
        colorName: shortOrNull(colorName),
      },
      images,
      text: clipUnits(page.text, IMPORT_REQUEST_LIMITS.text),
    },
    knownShop,
    priceListed,
  }
}

function shortOrNull(value: string | null): string | null {
  return value === null ? null : clipUnits(value, IMPORT_REQUEST_LIMITS.short)
}

/** UTF-16 단위로 자르되 서로게이트 쌍을 반으로 가르지 않는다 — 서버가 `length`로 재서다. */
function clipUnits(value: string, max: number): string {
  if (value.length <= max) return value
  const cut = value.slice(0, max)
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut
}

type JsonRecord = Record<string, unknown>

function asRecord(value: unknown): JsonRecord | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined
}

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return []
  return Array.isArray(value) ? value : [value]
}

function firstOf(value: unknown): unknown {
  return asArray(value)[0]
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** 코드 포인트 단위로 자른다 — UTF-16 단위로 자르면 이모지가 반쪽이 된다. */
export function clip(value: string, max: number): string {
  return Array.from(value).slice(0, max).join('').trim()
}

/** `Product`, `schema:Product`, `https://schema.org/Product` — 접두사는 사이트마다 다르다. */
const PRODUCT_TYPE = /^(?:(?:https?:\/\/)?schema\.org\/|schema:)?Product(?:Group)?$/

/**
 * 첫 번째 `Product`/`ProductGroup`. `@graph` 안의 것과 페이지(`ItemPage` 등)의 `mainEntity`도
 * 본다.
 */
function findProduct(jsonLd: readonly string[]): JsonRecord | undefined {
  for (const source of jsonLd) {
    let parsed: unknown
    try {
      parsed = JSON.parse(source)
    } catch {
      continue
    }
    const nodes = asArray(parsed)
      .flatMap((node) => [node, ...asArray(asRecord(node)?.['@graph'])])
      .flatMap((node) => [node, ...asArray(asRecord(node)?.mainEntity)])
    for (const node of nodes) {
      const record = asRecord(node)
      const types = asArray(record?.['@type'])
      if (record && types.some((type) => typeof type === 'string' && PRODUCT_TYPE.test(type))) {
        return record
      }
    }
  }
  return undefined
}

/** "… - 에이블리", "… | UNIQLO KR", "마이샵 | …" 같은 사이트 이름을 뗀다. */
function withoutSiteSuffix(ogTitle: string | undefined, siteName: string | null): string | null {
  const head = ogTitle
    ?.split(' | ')
    .map((part) => part.trim())
    .find((part) => part && part !== siteName)
  if (!head) return null
  const suffix = siteName ? ` - ${siteName}` : null
  return text(suffix && head.endsWith(suffix) ? head.slice(0, -suffix.length) : head)
}

/**
 * 옷의 이름은 닉네임이다(PRD §4). 앞머리의 `[연말✨/허리보정핏*]` 같은 꼬리표와 끝의 품번
 * (`후드 재킷_SPJPG4TC24`)을 뗀다. 다 떼고 남는 게 없으면 빈 문자열 — 이름이 아니었다.
 */
function shortTitle(name: string, sku: string | null): string {
  const title = name.replace(/^(?:\s*\[[^\]]*\])+/, '').trim()
  // 이름이 곧 품번("M991HT1")이면 그것이 이름이다. 네 글자보다 짧은 것은 품번으로 떼지 않는다 —
  // "에어포스 1"의 품번이 "1"이어도 이름의 일부다.
  if (!sku || sku.length < 4 || !title.endsWith(sku) || title === sku) return title
  return title.slice(0, -sku.length).replace(/[\s_-]+$/, '')
}

/** 쇼핑몰이 브랜드 칸을 채우려고 넣는 값. 사실로 치면 판단이 진짜 브랜드를 채우지 못한다. */
/** 공백을 빼고 대문자로 비교한다. "노브랜드"는 실제 브랜드라 넣지 않는다. */
const PLACEHOLDER_BRANDS = new Set([
  '기타',
  '기타브랜드',
  '없음',
  '브랜드없음',
  '자체제작',
  '자체제작상품',
  '자체브랜드',
  '자체상품',
  'NOBRAND',
  'OEM',
  'ETC',
  'ETC.',
  'NONE',
  'UNKNOWN',
  'N/A',
  '-',
  '—',
])

/** 쇼핑몰이 직접 만들었다는 자리표시. `PLACEHOLDER_BRANDS`의 일부다. */
const SELF_MADE_BRANDS = new Set(['자체제작', '자체제작상품', '자체브랜드', '자체상품'])

function isSelfMade(brand: string | null): boolean {
  return brand !== null && SELF_MADE_BRANDS.has(brand.replace(/\s+/g, ''))
}

/** 자리표시 브랜드면 null. 페이지의 것에도, 모델이 페이지에서 읽어 온 것에도 쓴다. */
export function realBrand(brand: string | null): string | null {
  return brand && !PLACEHOLDER_BRANDS.has(brand.replace(/\s+/g, '').toUpperCase()) ? brand : null
}

/** "상의 > 니트/스웨터", "MEN / 티셔츠 / …", "맨, 아우터, 씬라이트" — "니트/스웨터"의 `/`는 나누지 않는다. */
function splitCategory(value: string): string[] {
  return value
    .split(/\s*[>»]\s*|\s+\/\s+|\s*,\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
}

/**
 * 원 단위 가격. 변형마다 가격이 다르면(사이즈별 가격 등) 어느 것을 샀는지 모르니 비운다.
 * 유니클로처럼 가격이 변형에만 있는 경우가 있어 변형의 것도 본다. offers에 가격이 없으면
 * (`priceSpecification`·`AggregateOffer`만 있는 곳) 메타를 본다.
 *
 * `listed`는 페이지가 가격을 밝혔는지다 — 밝혔는데 `price`가 null이면 일부러 비운 것이다.
 */
function priceOf(
  product: JsonRecord | undefined,
  meta: Record<string, string>,
): { price: number | null; listed: boolean } {
  const offers = [
    ...asArray(product?.offers),
    ...asArray(product?.hasVariant).flatMap((variant) => asArray(asRecord(variant)?.offers)),
  ]
    .map(asRecord)
    // 통화를 offer에 적지 않고 메타에만 적는 곳이 있다.
    .map((offer) => ({
      amount: offer?.price,
      currency: text(offer?.priceCurrency) ?? meta['product:price:currency'],
    }))
  // 읽을 수 있는 것만 밝힌 것으로 친다("₩39,000", "0"은 아니다). 외화는 읽지 않아도 밝힌 것이다.
  const readable = (candidates: { amount: unknown; currency: unknown }[]) =>
    candidates.filter(
      ({ amount, currency }) => isForeign(currency) || wonOf(amount, currency) !== null,
    )
  const fromOffers = readable(offers)
  const stated =
    fromOffers.length > 0
      ? fromOffers
      : readable([
          { amount: meta['product:price:amount'], currency: meta['product:price:currency'] },
        ])
  if (stated.length === 0) return { price: null, listed: false }

  // 외화는 원으로 바꾸지 않고 비운다. 품절 변형 하나가 빈 값이어도 나머지의 가격이 하나면 그것이다.
  if (stated.some(({ currency }) => isForeign(currency))) return { price: null, listed: true }
  const prices = new Set(stated.map(({ amount, currency }) => wonOf(amount, currency)))
  return { price: prices.size === 1 ? [...prices][0] : null, listed: true }
}

/**
 * 통화를 밝히지 않았으면(없음·null·"") 원이다. "원"·"WON"·"₩"·"￦"도 원이다. 그 밖의 것("USD",
 * "$", "€")은 모두 외화다 — 원이 아니라고 밝힌 페이지에 판단이 원 가격을 채우지 않게.
 */
function currencyOf(currency: unknown): 'KRW' | 'foreign' {
  if (currency === undefined || currency === null) return 'KRW'
  if (typeof currency !== 'string') return 'foreign'
  return ['', 'KRW', 'WON', '원', '₩', '￦'].includes(currency.trim().toUpperCase())
    ? 'KRW'
    : 'foreign'
}

function isForeign(currency: unknown): boolean {
  return currencyOf(currency) === 'foreign'
}

/**
 * 원 단위 정수로 — 원화가 아니거나 DB 상한을 넘으면 null. "39000.00"처럼 소수점이 붙은 것은
 * 통화가 KRW라고 밝힌 때만 받는다. 통화 없는 "39.00"은 외국 사이트의 39달러일 수 있고,
 * "39.000"은 점으로 천 단위를 끊은 것일 수 있다.
 */
export function wonOf(amount: unknown, currency?: unknown): number | null {
  if (currencyOf(currency) !== 'KRW') return null
  let value: number | null = null
  if (typeof amount === 'number') value = amount
  // 쉼표는 세 자리 묶음만 — "39,00"은 소수점을 쉼표로 쓴 외국 표기일 수 있다.
  const parts =
    typeof amount === 'string' ? amount.trim().match(/^(\d{1,3}(?:,\d{3})+|\d+)(\.0{1,2})?$/) : null
  const saysKrw =
    typeof currency === 'string' && currency.trim() !== '' && currencyOf(currency) === 'KRW'
  if (parts && (!parts[2] || saysKrw)) value = Number(parts[1].replace(/,/g, ''))
  if (value === null || !Number.isInteger(value) || value <= 0 || value > LIMITS.price) return null
  return value
}

function imageUrlOf(image: unknown): unknown {
  return typeof image === 'string' ? image : (asRecord(image)?.url ?? asRecord(image)?.contentUrl)
}
