/**
 * `vocab.generated.ts`를 core의 어휘에서 만든다. 함수는 배포 때 `supabase/functions` 밖을
 * 실을 수 있는지 확인하지 못해 core를 직접 import하지 않고 사본을 둔다 — 어긋나면
 * `vocab.test.ts`가 깬다.
 *
 *   deno run --unstable-sloppy-imports --allow-read --allow-write gen-vocab.ts
 */
import {
  CATEGORY_GROUPS,
  CLOTHING_COLORS,
  LIMITS,
  MAX_COLORS_PER_ITEM,
  MAX_PHOTOS,
  MAX_SEASONS_PER_ITEM,
  SEASONS,
} from '../../../packages/core/src/config/index.ts'
import { IMPORT_REQUEST_LIMITS } from '../../../packages/core/src/product-import/readProductPage.ts'

export function buildVocab() {
  return {
    categories: CATEGORY_GROUPS.flatMap((group) =>
      group.subcategories.map((sub) => ({ id: sub.id, label: `${group.label} > ${sub.label}` })),
    ),
    colors: CLOTHING_COLORS.map(({ id, label }) => ({ id, label })),
    seasons: SEASONS.map(({ id, label }) => ({ id, label })),
    maxColors: MAX_COLORS_PER_ITEM,
    maxSeasons: MAX_SEASONS_PER_ITEM,
    maxPhotos: MAX_PHOTOS,
    maxTitle: LIMITS.title,
    maxBrand: LIMITS.brand,
    /** core가 요청을 자르는 상한 — 서버는 이것을 넘는 요청을 거절한다. */
    request: IMPORT_REQUEST_LIMITS,
  }
}

function renderVocab(): string {
  const vocab = buildVocab()
  return `// core의 어휘 사본 — 고치지 말 것. \`deno run --unstable-sloppy-imports --allow-read --allow-write gen-vocab.ts\`로 갱신한다.
export const VOCAB = ${JSON.stringify(vocab, null, 2)} as const
`
}

if (import.meta.main) {
  await Deno.writeTextFile(new URL('./vocab.generated.ts', import.meta.url), renderVocab())
}
