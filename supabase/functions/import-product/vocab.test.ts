import { assertEquals } from 'jsr:@std/assert@1.0.19'

import { buildVocab } from './gen-vocab.ts'
import { VOCAB } from './vocab.generated.ts'

Deno.test('vocab.generated.ts가 core의 어휘와 같다 — 다르면 gen-vocab.ts를 다시 돌린다', () => {
  assertEquals<unknown>(VOCAB, buildVocab())
})
