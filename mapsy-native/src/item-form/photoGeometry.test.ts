import { describe, expect, it } from 'vitest'

import { centerSquare, displaySlot, moveItem, slotAt, slotOrigin } from './photoGeometry'

describe('centerSquare', () => {
  it('짧은 변 크기의 가운데 정사각', () => {
    expect(centerSquare(4032, 3024)).toEqual({
      originX: 504,
      originY: 0,
      width: 3024,
      height: 3024,
    })
    expect(centerSquare(3024, 4032)).toEqual({
      originX: 0,
      originY: 504,
      width: 3024,
      height: 3024,
    })
  })
})

describe('격자', () => {
  const grid = { tile: 100, gap: 10, columns: 3 }

  it('칸의 왼쪽 위', () => {
    expect(slotOrigin(0, grid)).toEqual({ x: 0, y: 0 })
    expect(slotOrigin(4, grid)).toEqual({ x: 110, y: 110 })
  })

  it('점은 가장 가까운 칸으로, 있는 칸 안으로 잘린다', () => {
    // 두 번째 칸의 가운데.
    expect(slotAt({ x: 160, y: 50 }, grid, 5)).toBe(1)
    // 격자 왼쪽 바깥과 위쪽 바깥.
    expect(slotAt({ x: -80, y: -80 }, grid, 5)).toBe(0)
    // 다섯 장인데 여섯 번째 칸 자리 — 마지막 사진으로.
    expect(slotAt({ x: 270, y: 160 }, grid, 5)).toBe(4)
  })

  it('끄는 동안 사이의 사진은 놓일 자리로 미리 비켜 선다', () => {
    // 0번을 2번 위로 — 1·2번이 한 칸씩 앞으로.
    expect([1, 2, 3].map((i) => displaySlot(i, 0, 2))).toEqual([0, 1, 3])
    // 3번을 1번 위로 — 1·2번이 한 칸씩 뒤로.
    expect([0, 1, 2].map((i) => displaySlot(i, 3, 1))).toEqual([0, 2, 3])
    // 놓으면 옮긴 배열의 순서와 같다.
    const order = moveItem(['a', 'b', 'c', 'd'], 3, 1)
    expect(['a', 'b', 'c'].map((key, i) => order[displaySlot(i, 3, 1)])).toEqual(['a', 'b', 'c'])
  })

  it('옮기면 사이의 것이 한 칸씩 밀린다', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
  })
})
