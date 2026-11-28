import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const memory = new Map<string, string>()

beforeEach(() => {
  memory.clear()
  vi.resetModules()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
    removeItem: (key: string) => memory.delete(key),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isUsable', () => {
  it('다른 사람의 초안은 쓰지 않는다', async () => {
    // 저장소는 로그아웃을 살아남는다. 소유자 검사가 없으면 다음 사람이 남의 선택을 든 채 연다.
    const { isUsable } = await import('./wearDraft')
    const draft = { userId: 'a', wornOn: '2026-11-29', itemIds: ['i1'] }
    expect(isUsable(draft, 'b', '2026-11-29')).toBe(false)
    expect(isUsable(draft, null, '2026-11-29')).toBe(false)
  })

  it('지나간 날의 초안은 쓰지 않는다', async () => {
    // 자정을 넘겨 열려 있던 화면에서 제출하면 어제의 옷이 오늘에 기록된다.
    const { isUsable } = await import('./wearDraft')
    const draft = { userId: 'a', wornOn: '2026-11-28', itemIds: ['i1'] }
    expect(isUsable(draft, 'a', '2026-11-29')).toBe(false)
    expect(isUsable({ ...draft, wornOn: '2026-11-29' }, 'a', '2026-11-29')).toBe(true)
  })
})

describe('load', () => {
  it('모양이 틀린 저장값은 없는 셈 친다', async () => {
    // 이전 버전의 앱이 쓴 값이다 — 그때의 모양은 약속이 아니다.
    const { load } = await import('./wearDraft')
    for (const raw of [
      '{깨진',
      '[]',
      JSON.stringify({ userId: '', wornOn: '2026-11-29', itemIds: [] }),
      JSON.stringify({ userId: 'a', wornOn: '어제', itemIds: [] }),
      JSON.stringify({ userId: 'a', wornOn: '2026-11-29', itemIds: [1] }),
    ]) {
      memory.set('mapsy.wear-draft', raw)
      expect(load()).toBeNull()
    }
  })

  it('저장소가 던지면 없는 셈 친다', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('SecurityError')
      },
    })
    const { load } = await import('./wearDraft')
    expect(load()).toBeNull()
  })
})

describe('초안의 수명', () => {
  it('모듈을 불러온 뒤에 생긴 저장소에서 읽는다', async () => {
    // 네이티브는 라우트 모듈이 `localStorage`를 까는 설정 코드보다 먼저 평가될 수 있다.
    // 불러오는 순간에 읽으면 저장된 초안이 사라진다.
    vi.stubGlobal('localStorage', undefined)
    const { toggleWearDraftItem } = await import('./wearDraft')
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify({ userId: 'a', wornOn: '2026-11-29', itemIds: ['i1'] }),
      setItem,
      removeItem: () => {},
    })

    // 저장된 초안을 읽었다면 고르기가 거기에 더해진다. 못 읽었다면 고를 초안이 없어 아무 일도 없다.
    toggleWearDraftItem('i2')
    expect(JSON.parse(setItem.mock.calls[0]?.[1] as string).itemIds).toEqual(['i1', 'i2'])
  })

  it('열고 고르고 닫은 것이 저장소에 남는다', async () => {
    const { closeWearDraft, load, openWearDraft, toggleWearDraftItem } = await import('./wearDraft')

    openWearDraft('a', '2026-11-29', ['i1'])
    toggleWearDraftItem('i2')
    toggleWearDraftItem('i1')
    expect(load()).toEqual({ userId: 'a', wornOn: '2026-11-29', itemIds: ['i2'] })

    closeWearDraft()
    expect(memory.has('mapsy.wear-draft')).toBe(false)
  })
})
