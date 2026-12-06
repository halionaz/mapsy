import { assertAlmostEquals, assertEquals, assertThrows } from 'jsr:@std/assert@1.0.19'

import { costOf } from './pricing.ts'
import { parseRoute } from './router.ts'

Deno.test('parseRoute: 회사마다 받는 effort만', () => {
  assertEquals(parseRoute(' anthropic/claude-haiku-5-5/low '), {
    provider: 'anthropic',
    model: 'claude-haiku-5-5',
    effort: 'low',
  })
  assertEquals(parseRoute('openai/gpt-5-nano/minimal').effort, 'minimal')
  assertThrows(() => parseRoute('anthropic/claude-haiku-5-5/minimal'))
  assertThrows(() => parseRoute('mistral/x/low'))
  assertThrows(() => parseRoute('google/gemini-3.1-flash-lite'))
  assertThrows(() => parseRoute('google/gemini/low/extra'))
})

Deno.test('costOf: 캐시 읽기는 그 단가로, 추론은 출력에 이미 들어 있다', () => {
  const usage = { input: 1_000_000, cachedInput: 500_000, output: 100_000, reasoning: 40_000 }
  // Sonnet 5.5: 신규 50만 × $2 + 캐시 50만 × $0.10 + 출력 10만 × $10
  assertAlmostEquals(
    costOf({ provider: 'anthropic', model: 'claude-sonnet-5-5', effort: 'low' }, usage)!,
    1 + 0.05 + 1,
  )
  assertEquals(
    costOf({ provider: 'anthropic', model: 'claude-unknown', effort: 'low' }, usage),
    null,
  )
})
