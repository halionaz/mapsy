import { callLlm } from '../_shared/llm/router.ts'
import type { LlmImage, LlmPart, LlmRequest, LlmResult, Route } from '../_shared/llm/types.ts'
import { VOCAB } from './vocab.generated.ts'

/**
 * 상품 페이지 판단 작업 — 무엇을 물을지(프롬프트), 어떤 모양으로 받을지(스키마).
 * 어느 모델에 물을지는 `index.ts`의 경로가 정하고, 둘은 서로를 모른다.
 */

/** 앱이 보내는 것 — core의 `ImportRequest`. 같은 모양인지는 `task.test.ts`가 컴파일로 본다. */
export interface ImportRequest {
  url: string
  siteName: string | null
  facts: {
    name: string | null
    brand: string | null
    price: number | null
    categoryPath: string[]
    colorName: string | null
  }
  images: string[]
  text: string
}

/**
 * core가 요청을 자르는 상한(`IMPORT_REQUEST_LIMITS`의 사본). 앱이 아닌 누구라도 이 함수를 부를 수
 * 있어 서버가 다시 묶는다 — 넘으면 자르지 않고 거절한다. 앱은 이미 잘라 보내므로 넘는 것은
 * 앱이 아니다.
 */
const LIMITS = VOCAB.request

/** 서버의 신뢰 경계. 모양이 다르면 null. */
export function parseImportRequest(value: unknown): ImportRequest | null {
  const raw = asRecord(value)
  const facts = asRecord(raw?.facts)
  if (!raw || !facts) return null
  const shortOrNull = (v: unknown) => (v === null ? null : typeof v === 'string' ? v : undefined)
  const request = {
    url: raw.url,
    siteName: shortOrNull(raw.siteName),
    facts: {
      name: shortOrNull(facts.name),
      brand: shortOrNull(facts.brand),
      price: facts.price === null || Number.isInteger(facts.price) ? facts.price : undefined,
      categoryPath: facts.categoryPath,
      colorName: shortOrNull(facts.colorName),
    },
    images: raw.images,
    text: raw.text,
  }
  const strings = [
    request.siteName,
    request.facts.name,
    request.facts.brand,
    request.facts.colorName,
  ]
  if (
    typeof request.url !== 'string' ||
    !request.url.startsWith('https://') ||
    request.url.length > LIMITS.url ||
    strings.some((s) => s === undefined || (s !== null && s.length > LIMITS.short)) ||
    request.facts.price === undefined ||
    !isStringList(request.facts.categoryPath, LIMITS.categoryPath, LIMITS.short) ||
    !isStringList(request.images, LIMITS.images, LIMITS.imageUrl) ||
    typeof request.text !== 'string' ||
    request.text.length > LIMITS.text
  ) {
    return null
  }
  return request as ImportRequest
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function isStringList(value: unknown, maxItems: number, maxLength: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= maxItems &&
    value.every((item) => typeof item === 'string' && item.length <= maxLength)
  )
}

/**
 * 판단의 스키마 — core `ImportJudgment`의 모양. 세 회사의 구조화 출력이 공통으로 받는
 * 부분집합만 쓴다: null 대신 빈 값(`""`, `"unknown"`, `0`)을 쓰고, core의
 * `parseImportJudgment`가 그것을 null로 접는다.
 *
 * 프롬프트 버전마다 스키마가 따로다 — v1은 계절을 묻지 않는다. 스키마에 있는데 프롬프트가
 * 설명하지 않는 키는 모델이 짐작으로 채운다.
 */
const V1_PROPERTIES = {
  isProductPage: { type: 'boolean' },
  title: { type: 'string' },
  categoryId: { type: 'string', enum: [...VOCAB.categories.map((c) => c.id), 'unknown'] },
  colors: { type: 'array', items: { type: 'string', enum: VOCAB.colors.map((c) => c.id) } },
  imageIndexes: { type: 'array', items: { type: 'integer' } },
  brand: { type: 'string' },
  price: { type: 'integer' },
}

function judgmentSchema(properties: Record<string, unknown>): LlmRequest['schema'] {
  return {
    name: 'import_judgment',
    schema: {
      type: 'object',
      properties,
      required: Object.keys(properties),
      additionalProperties: false,
    },
  }
}

interface Prompt {
  system: string
  schema: LlmRequest['schema']
  render(request: ImportRequest, images: (LlmImage | null)[]): LlmPart[]
}

const CATEGORY_LINES = VOCAB.categories.map((c) => `- ${c.id}: ${c.label}`).join('\n')
const COLOR_LINES = VOCAB.colors.map((c) => `- ${c.id}: ${c.label}`).join('\n')
const SEASON_LINES = VOCAB.seasons.map((c) => `- ${c.id}: ${c.label}`).join('\n')

const V1_BRAND =
  '- brand: the brand name only if the facts lack it and the page states it. "" otherwise.'

const V1_SYSTEM = `You help a user add a fashion item to their digital wardrobe app from a shopping page they shared.
You get facts extracted from the page's structured data, the page's visible text (Korean, truncated), and candidate photos numbered #0, #1, ...
Return JSON only, following the schema.

- isProductPage: true if the page sells one specific product. false for category/listing pages, search results, event or brand pages, login walls, and error pages.
- title: a short Korean name to show in the wardrobe, at most ${VOCAB.maxTitle} characters. Keep the item noun and the distinguishing words (material, fit, detail). Drop the brand, shop tags like [단독] or (당일발송), promo words, option/color/size lists, and product codes. Use "" if unknown.
- categoryId: one id from the list below. "unknown" if the product is not clothing, shoes, a bag, or a fashion accessory, or if you are unsure.
- colors: the product's own color ids, dominant first, at most ${VOCAB.maxColors}. If the facts give a color name, follow it; otherwise judge from the main product photo. Use "multi" for patterns or many colors. [] if unknown.
- imageIndexes: up to ${VOCAB.maxPhotos} photo numbers to save with the item, best first. Put first a photo where this product alone is clearly the subject (product shot on a plain background, or a model shot showing the whole item). Then other angles or model shots of the same product. Never include photos of other products (recommendations, "you may also like"), size charts, text banners, logos, color swatch chips, or close-ups where the item cannot be recognized.
${V1_BRAND}
- price: the current selling price in KRW as an integer, only if the facts lack it and the page states it. 0 otherwise.`

/**
 * v2가 v1에 더하는 것. 브랜드: 쇼핑몰이 직접 만든 상품("자체제작")은 그 쇼핑몰이 브랜드다 —
 * 오픈마켓이면 쇼핑몰이 아니라 판매자다. 계절: 사진과 이름으로 알 수 있을 때만.
 */
const V2_BRAND =
  '- brand: the brand name only if the facts lack it and the page states it. If the page says the shop made the item itself (자체제작, 자체 제작), use the name of the shop that made it: the seller\'s store on a marketplace, otherwise the shop. "" otherwise.'
const V2_SEASONS = `- seasons: the seasons the item is worn in, from the list below, only when the item itself makes it clear (padding or down coats: fall and winter; wool knits: fall, winter, spring; linen or sleeveless tops: summer). [] for items worn all year (most shoes, bags, jeans) or when unsure.`

function renderPage(request: ImportRequest, images: (LlmImage | null)[]): LlmPart[] {
  const facts = request.facts
  const header = [
    `URL: ${request.url}`,
    `Shop: ${request.siteName ?? '(unknown)'}`,
    'Facts:',
    `- name: ${facts.name ?? '(none)'}`,
    `- brand: ${facts.brand ?? '(none)'}`,
    `- price: ${facts.price ?? '(none)'}`,
    `- shop category: ${facts.categoryPath.join(' > ') || '(none)'}`,
    `- color name: ${facts.colorName ?? '(none)'}`,
    '',
    'Page text:',
    request.text || '(none)',
    '',
    images.some(Boolean) ? 'Photos:' : 'Photos: (none could be loaded)',
  ].join('\n')
  // 불러오지 못한 사진은 번호만 비운다 — 번호는 앱의 후보 목록의 것이라 당기면 안 된다.
  const photos = images.flatMap((image, index): LlmPart[] =>
    image ? [{ text: `#${index}` }, { image }] : [],
  )
  return [{ text: header }, ...photos]
}

/**
 * v2는 v1에 계절과 "자체제작이면 쇼핑몰(입점몰이면 판매자)이 브랜드"를 더했다. 2026-12-12 무료 등급
 * 평가는 모델 과부하(503)로 사례 일부만 답을 받았다 — 받은 것에서 계절은 대부분 맞고(긴소매 티를
 * 비운 것 하나), 나머지 항목은 v1과 같은 자리에서 맞고 틀렸다.
 */
export const DEFAULT_PROMPT = 'v2'

/**
 * 프롬프트는 버전으로 쌓는다 — 고칠 때 덮어쓰지 않고 새 버전을 더해, 평가가 둘을 나란히 잰다.
 * 운영이 쓰는 버전은 `DEFAULT_PROMPT`(또는 `IMPORT_PRODUCT_PROMPT`)이고, 평가도 이것으로 시작한다.
 */
export const PROMPTS: Record<string, Prompt> = {
  v1: {
    system: `${V1_SYSTEM}

Categories:
${CATEGORY_LINES}

Colors:
${COLOR_LINES}`,
    schema: judgmentSchema(V1_PROPERTIES),
    render: renderPage,
  },
  v2: {
    system: `${V1_SYSTEM.replace(V1_BRAND, V2_BRAND)}
${V2_SEASONS}

Categories:
${CATEGORY_LINES}

Colors:
${COLOR_LINES}

Seasons:
${SEASON_LINES}`,
    schema: judgmentSchema({
      ...V1_PROPERTIES,
      seasons: { type: 'array', items: { type: 'string', enum: VOCAB.seasons.map((c) => c.id) } },
    }),
    render: renderPage,
  },
}

export function buildLlmRequest(
  request: ImportRequest,
  images: (LlmImage | null)[],
  promptVersion: string,
  imageDetail: LlmRequest['imageDetail'],
  effort: Route['effort'],
): LlmRequest {
  const prompt = PROMPTS[promptVersion]
  if (!prompt) throw new Error(`프롬프트 ${promptVersion}가 없음`)
  return {
    system: prompt.system,
    parts: prompt.render(request, images),
    schema: prompt.schema,
    imageDetail,
    // 판단 JSON은 100토큰 안팎이다(평가 평균 90). 추론하는 경로만 추론할 자리를 더 준다 — 상한이
    // 곧 한 번의 호출이 쓸 수 있는 최대 비용이라, 페이지 글이 긴 답을 시켜도 여기서 멈춘다.
    maxOutputTokens: effort === 'off' || effort === 'minimal' ? 512 : 4000,
  }
}

/**
 * 모델의 답을 앱에 돌려주기 전에 묶는다. 검증은 앱의 core(`parseImportJudgment`)가 다시 하지만,
 * 서버가 범용 생성 통로가 되지 않게 각 키를 스키마의 값으로만 좁히고(아니면 null·빈 목록), 서버가
 * 불러오지 못해 모델이 보지 못한 사진 번호를 뺀다 — 그 번호는 앱이 범위 안이라고 받아 버린다.
 */
const CATEGORY_IDS = new Set<string>([...VOCAB.categories.map((c) => c.id), 'unknown'])
const COLOR_IDS = new Set<string>(VOCAB.colors.map((c) => c.id))
const SEASON_IDS = new Set<string>(VOCAB.seasons.map((c) => c.id))

export function boundJudgment(output: unknown, loaded: readonly boolean[]): unknown {
  if (typeof output !== 'object' || output === null || Array.isArray(output)) return null
  const raw = output as Record<string, unknown>
  const clipped = (value: unknown, max: number) =>
    typeof value === 'string' ? Array.from(value).slice(0, max).join('') : null
  // 중복을 먼저 뺀다 — 자른 뒤에 빼면 상한 안의 것까지 잃는다.
  const unique = (value: unknown) => (Array.isArray(value) ? [...new Set(value)] : [])
  // 스키마의 키만 — 모델이 덧붙인 것은 돌려주지 않는다.
  return {
    isProductPage: typeof raw.isProductPage === 'boolean' ? raw.isProductPage : null,
    title: clipped(raw.title, VOCAB.maxTitle),
    categoryId: CATEGORY_IDS.has(raw.categoryId as string) ? raw.categoryId : null,
    colors: unique(raw.colors)
      .filter((color) => COLOR_IDS.has(color as string))
      .slice(0, VOCAB.maxColors),
    imageIndexes: unique(raw.imageIndexes)
      .filter((index) => Number.isInteger(index) && loaded[index] === true)
      .slice(0, VOCAB.maxPhotos),
    brand: clipped(raw.brand, VOCAB.maxBrand),
    price: Number.isSafeInteger(raw.price) ? raw.price : null,
    // v1은 묻지 않는다 — 없으면 빈 목록, 앱에는 "모름"이다.
    seasons: unique(raw.seasons)
      .filter((season) => SEASON_IDS.has(season as string))
      .slice(0, VOCAB.maxSeasons),
  }
}

/** 판단 한 번 — 운영(`index.ts`)과 평가(`eval/run.ts`)가 같은 길을 탄다. 사진은 부르는 쪽이 받는다. */
export async function judge(
  request: ImportRequest,
  images: (LlmImage | null)[],
  options: {
    route: Route
    promptVersion: string
    imageDetail: LlmRequest['imageDetail']
    env: (name: string) => string | undefined
  },
): Promise<{ judgment: unknown; result: LlmResult }> {
  const { route, promptVersion, imageDetail, env } = options
  const llmRequest = buildLlmRequest(request, images, promptVersion, imageDetail, route.effort)
  const result = await callLlm(route, llmRequest, env)
  return { judgment: boundJudgment(result.output, images.map(Boolean)), result }
}
