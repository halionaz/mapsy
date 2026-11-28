import { describe, expect, it } from 'vitest'

import { COLOR_IDS, type ColorId } from '../config'
import { palette } from '.'

/**
 * 스와치 hex가 옷 색상 어휘와 짝이 맞는지.
 *
 * 토큰 파일은 아무것도 import하지 않아(파일 머리말) 거기서는 이 짝을 강제할 수 없다. 어긋나면
 * 에러가 아니라 점 하나가 조용히 투명해진다 — 웹의 `token.var`는 없는 토큰에도 문자열을 준다.
 */
describe('palette.swatch', () => {
  it('COLOR_IDS의 모든 색에 hex가 있고 남는 것이 없다', () => {
    const swatch: Record<ColorId, string> = palette.swatch
    expect(Object.keys(swatch)).toEqual([...COLOR_IDS])
  })
})
