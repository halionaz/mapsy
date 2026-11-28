/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useDeleteItemRow, wardrobeKeys, type WardrobeItem } from '@mapsy/core/item'

/**
 * 삭제가 옷장 캐시에서 그 옷을 걷어내는지 — core의 `useDeleteItemRow`. jsdom이 필요해 웹에서
 * 돈다(루트 README의 core 절).
 *
 * 착용 기록 쪽 절반은 옆의 `useDeleteItem.test.tsx`가 본다. 둘이 합쳐 하나가 덮을 것을 덮는다.
 *
 * 목은 core의 `writeApi`가 아니라 그 아래 Supabase다. 앞은 core 안의 파일이라 웹이 이름으로
 * 부를 수 없고, 이쪽은 삭제가 "지운 행이 없음"을 실패로 보는 것까지 함께 돈다.
 */

vi.mock('@mapsy/core/supabase', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mapsy/core/supabase')>()),
  getSupabase: () => ({
    from: (table: string) =>
      table === 'item_images'
        ? { select: () => ({ eq: async () => ({ data: [], error: null }) }) }
        : {
            delete: () => ({
              eq: (_column: string, id: string) => ({
                eq: () => ({ select: async () => ({ data: [{ id }], error: null }) }),
              }),
            }),
          },
  }),
}))

vi.mock('@mapsy/core/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mapsy/core/storage')>()),
  removeObjects: vi.fn().mockResolvedValue(undefined),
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
    status: 'owned',
    isFavorite: false,
    createdAt: '2026-08-01T00:00:00Z',
    updatedAt: '2026-08-01T00:00:00Z',
    images: [],
    coverUrl: null,
  }
}

describe('useDeleteItemRow', () => {
  it('지운 옷을 옷장 캐시에서 걷어낸다', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    client.setQueryData(wardrobeKeys.list(), [garment('a'), garment('b')])

    const { result } = renderHook(() => useDeleteItemRow(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    })

    await result.current.mutateAsync({ id: 'a', userId: 'u1' })

    expect(client.getQueryData<WardrobeItem[]>(wardrobeKeys.list())?.map((i) => i.id)).toEqual([
      'b',
    ])
  })
})
