import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19'

import { withRetry } from './retry.ts'

const overloaded = () => Promise.reject(new Error('503'))
const always = () => true

Deno.test('withRetry: 다시 물을 실패면 한 번 더 묻는다', async () => {
  let calls = 0
  const answer = await withRetry(
    new AbortController().signal,
    always,
    () => (++calls === 1 ? overloaded() : Promise.resolve('ok')),
    0,
  )
  assertEquals([answer, calls], ['ok', 2])
})

Deno.test('withRetry: 기다리는 도중 마감이 오면 다시 묻지 않고 바로 끝난다', async () => {
  let calls = 0
  const started = performance.now()
  await assertRejects(() =>
    withRetry(
      AbortSignal.timeout(20),
      always,
      () => {
        calls++
        return overloaded()
      },
      60_000,
    ),
  )
  assertEquals(calls, 1)
  assertEquals(performance.now() - started < 1000, true)
})
