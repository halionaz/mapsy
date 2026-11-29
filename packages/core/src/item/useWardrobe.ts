import { useQuery } from '@tanstack/react-query'

import { isSupabaseConfigured } from '../supabase'
import { fetchWardrobe } from './fetchWardrobe'
import { wardrobeKeys } from './queryKeys'
import type { WardrobeItem } from './types'

/**
 * 옷장 컬렉션 — 모든 화면이 읽는 캐시 엔트리 하나.
 *
 * 한 번 통째로 받아 클라이언트에서 거른다(PRD §8.4). 그 엔트리를 기우는 뮤테이션은
 * `./mutations`와 웹의 `entities/item/model/queries.ts`(등록·편집)에 있고, 키는 `./queryKeys`로
 * 함께 본다.
 */
export function useWardrobe() {
  return useQuery<WardrobeItem[]>({
    queryKey: wardrobeKeys.list(),
    queryFn: fetchWardrobe,
    // 미리보기 모드에는 물어볼 백엔드가 없다. 이게 없으면 쿼리가 돌고 `getSupabase()`가
    // 던져, 백엔드 없이도 UI를 둘러볼 수 있다는 약속이 깨진다.
    enabled: isSupabaseConfigured(),
  })
}
