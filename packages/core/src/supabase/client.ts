import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from './database.types'

/**
 * Supabase 클라이언트 — mapsy가 말을 거는 유일한 백엔드 (PRD §8.3).
 *
 * core는 클라이언트를 만들지 않고 받는다. 환경변수를 어디서 읽는지, 세션을 어디에
 * 저장하는지, OAuth 세션이 URL로 돌아오는지는 앱마다 다르다. 앱이 렌더 전에
 * `configureSupabase`로 만드는 법을 건네고, core의 모든 호출은 `getSupabase()`를 거친다.
 *
 * 인스턴스가 아니라 만드는 함수를 받는 것은 생성이 던질 수 있어서다. 값은 있는데 형식이
 * 틀린 URL에 `createClient`가 던지는데, 렌더 전에 만들면 그 예외가 에러 경계 밖에서
 * 터져 빈 문서가 된다. 처음 쓰일 때 만들면 그 자리가 경계 안이다.
 *
 * 아무것도 등록되지 않은 것이 미리보기 모드다 — 웹은 환경변수가 없으면 등록하지 않는다.
 * 그때 쿼리는 꺼지고 `useSession`은 `unconfigured`를 말한다.
 */

type CreateClient = () => SupabaseClient<Database>

let create: CreateClient | null = null
let client: SupabaseClient<Database> | null = null

export function configureSupabase(createClient: CreateClient): void {
  create = createClient
  client = null
}

export function isSupabaseConfigured(): boolean {
  return create !== null
}

export function getSupabase(): SupabaseClient<Database> {
  if (!create) {
    throw new Error(
      'Supabase 클라이언트가 등록되지 않음. 앱이 렌더 전에 configureSupabase()를 불러야 함 ' +
        '— 미리보기 모드라면 이 호출 앞에 isSupabaseConfigured() 가드가 빠진 것.',
    )
  }
  client ??= create()
  return client
}

/** 모든 옷 사진이 들어가는 비공개 버킷. 경로는 `{userId}/{itemId}/…`. */
export const STORAGE_BUCKET = 'wardrobe'
