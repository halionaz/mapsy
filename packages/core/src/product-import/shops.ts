/**
 * 상품 주소의 모양을 아는 쇼핑몰. 모든 사이트를 받지만, 여기 있는 곳은 같은 상품이 여러 주소로
 * 들어와도 하나의 정규 주소가 되고(중복 확인), 상품이 아닌 페이지를 LLM 없이 거른다.
 *
 * 호스트는 리다이렉트가 끝난 뒤의 것이다 — 공유 링크가 단축 주소여도 웹뷰가 따라간 끝에서 본다.
 */

type ShopId = 'musinsa' | 'ably' | 'spao' | 'uniqlo'

interface ShopDef {
  readonly label: string
  readonly hosts: readonly string[]
  /** 경로와 쿼리에서 상품을 찾아 정규 주소로. 상품 페이지가 아니면 null. */
  readonly canonical: (pathAndQuery: string) => string | null
}

const SHOPS: Record<ShopId, ShopDef> = {
  musinsa: {
    label: '무신사',
    hosts: ['www.musinsa.com', 'musinsa.com'],
    canonical(path) {
      // `/app/goods/{id}`는 예전 주소다. 지금은 `/products/{id}`로 리다이렉트된다.
      const id = path.match(/^\/(?:products|app\/goods)\/(\d+)/)?.[1]
      return id ? `https://www.musinsa.com/products/${id}` : null
    },
  },
  ably: {
    label: '에이블리',
    hosts: ['m.a-bly.com', 'mobile.a-bly.com', 'a-bly.com'],
    canonical(path) {
      const id = path.match(/^\/goods\/(\d+)/)?.[1]
      return id ? `https://m.a-bly.com/goods/${id}` : null
    },
  },
  spao: {
    label: '스파오',
    hosts: ['www.spao.com', 'spao.com'],
    canonical(path) {
      if (!path.startsWith('/i/item?')) return null
      const id = path.match(/[?&]itemNo=(\d+)/)?.[1]
      // `lowerVendNo` 없이 열면 상품이 아니라 목록 페이지가 나온다(실측).
      const vendor = path.match(/[?&]lowerVendNo=(\w+)/)?.[1]
      if (!id || !vendor) return null
      return `https://www.spao.com/i/item?itemNo=${id}&lowerVendNo=${vendor}`
    },
  },
  uniqlo: {
    label: '유니클로',
    hosts: ['www.uniqlo.com'],
    canonical(path) {
      const id = path.match(/^\/kr\/ko\/products\/([A-Z]\d{6}-\d{3})/)?.[1]
      return id ? `https://www.uniqlo.com/kr/ko/products/${id}` : null
    },
  },
}

export interface ProductLocation {
  /** 정규 주소. 같은 상품이면 어디서 들어왔든 같다. */
  url: string
  /** 아는 쇼핑몰이면 "무신사" 같은 이름 — 구매처로 채운다. 모르는 곳이면 null. */
  shopLabel: string | null
  /**
   * 여러 판매자가 입점한 곳(`MARKETPLACE_DOMAINS`)인가. 거기서 "자체제작"은 판매자의 것이라 쇼핑몰
   * 이름을 브랜드로 쓰면 틀린다.
   */
  marketplace: boolean
}

/**
 * 입점 판매자가 상품을 올리는 곳. 도메인 자체이거나 그 하위 도메인이면 맞다. 목록에 없는 곳은 그
 * 쇼핑몰이 직접 파는 곳으로 본다 — 틀려도 브랜드 칸에 쇼핑몰 이름이 들어갈 뿐이고, 폼에서 고친다.
 */
const MARKETPLACE_DOMAINS = [
  'musinsa.com',
  'a-bly.com',
  '29cm.co.kr',
  'zigzag.kr',
  'wconcept.co.kr',
  'naver.com',
  'coupang.com',
  'kream.co.kr',
  'ssg.com',
  'lotteon.com',
  '11st.co.kr',
  'gmarket.co.kr',
  'auction.co.kr',
]

function isMarketplace(host: string): boolean {
  return MARKETPLACE_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))
}

/** 광고·공유 추적용 쿼리. 같은 상품이 공유 경로마다 다른 주소가 되지 않게 뗀다. */
const TRACKING_PARAM = /^(?:utm_\w+|fbclid|gclid|dclid|msclkid|igshid|igsh|_ga|_gl|NaPm)$/i

/**
 * 상품이 있을 수 있는 주소인가, 그리고 그 정규 주소.
 *
 * 아는 쇼핑몰은 상품 주소의 모양까지 보고, 상품 페이지가 아니면 null이다. 모르는 곳은 https면
 * 받고 추적용 쿼리만 뗀다 — 상품 번호가 쿼리에 있는 곳(스파오의 `itemNo`)이 있어 쿼리를 통째로
 * 버리지 않는다. 모르는 곳의 페이지가 상품인지는 LLM이 판단한다.
 *
 * `URL`을 쓰지 않는다. core는 DOM 없이 도는데 `URL`은 ES 표준 라이브러리가 아니고, 필요한 것은
 * https의 호스트와 그 뒤뿐이다.
 */
export function locateProduct(url: string): ProductLocation | null {
  const parts = url.match(/^https:\/\/([^/?#:]+)(:\d+)?([^#]*)(#!?\/[^#]*)?/i)
  if (!parts) return null
  const host = parts[1].toLowerCase()
  const port = parts[2] && parts[2] !== ':443' ? parts[2] : ''
  const pathAndQuery = parts[3] || '/'
  // `#/product/123`처럼 해시로 길을 찾는 쇼핑몰은 해시가 곧 상품이다. 다른 해시는 화면 안의 자리다.
  const hashRoute = parts[4] ?? ''

  for (const def of Object.values(SHOPS)) {
    if (!def.hosts.includes(host)) continue
    const canonical = def.canonical(pathAndQuery)
    return canonical
      ? { url: canonical, shopLabel: def.label, marketplace: isMarketplace(host) }
      : null
  }
  return {
    url: `https://${host}${port}${withoutTracking(pathAndQuery)}${hashRoute}`,
    shopLabel: null,
    marketplace: isMarketplace(host),
  }
}

function withoutTracking(pathAndQuery: string): string {
  const queryStart = pathAndQuery.indexOf('?')
  if (queryStart === -1) return pathAndQuery
  const kept = pathAndQuery
    .slice(queryStart + 1)
    .split('&')
    .filter((pair) => pair && !TRACKING_PARAM.test(pair.split('=')[0]))
  const path = pathAndQuery.slice(0, queryStart)
  return kept.length > 0 ? `${path}?${kept.join('&')}` : path
}
