import { describe, expect, it } from 'vitest'

import { inferCategory } from './category'

describe('inferCategory', () => {
  it.each([
    // 종류는 맨 뒤에 온다 — 앞의 것은 소재·디테일
    ['니트 스커트', 'bottom.skirt'],
    ['데님 셔츠', 'top.shirt'],
    ['후드 재킷', 'outer.jacket'],
    ['반팔 셔츠', 'top.shirt'],
    ['긴소매티셔츠', 'top.tshirt_long'],
    ['스웨트셔츠', 'top.sweatshirt'],
    ['부츠컷 데님 팬츠', 'bottom.denim'],
    // 수식어가 곧 종류인 것은 뒷말까지 삼켜 같은 자리에서 이긴다
    ['패딩 점퍼', 'outer.padding'],
    ['플리스 재킷', 'outer.fleece'],
    // 패딩 조끼는 조끼다
    ['패딩 베스트', 'outer.vest'],
    // 딸려 오는 것과 비슷한 낱말은 종류가 아니다
    ['트렌치 코트 (벨트 포함)', 'outer.coat'],
    ['트위드 재킷 (스커트 포함 셋업)', 'onepiece.setup'],
    ['AIRism코튼오버사이즈크루넥T(5부)', 'top.tshirt_short'],
  ] as const)('%s → %s', (name, expected) => {
    expect(inferCategory([name])).toBe(expected)
  })

  it('긴팔·반팔을 다 말하는 분류는 모른다 — 그 위 단계로 넘어가 틀리지 않는다', () => {
    expect(
      inferCategory(['에어리즘 코튼', '티셔츠 (긴팔 & 반팔)', '티셔츠 & 스웨트셔츠 & 후리스']),
    ).toBeNull()
  })

  it('상품명이 모르면 분류의 구체적인 단계로', () => {
    expect(inferCategory(['REBE MADE 에블린 레이스 슬림 핏티', '긴소매티셔츠', '상의'])).toBe(
      'top.tshirt_long',
    )
  })

  it('옷이 아니면 비운다', () => {
    expect(inferCategory(['세꼼마 버블 항균 핸드워시', '핸드케어', '바디케어', '뷰티'])).toBeNull()
    expect(inferCategory(['가죽 반지갑'])).toBeNull()
  })

  it('"5부"만으로는 소매인지 바지인지 모른다', () => {
    expect(inferCategory(['5부 와이드 팬츠'])).toBeNull()
  })
})
