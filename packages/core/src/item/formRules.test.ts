import { describe, expect, it } from 'vitest'

import { optionalText, parsePrice, parseTags, priceProblem, tagProblem } from './formRules'
import { LIMITS } from '../config'

describe('parseTags', () => {
  it('쉼표로 나누고, 앞뒤 공백과 앞의 #을 떼고, 빈 조각을 버린다', () => {
    expect(parseTags(' 출근용, #러닝 ,, ')).toEqual(['출근용', '러닝'])
  })
})

describe('parsePrice', () => {
  it('사람이 적는 모양 그대로 읽는다', () => {
    expect(parsePrice('220,000원')).toBe(220000)
    expect(parsePrice('  ')).toBeNull()
  })
})

describe('tagProblem', () => {
  it('개수와 길이 상한을 DB 제약과 같게 막는다', () => {
    expect(tagProblem(Array.from({ length: LIMITS.tagCount }, (_, i) => `t${i}`))).toBeNull()
    expect(
      tagProblem(Array.from({ length: LIMITS.tagCount + 1 }, (_, i) => `t${i}`)),
    ).not.toBeNull()
    expect(tagProblem(['가'.repeat(LIMITS.tagLength + 1)])).not.toBeNull()
  })
})

describe('priceProblem', () => {
  it('상한까지는 되고 넘으면 막는다', () => {
    expect(priceProblem(LIMITS.price)).toBeNull()
    expect(priceProblem(LIMITS.price + 1)).not.toBeNull()
    expect(priceProblem(null)).toBeNull()
  })
})

describe('optionalText', () => {
  it('앞뒤 공백을 떼고, 공백뿐이면 null', () => {
    expect(optionalText('  마산  ')).toBe('마산')
    expect(optionalText('   ')).toBeNull()
  })
})
