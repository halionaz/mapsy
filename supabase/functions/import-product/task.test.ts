import { assertEquals } from 'jsr:@std/assert@1.0.19'

// 진입점(index.ts)이 아니라 파일을 집는다 — 진입점은 앱이 함수를 부르는 코드(supabase-js)까지 싣는다.
import type { RawPageMeta } from '../../../packages/core/src/product-import/collect.ts'
import {
  type ImportRequest as CoreImportRequest,
  readProductPage,
} from '../../../packages/core/src/product-import/readProductPage.ts'
import { boundJudgment, buildLlmRequest, type ImportRequest, parseImportRequest } from './task.ts'
import { VOCAB } from './vocab.generated.ts'

// 앱이 보내는 모양과 서버가 받는 모양이 같다 — 어느 쪽이 바뀌어도 여기서 컴파일이 깨진다.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never
const same: Same<CoreImportRequest, ImportRequest> = true
void same

const request: ImportRequest = {
  url: 'https://www.musinsa.com/products/1',
  siteName: '무신사',
  facts: { name: '니트', brand: null, price: 42700, categoryPath: ['상의'], colorName: null },
  images: ['https://a.example/0.jpg', 'https://a.example/1.jpg', 'https://a.example/2.jpg'],
  text: '본문',
}

Deno.test('parseImportRequest: 모양과 상한', () => {
  assertEquals(parseImportRequest(JSON.parse(JSON.stringify(request))), request)
  assertEquals(parseImportRequest(null), null)
  assertEquals(parseImportRequest({ ...request, url: 'http://x.example/1' }), null)
  assertEquals(parseImportRequest({ ...request, facts: { ...request.facts, price: 1.5 } }), null)
  assertEquals(parseImportRequest({ ...request, facts: { ...request.facts, brand: 3 } }), null)
  assertEquals(
    parseImportRequest({
      ...request,
      images: Array(VOCAB.request.images + 1).fill('https://a.example/x.jpg'),
    }),
    null,
  )
  assertEquals(parseImportRequest({ ...request, text: 'x'.repeat(VOCAB.request.text + 1) }), null)
})

Deno.test('core가 실제 페이지로 만든 요청을 서버가 받는다 — 평가 세트 전부', async () => {
  const dir = new URL('./eval/cases/', import.meta.url)
  let checked = 0
  for await (const entry of Deno.readDir(dir)) {
    const { page } = JSON.parse(await Deno.readTextFile(new URL(entry.name, dir))) as {
      page: RawPageMeta
    }
    const reading = readProductPage(page)
    if (!reading) continue
    const sent = JSON.parse(JSON.stringify(reading.request))
    assertEquals(parseImportRequest(sent), sent, entry.name)
    checked++
  }
  assertEquals(checked > 30, true)
})

Deno.test('buildLlmRequest: 불러오지 못한 사진은 빼되 번호는 후보 목록의 것 그대로', () => {
  const image = { mediaType: 'image/jpeg' as const, data: 'AAAA' }
  const parts = buildLlmRequest(request, [image, null, image], 'v1', 'low', 'minimal').parts
  assertEquals(
    parts.slice(1).map((part) => ('text' in part ? part.text : 'IMAGE')),
    ['#0', 'IMAGE', '#2', 'IMAGE'],
  )
})

Deno.test('buildLlmRequest: v1은 계절을 묻지 않고, v2는 묻고 자체제작 규칙을 단다', () => {
  const keys = (version: string) =>
    Object.keys(
      (
        buildLlmRequest(request, [], version, 'low', 'minimal').schema.schema as {
          properties: Record<string, unknown>
        }
      ).properties,
    )
  assertEquals(keys('v1').includes('seasons'), false)
  assertEquals(keys('v2').includes('seasons'), true)
  const v2 = buildLlmRequest(request, [], 'v2', 'low', 'minimal').system
  assertEquals(v2.includes('자체제작'), true)
  assertEquals(v2.includes('- seasons:'), true)
})

Deno.test('boundJudgment: 계절은 어휘 안의 것만, 중복 없이', () => {
  assertEquals(
    (
      boundJudgment(
        { seasons: ['fall', 'fall', 'winter', 'monsoon', 3, 'spring', 'summer'] },
        [],
      ) as { seasons: unknown }
    ).seasons,
    ['fall', 'winter', 'spring', 'summer'],
  )
})

Deno.test('buildLlmRequest: 추론하지 않는 경로는 출력 상한이 작다', () => {
  assertEquals(buildLlmRequest(request, [], 'v1', 'low', 'minimal').maxOutputTokens, 512)
  assertEquals(buildLlmRequest(request, [], 'v1', 'low', 'high').maxOutputTokens, 4000)
})

Deno.test('boundJudgment: 글은 자르고, 모델이 보지 못한 사진 번호는 뺀다', () => {
  assertEquals(
    boundJudgment(
      {
        isProductPage: true,
        title: '가'.repeat(VOCAB.maxTitle + 50),
        brand: 'B'.repeat(VOCAB.maxBrand + 50),
        colors: ['black', 'black', 'white', 'gray', 'navy'],
        imageIndexes: [0, 0, 1, 2, 3, 4, 5, 9, 0.5],
        categoryId: 'top.knit',
        price: 0,
        extra: 'x'.repeat(1000),
      },
      [true, false, true, true, true, true, true],
    ),
    {
      isProductPage: true,
      title: '가'.repeat(VOCAB.maxTitle),
      categoryId: 'top.knit',
      colors: ['black', 'white', 'gray'],
      imageIndexes: [0, 2, 3, 4, 5],
      brand: 'B'.repeat(VOCAB.maxBrand),
      price: 0,
      seasons: [],
    },
  )
  assertEquals(boundJudgment(null, []), null)
  assertEquals(boundJudgment([1], []), null)
})

Deno.test('boundJudgment: 스키마의 값이 아니면 비운다', () => {
  assertEquals(
    boundJudgment(
      {
        isProductPage: 'yes',
        title: 1,
        categoryId: 'x'.repeat(1000),
        colors: ['black', 'x'.repeat(1000), { id: 'white' }],
        imageIndexes: [],
        brand: ['B'],
        price: 'x'.repeat(1000),
      },
      [],
    ),
    {
      isProductPage: null,
      title: null,
      categoryId: null,
      colors: ['black'],
      imageIndexes: [],
      brand: null,
      price: null,
      seasons: [],
    },
  )
  assertEquals(
    (boundJudgment({ categoryId: 'unknown' }, []) as { categoryId: unknown }).categoryId,
    'unknown',
  )
})
