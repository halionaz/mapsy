import { findProductUrl } from '@mapsy/core/product-import'
import { linkPath } from '@/auth/parseAuthCallback'

/**
 * 다른 앱의 공유 시트로 들어온 링크. `expo-sharing`은 받은 것을 저장해 두고 앱을
 * `mapsy://expo-sharing`으로 연다(iOS 공유 확장, Android `ACTION_SEND` 둘 다).
 */
export const SHARE_PATH = 'expo-sharing'

export function isShareUrl(url: string): boolean {
  return linkPath(url) === SHARE_PATH
}

interface Shared {
  value: string
  shareType: string
}

/** 받은 것 가운데 첫 상품 링크. 쇼핑 앱은 링크를 `url`로도, 글에 섞은 `text`로도 보낸다. */
export function sharedProductUrl(payloads: readonly Shared[]): string | null {
  for (const payload of payloads) {
    if (payload.shareType !== 'url' && payload.shareType !== 'text') continue
    const url = findProductUrl(payload.value)
    if (url) return url
  }
  return null
}

/**
 * 링크 화면에 넘길 링크. 라우트 파라미터로는 링크가 아니라 여기서 받은 표만 싣는다 — 링크를
 * 파라미터로 받으면 딥링크 하나로 아무 웹페이지나 앱 화면 안에 띄울 수 있다(`mapsy:items/…`처럼
 * 라우터와 다르게 읽히는 꼴이 많아 경로로 거르는 것은 새기 쉽다). 링크 칸과 공유 시트만 표를 만든다.
 * 표는 맞혀도 사용자가 이미 연 링크가 다시 열릴 뿐이다.
 */
const heldLinks = new Map<string, string>()

export function holdImportLink(url: string): string {
  // 같은 링크는 같은 표 — 링크 화면은 표마다 따로 쌓인다(`_layout`의 `dangerouslySingular`).
  for (const [ticket, held] of heldLinks) if (held === url) return ticket
  const ticket = String(heldLinks.size + 1)
  heldLinks.set(ticket, url)
  return ticket
}

export function heldImportLink(ticket: unknown): string | null {
  return typeof ticket === 'string' ? (heldLinks.get(ticket) ?? null) : null
}

/** 링크 화면의 경로. 링크가 없으면 링크 화면이 "찾지 못했어요"를 보여준다. */
export function importPath(url: string | null): string {
  return url ? `/items/import?link=${holdImportLink(url)}` : '/items/import'
}

/**
 * 링크 화면 제목에 보일 호스트. 사용자 정보는 건너뛴다 — `https://www.musinsa.com@evil.kr/`의
 * 호스트는 evil.kr이다.
 */
export function pageHost(url: string): string | null {
  return url.match(/^https?:\/\/(?:[^/?#@]*@)?([^/?#:]+)/i)?.[1]?.toLowerCase() ?? null
}
