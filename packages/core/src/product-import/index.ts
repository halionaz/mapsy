/**
 * 외부 쇼핑몰의 상품 링크로 옷 등록 폼을 미리 채운다.
 *
 * 페이지는 서버가 아니라 사용자 기기의 웹뷰에서 연다. 무신사·에이블리는 서버의 요청을 막고
 * (실측 403) robots.txt도 목록에 없는 봇을 막는다 — 기기의 웹뷰는 사용자가 그 페이지를 보는
 * 것과 같다.
 *
 * 흐름: 웹뷰가 `COLLECT_PAGE_META`로 모은 것 → `parseRawPageMeta` → `readProductPage`(규칙으로
 * 채운 초깃값 + LLM 요청) → 서버의 판단 → `parseImportJudgment` → `applyJudgment`. 판단이 없거나
 * 실패하면 규칙의 초깃값을 그대로 쓴다.
 */

export { findProductUrl } from './findProductUrl'
export { importProduct, type ImportOutcome } from './importProduct'
export { COLLECT_PAGE_META, parseRawPageMeta, type PageImage, type RawPageMeta } from './collect'
export { applyJudgment, parseImportJudgment, type ImportJudgment } from './judgment'
export {
  IMPORT_REQUEST_LIMITS,
  readProductPage,
  type ImportedProduct,
  type ImportRequest,
  type ProductPrefill,
  type ProductReading,
} from './readProductPage'
export { locateProduct, type ProductLocation } from './shops'
