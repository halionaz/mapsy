/**
 * 상품 페이지 판단 평가. 같은 페이지 묶음(`cases/`)을 경로·프롬프트마다 돌려 정확도·지연·비용을
 * 나란히 잰다. 운영과 같은 길을 탄다 — core의 `readProductPage`, 앱→서버 JSON 왕복과 서버의
 * `parseImportRequest`·`judge`, 앱의 `parseImportJudgment`·`applyJudgment`.
 *
 *   pnpm eval:import -- --route rules --route google/gemini-3.1-flash-lite/minimal --rpm 12
 *   pnpm eval:import -- --route google/gemini-3.1-flash-lite/minimal --images 3 --repeat 3
 *
 * `--images`는 core가 자른 후보(최대 5장)를 더 줄일 때만 듣는다. 모델이 답하지 못한 사례(규칙으로
 * 떨어짐)는 기대한 항목을 모두 틀린 것으로 센다 — 실패가 정확도 뒤에 숨지 않게.
 *
 * `rules`는 LLM 없이 규칙만 — 기준선이다. 결과는 `eval/results/`(커밋하지 않는다).
 * 사진은 `eval/.cache/`에 받아 두고 다시 쓴다 — 쇼핑몰 CDN을 반복해 두드리지 않고, 실행끼리
 * 같은 바이트를 보게.
 */
import { parseArgs } from 'jsr:@std/cli@1.0.23/parse-args'
import { decodeBase64 } from 'jsr:@std/encoding@1.0.10/base64'
import { encodeHex } from 'jsr:@std/encoding@1.0.10/hex'

// 진입점(index.ts)이 아니라 파일을 집는다 — 진입점은 앱이 함수를 부르는 코드(supabase-js)까지 싣는다.
import type { RawPageMeta } from '../../../../packages/core/src/product-import/collect.ts'
import {
  applyJudgment,
  parseImportJudgment,
} from '../../../../packages/core/src/product-import/judgment.ts'
import {
  type ImportedProduct,
  readProductPage,
} from '../../../../packages/core/src/product-import/readProductPage.ts'
import { fetchImages, sniffImage } from '../../_shared/llm/images.ts'
import { parseRoute } from '../../_shared/llm/router.ts'
import type { LlmImage, LlmUsage } from '../../_shared/llm/types.ts'
import { DEFAULT_PROMPT, judge, parseImportRequest } from '../task.ts'
import { VOCAB } from '../vocab.generated.ts'

interface Expectation {
  isProductPage: boolean
  /** 맞다고 볼 카테고리들. 비우면 "모름"(null)이 정답. */
  categoryId?: string[]
  /** 맞다고 볼 대표색(첫 색)들. */
  colors?: string[]
  /** 맞다고 볼 첫 사진들. */
  cover?: string[]
  /** 하나라도 고르면 틀린 사진들 — 다른 상품, 사이즈표, 배너. */
  exclude?: string[]
  brand?: string
  price?: number
  /**
   * 입을 수 있는 계절. 고른 계절이 모두 여기 있어야 맞다. 넷 다면 사계절 옷이라 비워도 맞고,
   * 아니면 비우는 것도 틀리다 — 패딩에 계절이 없으면 채울 수 있었던 것을 놓친 것이다.
   */
  seasons?: string[]
  /** 사람이 읽을 참고용. 채점하지 않는다. */
  title?: string
}

interface Case {
  id: string
  note?: string
  page: RawPageMeta
  expect: Expectation
}

interface Score {
  page: boolean
  category?: boolean
  color?: boolean
  cover?: boolean
  excluded?: number
  brand?: boolean
  price?: boolean
  seasons?: boolean
}

interface Run {
  caseId: string
  route: string
  /** LLM이 답하지 않았거나 스키마가 아니어서 규칙의 값으로 떨어졌다. */
  fellBack: boolean
  error?: string
  usage?: LlmUsage
  costUsd?: number | null
  latencyMs?: number
  imagesSent: number
  product: ImportedProduct | null
  score: Score
}

// `pnpm eval:import -- …`의 `--`가 그대로 넘어온다. 두면 그 뒤를 전부 위치 인자로 읽는다.
const args = parseArgs(Deno.args[0] === '--' ? Deno.args.slice(1) : Deno.args, {
  string: [
    'route',
    'prompt',
    'images',
    'detail',
    'repeat',
    'concurrency',
    'rpm',
    'only',
    'users',
    'calls',
  ],
  collect: ['route'],
  default: {
    prompt: DEFAULT_PROMPT,
    images: String(VOCAB.request.images),
    detail: 'low',
    repeat: '1',
    concurrency: '4',
    // 규모 추정: 몇백만 명이 몇십 번씩.
    users: '3000000',
    calls: '30',
  },
})

const routes = (args.route as string[]).length > 0 ? (args.route as string[]) : ['rules']
// 잘못 적은 경로는 사진을 받고 돈을 쓰기 전에 멈춘다.
for (const route of routes) if (route !== 'rules') parseRoute(route)
const imageLimit = Number(args.images)
const detail = args.detail === 'high' ? 'high' : 'low'
const here = new URL('.', import.meta.url)

// `pace`가 쓰는 다음 호출 시각. 아래 루프가 돌기 전에 있어야 한다.
let nextSlot = 0

const cases = await loadCases(args.only)
const stamp = new Date().toISOString().replace(/[:.]/g, '-')
const summaries = []

for (const routeText of routes) {
  const runs: Run[] = []
  for (let round = 0; round < Number(args.repeat); round++) {
    runs.push(
      ...(await pool(cases, Number(args.concurrency), async (c) => {
        await pace(routeText)
        return runCase(c, routeText)
      })),
    )
  }
  const summary = summarize(routeText, runs)
  summaries.push(summary)
  printRuns(runs)
  await Deno.mkdir(new URL('results/', here), { recursive: true })
  const name = `${stamp}-${routeText.replaceAll('/', '_')}-${args.prompt}-img${imageLimit}.json`
  await Deno.writeTextFile(
    new URL(`results/${name}`, here),
    JSON.stringify({ args, summary, runs }, null, 2),
  )
}
printSummaries(summaries)

async function runCase(c: Case, routeText: string): Promise<Run> {
  const reading = readProductPage(c.page)
  const base = { caseId: c.id, route: routeText, imagesSent: 0 }
  if (!reading) {
    return { ...base, fellBack: false, product: null, score: score(c.expect, null) }
  }
  if (routeText === 'rules') {
    return {
      ...base,
      fellBack: false,
      product: reading.prefill,
      score: score(c.expect, reading.prefill),
    }
  }

  const route = parseRoute(routeText)
  const sent = { ...reading.request, images: reading.request.images.slice(0, imageLimit) }
  // 앱이 보내는 것은 JSON이고, 서버는 그것을 다시 검사한다.
  const request = parseImportRequest(JSON.parse(JSON.stringify(sent)))
  const failed = (error: string): Run => ({
    ...base,
    fellBack: true,
    error: error.slice(0, 600),
    product: reading.prefill,
    score: score(c.expect, null, true),
  })
  if (!request) return failed('server would reject the request (400)')
  try {
    const images = await cachedImages(request.images)
    const { judgment: answer, result } = await judge(request, images, {
      route,
      promptVersion: args.prompt,
      imageDetail: detail,
      env: (name) => Deno.env.get(name),
    })
    const judgment = parseImportJudgment(answer, request.images.length)
    const product = judgment ? applyJudgment({ ...reading, request }, judgment) : reading.prefill
    return {
      ...base,
      fellBack: judgment === null,
      error: judgment ? undefined : `invalid output (${result.incomplete ?? 'schema'})`,
      usage: result.usage,
      costUsd: result.costUsd,
      latencyMs: result.latencyMs,
      imagesSent: images.filter(Boolean).length,
      product,
      score: score(c.expect, product, judgment === null),
    }
  } catch (failure) {
    return failed(failure instanceof Error ? failure.message : String(failure))
  }
}

/**
 * `failed`면 모델이 답하지 못한 것 — 기대한 항목을 모두 틀린 것으로 센다. 상품 페이지를 상품이
 * 아니라고 한 것도 같다. 그 항목을 빼고 세면, 어려운 사례를 거절하는 모델일수록 점수가 오른다.
 */
function score(expect: Expectation, product: ImportedProduct | null, failed = false): Score {
  const result: Score = { page: !failed && (product !== null) === expect.isProductPage }
  if (!expect.isProductPage) return result
  if (failed || !product) {
    if (expect.categoryId) result.category = false
    if (expect.colors) result.color = false
    if (expect.cover) result.cover = false
    if (expect.brand !== undefined) result.brand = false
    if (expect.price !== undefined) result.price = false
    if (expect.seasons) result.seasons = false
    return result
  }
  const draft = product.draft
  if (expect.categoryId) {
    result.category =
      expect.categoryId.length === 0
        ? draft.categoryId === undefined
        : expect.categoryId.includes(draft.categoryId ?? '')
  }
  if (expect.colors) result.color = expect.colors.includes(draft.colors?.[0] ?? '')
  if (expect.cover) result.cover = expect.cover.includes(product.imageUrls[0] ?? '')
  if (expect.exclude) {
    result.excluded = product.imageUrls.filter((url) => expect.exclude!.includes(url)).length
  }
  if (expect.brand !== undefined) result.brand = draft.brand === expect.brand
  if (expect.price !== undefined) result.price = draft.price === expect.price
  if (expect.seasons) {
    const chosen = draft.seasons ?? []
    const allYear = expect.seasons.length === VOCAB.seasons.length
    result.seasons =
      (allYear || chosen.length > 0) && chosen.every((season) => expect.seasons!.includes(season))
  }
  return result
}

function summarize(route: string, runs: Run[]) {
  const rate = (key: keyof Score) => {
    const scored = runs.filter((run) => run.score[key] !== undefined)
    const passed = scored.filter((run) => run.score[key] === true).length
    return { passed, of: scored.length }
  }
  const called = runs.filter((run) => run.usage)
  const latencies = called.map((run) => run.latencyMs!).sort((a, b) => a - b)
  const costs = called.map((run) => run.costUsd).filter((cost): cost is number => cost != null)
  const mean = (values: number[]) =>
    values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
  const costPerCall = mean(costs)
  const callsPerMonth = Number(args.users) * Number(args.calls)
  return {
    route,
    prompt: args.prompt,
    images: imageLimit,
    detail,
    cases: runs.length,
    page: rate('page'),
    category: rate('category'),
    color: rate('color'),
    cover: rate('cover'),
    brand: rate('brand'),
    price: rate('price'),
    seasons: rate('seasons'),
    excludedPicks: runs.reduce((sum, run) => sum + (run.score.excluded ?? 0), 0),
    fellBack: runs.filter((run) => run.fellBack).length,
    latencyP50: percentile(latencies, 0.5),
    latencyP95: percentile(latencies, 0.95),
    inputTokens: mean(called.map((run) => run.usage!.input)),
    outputTokens: mean(called.map((run) => run.usage!.output)),
    costPerCall,
    projected:
      costPerCall === null ? null : { calls: callsPerMonth, usd: costPerCall * callsPerMonth },
  }
}

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]
}

function printRuns(runs: Run[]) {
  const mark = (value: boolean | undefined) => (value === undefined ? '·' : value ? 'O' : 'X')
  console.log(`\n# ${runs[0]?.route}`)
  console.log('case                      page cat col cov exc brd prc sea  ms     $        title')
  for (const run of runs) {
    const s = run.score
    console.log(
      [
        run.caseId.padEnd(25),
        mark(s.page).padStart(4),
        mark(s.category).padStart(3),
        mark(s.color).padStart(3),
        mark(s.cover).padStart(3),
        String(s.excluded ?? '·').padStart(3),
        mark(s.brand).padStart(3),
        mark(s.price).padStart(3),
        mark(s.seasons).padStart(3),
        String(run.latencyMs ?? '').padStart(5),
        (run.costUsd != null ? run.costUsd.toFixed(5) : '').padStart(8),
        run.error ? `!! ${run.error}` : (run.product?.draft.title ?? '(null)'),
      ].join(' '),
    )
  }
}

function printSummaries(rows: ReturnType<typeof summarize>[]) {
  const pct = ({ passed, of }: { passed: number; of: number }) =>
    of ? `${Math.round((passed / of) * 100)}%`.padStart(4) + ` (${passed}/${of})` : '-'
  console.log('\n## 요약')
  for (const row of rows) {
    console.log(`\n${row.route}  prompt=${row.prompt} images=${row.images} detail=${row.detail}`)
    console.log(
      `  상품 판별 ${pct(row.page)} · 카테고리 ${pct(row.category)} · 대표색 ${pct(row.color)}`,
    )
    console.log(
      `  첫 사진 ${pct(row.cover)} · 금지 사진 고름 ${row.excludedPicks}회 · 브랜드 ${pct(row.brand)} · 가격 ${pct(row.price)}`,
    )
    console.log(`  계절 ${pct(row.seasons)}`)
    console.log(`  규칙으로 떨어짐 ${row.fellBack}/${row.cases}`)
    if (row.costPerCall !== null || row.latencyP50 !== null) {
      console.log(
        `  지연 p50 ${row.latencyP50}ms p95 ${row.latencyP95}ms · 입력 ${Math.round(row.inputTokens ?? 0)} 출력 ${Math.round(row.outputTokens ?? 0)} 토큰/회`,
      )
      if (row.projected) {
        console.log(
          `  $${row.costPerCall!.toFixed(5)}/회 → 월 ${(row.projected.calls / 1e6).toFixed(0)}M회면 $${Math.round(row.projected.usd).toLocaleString()}`,
        )
      }
    }
  }
}

async function loadCases(only: string | undefined): Promise<Case[]> {
  const dir = new URL('cases/', here)
  const loaded: Case[] = []
  for await (const entry of Deno.readDir(dir)) {
    if (!entry.name.endsWith('.json')) continue
    const id = entry.name.replace(/\.json$/, '')
    if (only && !only.split(',').includes(id)) continue
    const data = JSON.parse(await Deno.readTextFile(new URL(entry.name, dir)))
    loaded.push({ id, ...data })
  }
  return loaded.sort((a, b) => a.id.localeCompare(b.id))
}

async function cachedImages(urls: string[]): Promise<(LlmImage | null)[]> {
  const dir = new URL('.cache/', here)
  await Deno.mkdir(dir, { recursive: true })
  return Promise.all(
    urls.map(async (url) => {
      const key = encodeHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url)))
      const file = new URL(`${key}.json`, dir)
      try {
        const cached = JSON.parse(await Deno.readTextFile(file)) as LlmImage
        // 예전 캐시는 형식을 헤더로 정했다. 지금 서버처럼 바이트로 다시 본다.
        const mediaType = sniffImage(decodeBase64(cached.data))
        return mediaType ? { ...cached, mediaType } : null
      } catch {
        const [image] = await fetchImages([url])
        // 실패는 담아 두지 않는다 — 일시적인 실패가 굳지 않게.
        if (image) await Deno.writeTextFile(file, JSON.stringify(image))
        return image
      }
    }),
  )
}

/** `--rpm`: 무료 티어처럼 분당 호출 수가 묶인 경로를 그 아래로 늦춘다. 규칙 경로는 늦추지 않는다. */
async function pace(routeText: string) {
  const rpm = Number(args.rpm ?? 0)
  if (!rpm || routeText === 'rules') return
  const now = Date.now()
  const slot = Math.max(now, nextSlot)
  nextSlot = slot + 60_000 / rpm
  await new Promise((resolve) => setTimeout(resolve, slot - now))
}

async function pool<T, R>(items: T[], size: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const index = next++
        results[index] = await work(items[index])
      }
    }),
  )
  return results
}
