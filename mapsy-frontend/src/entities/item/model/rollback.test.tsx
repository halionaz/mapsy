/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useSetFavorite, wardrobeKeys, type WardrobeItem } from '@mapsy/core/item'
import { useToggleWear, type WearEntry } from '@mapsy/core/wear'

/**
 * 낙관적 쓰기가 실패하면 자기가 바꾼 것만 되돌리는지 — core의 `useSetFavorite`·`useToggleWear`.
 * jsdom이 필요해 웹에서 돈다(루트 README의 core 절).
 *
 * 목록 전체를 쓰기 전으로 돌리면 그사이에 끝난 다른 쓰기까지 지운다. 별을 누르고 돌아가 다른
 * 옷을 지웠는데 별이 실패하면, 지운 옷이 격자에 돌아와 고를 수 있게 되고 그날의 제출이 FK로 죽었다.
 */

const { fail } = vi.hoisted(() => {
  let reject: (error: Error) => void = () => {}
  return {
    fail: {
      /** 다음 쓰기가 이것이 불릴 때까지 기다렸다가 실패한다. */
      later: () =>
        new Promise<{ error: Error }>((resolve) => (reject = (e) => resolve({ error: e }))),
      now: (message: string) => reject(new Error(message)),
    },
  }
})

vi.mock('@mapsy/core/supabase', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mapsy/core/supabase')>()),
  getSupabase: () => ({
    from: () => ({
      update: () => ({ eq: () => fail.later() }),
      upsert: () => fail.later(),
    }),
  }),
}))

function garment(id: string): WardrobeItem {
  return {
    id,
    userId: 'u1',
    title: id,
    categoryId: 'top.knit',
    brand: null,
    size: null,
    fit: null,
    colors: [],
    seasons: [],
    price: null,
    purchasedAt: null,
    purchasePlace: null,
    memo: null,
    tags: [],
    sourceUrl: null,
    status: 'owned',
    isFavorite: false,
    createdAt: '2026-08-01T00:00:00Z',
    updatedAt: '2026-08-01T00:00:00Z',
    images: [],
    coverUrl: null,
  }
}

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { client, wrapper }
}

describe('낙관적 쓰기의 실패', () => {
  it('즐겨찾기는 그 옷의 별만 되돌리고, 그사이의 삭제는 남긴다', async () => {
    const { client, wrapper } = setup()
    client.setQueryData(wardrobeKeys.list(), [garment('a'), garment('c')])
    const { result } = renderHook(() => useSetFavorite(), { wrapper })

    const write = result.current.mutateAsync({ id: 'a', isFavorite: true })
    await vi.waitFor(() =>
      expect(client.getQueryData<WardrobeItem[]>(wardrobeKeys.list())?.[0]?.isFavorite).toBe(true),
    )
    // 그사이 다른 옷이 지워졌다.
    client.setQueryData<WardrobeItem[]>(wardrobeKeys.list(), (entries) =>
      entries?.filter((entry) => entry.id !== 'c'),
    )

    fail.now('offline')
    await expect(write).rejects.toThrow('offline')

    expect(client.getQueryData<WardrobeItem[]>(wardrobeKeys.list())).toEqual([garment('a')])
  })

  it('오늘 입었어요는 그 (옷, 날)만 되돌리고, 그사이 낸 하루는 남긴다', async () => {
    const { client, wrapper } = setup()
    // `wearKeys`는 core가 내보내지 않는다 — 그 엔트리의 키를 그대로 적는다.
    const key = ['wears', 'list']
    client.setQueryData<WearEntry[]>(key, [])
    const { result } = renderHook(() => useToggleWear(), { wrapper })

    const write = result.current.mutateAsync({
      itemId: 'a',
      userId: 'u1',
      wornOn: '2026-11-29',
      worn: true,
    })
    await vi.waitFor(() => expect(client.getQueryData<WearEntry[]>(key)).toHaveLength(1))
    // 그사이 옷장에서 그날을 냈다.
    client.setQueryData<WearEntry[]>(key, (entries) => [
      ...(entries ?? []),
      { itemId: 'b', wornOn: '2026-11-29' },
    ])

    fail.now('offline')
    await expect(write).rejects.toThrow('offline')

    expect(client.getQueryData<WearEntry[]>(key)).toEqual([{ itemId: 'b', wornOn: '2026-11-29' }])
  })
})
