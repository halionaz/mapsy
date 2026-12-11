import {
  COLOR_IDS,
  isSubcategoryId,
  LIMITS,
  MAX_COLORS_PER_ITEM,
  MAX_PHOTOS,
  MAX_SEASONS_PER_ITEM,
  SEASON_IDS,
  type ColorId,
  type SeasonId,
  type SubcategoryId,
} from '../config'
import {
  clip,
  realBrand,
  wonOf,
  type ImportedProduct,
  type ProductReading,
} from './readProductPage'

/**
 * LLM이 페이지를 보고 내린 판단. 서버(`supabase/functions/import-product`)가 이 모양의 JSON
 * 스키마로 모델 출력을 묶는다.
 */
export interface ImportJudgment {
  /** 상품 하나의 페이지인가 — 목록·기획전·로그인 페이지가 아닌가. */
  isProductPage: boolean
  /** 옷장에 붙일 짧은 이름. */
  title: string | null
  /** 옷·신발·가방·액세서리가 아니거나 확신이 없으면 null. */
  categoryId: SubcategoryId | null
  /** 사진에서 본 색, 대표색부터. */
  colors: ColorId[]
  /** `ImportRequest.images`의 번호. 상품만 나온 사진부터, 다른 상품·사이즈표·배너는 빼고. */
  imageIndexes: number[]
  /** 사실(`facts`)에 없을 때만 쓴다. 페이지 글에서 읽은 것. */
  brand: string | null
  price: number | null
  /** 사진과 이름으로 알 수 있을 때만. 사계절 옷이거나 모르면 빈 목록(프롬프트 v1은 묻지 않는다). */
  seasons: SeasonId[]
}

const COLOR_ID_SET = new Set<string>(COLOR_IDS)
const SEASON_ID_SET = new Set<string>(SEASON_IDS)

/**
 * 서버가 돌려준 판단을 믿을 수 있는 모양으로. 스키마가 모양을 묶지만, 번호의 범위와 중복은
 * 스키마로 표현할 수 없어 여기서 본다.
 */
export function parseImportJudgment(value: unknown, imageCount: number): ImportJudgment | null {
  if (typeof value !== 'object' || value === null) return null
  const raw = value as Record<string, unknown>
  if (typeof raw.isProductPage !== 'boolean') return null

  const colors = Array.isArray(raw.colors)
    ? [...new Set(raw.colors.filter((color): color is ColorId => COLOR_ID_SET.has(color)))]
    : []
  const seasons = Array.isArray(raw.seasons)
    ? [...new Set(raw.seasons.filter((season): season is SeasonId => SEASON_ID_SET.has(season)))]
    : []
  const imageIndexes = Array.isArray(raw.imageIndexes)
    ? [
        ...new Set(
          raw.imageIndexes.filter(
            (index): index is number => Number.isInteger(index) && index >= 0 && index < imageCount,
          ),
        ),
      ]
    : []

  return {
    isProductPage: raw.isProductPage,
    title: typeof raw.title === 'string' && raw.title.trim() ? clip(raw.title, LIMITS.title) : null,
    categoryId:
      typeof raw.categoryId === 'string' && isSubcategoryId(raw.categoryId) ? raw.categoryId : null,
    colors: colors.slice(0, MAX_COLORS_PER_ITEM),
    imageIndexes: imageIndexes.slice(0, MAX_PHOTOS),
    brand:
      typeof raw.brand === 'string' && raw.brand.trim()
        ? realBrand(clip(raw.brand, LIMITS.brand))
        : null,
    price: wonOf(raw.price),
    seasons: seasons.slice(0, MAX_SEASONS_PER_ITEM),
  }
}

/**
 * 규칙으로 채운 초깃값에 판단을 얹는다. 상품 페이지가 아니라고 했으면 null — 단, 아는 쇼핑몰은
 * 주소 모양으로 이미 상품임을 알아 규칙의 초깃값을 쓴다(판매가 끝난 상품도 옷장에는 넣는다).
 * 상품이 아니라고 본 페이지(로그인 화면, 추천 상품만 남은 페이지)에 대한 판단은 얹지 않는다.
 *
 * 판단은 판단할 것만 이긴다 — 이름·카테고리·색·계절·사진. 브랜드와 가격은 페이지에 적힌 사실이
 * 있으면 그것이고, 판단은 사실이 없을 때(구조화 데이터가 없는 작은 쇼핑몰)만 쓴다. 페이지가
 * 가격을 밝혔는데 규칙이 비웠다면 일부러 비운 것이라 판단으로도 채우지 않는다. 판단이 비운
 * 자리는 규칙의 것이 남는다.
 */
export function applyJudgment(
  reading: ProductReading,
  judgment: ImportJudgment,
): ImportedProduct | null {
  const { prefill, request } = reading
  if (!judgment.isProductPage) return reading.knownShop ? prefill : null
  const draft = { ...prefill.draft }

  if (judgment.title) draft.title = judgment.title
  if (judgment.categoryId) draft.categoryId = judgment.categoryId
  if (judgment.colors.length > 0) draft.colors = judgment.colors
  if (judgment.seasons.length > 0) draft.seasons = judgment.seasons
  if (draft.brand === undefined && judgment.brand) draft.brand = judgment.brand
  if (!reading.priceListed && judgment.price !== null) draft.price = judgment.price

  // 번호의 범위는 `parseImportJudgment`가 보지만, 그때 넘긴 개수가 이 요청의 것이라는 보장은 없다.
  const chosen = judgment.imageIndexes
    .map((index) => request.images[index])
    .filter((url) => url !== undefined)
  return {
    sourceUrl: prefill.sourceUrl,
    draft,
    imageUrls: chosen.length > 0 ? chosen : prefill.imageUrls,
  }
}
