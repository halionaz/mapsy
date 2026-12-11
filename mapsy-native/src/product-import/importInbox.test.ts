import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { UploadablePhoto } from '@mapsy/core/item'
import { deliverImport, subscribeImport, takeImport, type ImportResult } from './importInbox'

function result(title: string): ImportResult & { release: () => void } {
  const release = vi.fn()
  const photo = { release } as unknown as UploadablePhoto
  return {
    product: { sourceUrl: 'https://a.kr/p', draft: { title }, imageUrls: [] },
    photos: [photo],
    dailyLimitReached: false,
    release,
  }
}

describe('importInbox', () => {
  beforeEach(() => {
    takeImport()
  })

  it('한 번 꺼내면 비운다', () => {
    const first = result('a')
    deliverImport(first)
    expect(takeImport()).toBe(first)
    expect(takeImport()).toBeNull()
  })

  it('꺼내 가지 않은 앞의 결과는 사진을 놓고 버린다', () => {
    const stale = result('a')
    const fresh = result('b')
    deliverImport(stale)
    deliverImport(fresh)
    expect(stale.release).toHaveBeenCalled()
    expect(fresh.release).not.toHaveBeenCalled()
    expect(takeImport()).toBe(fresh)
  })

  it('열린 폼에는 들어오자마자 알린다', () => {
    const taken: (ImportResult | null)[] = []
    const unsubscribe = subscribeImport(() => taken.push(takeImport()))
    const fresh = result('a')
    deliverImport(fresh)
    unsubscribe()
    deliverImport(result('b'))
    expect(taken).toEqual([fresh])
  })
})
