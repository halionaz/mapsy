import { createClient } from '@supabase/supabase-js'

import { configureSupabase, type Database } from '@mapsy/core/supabase'

/**
 * 웹의 Supabase 클라이언트를 `@mapsy/core`에 등록한다. `main.tsx`가 렌더 전에 한 번 부른다.
 *
 * publishable 키(`sb_publishable_...`)는 브라우저로 나가도록 설계된 것이다. 로그아웃
 * 상태에서 `anon`, 세션이 있으면 `authenticated` 역할을 주고, 그 위를 모든 테이블과
 * 스토리지 객체의 RLS가 지킨다. 데이터를 지키는 것은 비밀이 아니므로 번들에 들어가도 된다.
 * RLS를 우회하는 secret 키(`sb_secret_...`)는 이 파일에 절대 오면 안 된다.
 *
 * 환경변수가 없으면 아무것도 등록하지 않는다 — 그것이 미리보기 모드이고, 앱은 로그인 없이
 * 그려진다. 클라이언트 생성은 처음 쓰일 때까지 미뤄진다 — 이유는 `configureSupabase`.
 */
export function setupSupabase(): void {
  const url = import.meta.env.VITE_SUPABASE_URL
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishableKey) return

  configureSupabase(() =>
    createClient<Database>(url, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // Google OAuth가 리다이렉트 URL로 세션을 돌려준다.
        detectSessionInUrl: true,
      },
    }),
  )
}
