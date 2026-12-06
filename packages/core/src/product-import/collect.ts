/**
 * 상품 페이지가 스스로 밝힌 것 — 웹뷰가 페이지 안에서 모아 `postMessage`로 넘긴다.
 *
 * 수집은 모으기만 하고 해석은 `readProductPage`가 한다. 주입 스크립트는 DOM 없이는 테스트할 수
 * 없어서, 테스트할 수 없는 부분을 이만큼으로 줄였다. 쇼핑몰 대응은 해석 쪽에서만 바뀐다.
 */
export interface RawPageMeta {
  /** 리다이렉트가 끝난 뒤의 주소. */
  url: string
  title: string
  /** `meta[property]`·`meta[name]`의 `content`. 같은 키는 처음 것. */
  meta: Record<string, string>
  /** `application/ld+json` 스크립트의 원문. */
  jsonLd: string[]
  /**
   * 원본 크기(`naturalWidth/Height`)가 가로·세로 300px 이상인 이미지, 문서 순서. 숨은 캐러셀이나
   * 추천 상품의 것도 들어온다 — 무엇이 이 상품의 사진인지는 LLM이 고른다. 작은 쇼핑몰은
   * `og:image`가 로고일 때가 있어, 상품 사진은 여기서도 찾는다.
   */
  images: PageImage[]
  /** `main`(없으면 `body`)의 보이는 글, 앞에서부터 `PAGE_TEXT_LIMIT`자. */
  text: string
}

export interface PageImage {
  src: string
  width: number
  height: number
}

const PAGE_IMAGE_LIMIT = 30
const PAGE_TEXT_LIMIT = 4000

/** 웹뷰에서 평가하면 `RawPageMeta`의 JSON 문자열이 되는 식. */
export const COLLECT_PAGE_META = `(function () {
  var meta = {};
  document.querySelectorAll('meta[property], meta[name]').forEach(function (el) {
    var key = el.getAttribute('property') || el.getAttribute('name');
    if (key && !(key in meta)) meta[key] = el.getAttribute('content') || '';
  });
  var jsonLd = [];
  document.querySelectorAll('script[type="application/ld+json"]').forEach(function (el) {
    jsonLd.push(el.textContent || '');
  });
  var images = [];
  var seen = {};
  document.querySelectorAll('img').forEach(function (img) {
    var src = img.currentSrc || img.src;
    if (!src || src.indexOf('https://') !== 0 || seen[src]) return;
    if (img.naturalWidth < 300 || img.naturalHeight < 300) return;
    seen[src] = true;
    if (images.length < ${PAGE_IMAGE_LIMIT}) {
      images.push({ src: src, width: img.naturalWidth, height: img.naturalHeight });
    }
  });
  var root = document.querySelector('main') || document.body;
  var text = ((root && root.innerText) || '').replace(/\\n\\s*\\n+/g, '\\n').slice(0, ${PAGE_TEXT_LIMIT});
  return JSON.stringify({
    url: location.href, title: document.title, meta: meta, jsonLd: jsonLd, images: images, text: text
  });
})()`

/**
 * 웹뷰가 넘긴 문자열을 믿을 수 있는 모양으로. 신뢰 경계다 — 페이지의 어떤 스크립트든
 * 같은 통로로 아무 문자열이나 보낼 수 있다.
 */
export function parseRawPageMeta(message: string): RawPageMeta | null {
  let value: unknown
  try {
    value = JSON.parse(message)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const { url, title, meta, jsonLd, images, text } = value as Record<string, unknown>
  if (typeof url !== 'string' || typeof title !== 'string' || typeof text !== 'string') return null
  if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) return null
  if (!Array.isArray(jsonLd) || !jsonLd.every((item) => typeof item === 'string')) return null

  if (!Array.isArray(images) || !images.every(isPageImage)) return null

  const metaEntries = Object.entries(meta)
  if (!metaEntries.every(([, content]) => typeof content === 'string')) return null
  return {
    url,
    title,
    meta: Object.fromEntries(metaEntries) as Record<string, string>,
    jsonLd,
    images: images.map(({ src, width, height }) => ({ src, width, height })),
    text,
  }
}

function isPageImage(value: unknown): value is PageImage {
  if (typeof value !== 'object' || value === null) return false
  const { src, width, height } = value as Record<string, unknown>
  return typeof src === 'string' && typeof width === 'number' && typeof height === 'number'
}
