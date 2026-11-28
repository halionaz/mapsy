import 'react-native-url-polyfill/auto'
import 'expo-sqlite/localStorage/install'

import { createClient } from '@supabase/supabase-js'

import { configureSupabase, type Database } from '@mapsy/core/supabase'
import { encryptedStorage } from './encryptedStorage'
import { installWebCrypto } from './webCrypto'

/**
 * 네이티브의 Supabase 클라이언트를 `@mapsy/core`에 등록한다. 루트 레이아웃이 렌더 전에
 * 한 번 부른다. 웹의 `shared/api/supabase.ts`와 같은 자리다.
 *
 * 위 두 import는 Supabase의 Expo 가이드 그대로다 — `URL`을 supabase-js가 기대하는 것으로
 * 맞추고, 동기 `localStorage`를 SQLite 위에 깐다. 세션은 그 `localStorage`에 암호문으로 남아 앱을
 * 껐다 켜도 로그인이 유지된다 — 가이드와 다른 점은 암호화뿐이다(`encryptedStorage.ts`).
 *
 * 환경변수가 없으면 아무것도 등록하지 않는다 — 미리보기 모드다. 웹과 같이 쿼리는 꺼지고
 * 화면은 그대로 둘러볼 수 있다. publishable 키는 앱에 실리도록 설계된 키이고 데이터는
 * RLS가 지킨다. secret 키는 여기 오면 안 된다.
 *
 * `process.env.EXPO_PUBLIC_*`는 번들 때 문자열로 바뀌므로 점 표기 그대로 읽어야 한다 —
 * 구조 분해나 `process.env[name]`은 바뀌지 않아 늘 미리보기 모드가 된다.
 */
export function setupSupabase(): void {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !publishableKey) return

  installWebCrypto()

  configureSupabase(() =>
    createClient<Database>(url, publishableKey, {
      auth: {
        // 세션은 암호화해 둔다 — 평문이면 갱신 토큰이 iOS 백업에 실린다(`encryptedStorage.ts`).
        storage: encryptedStorage,
        persistSession: true,
        autoRefreshToken: true,
        // 세션은 URL로 돌아오지 않는다. 시스템 브라우저가 건넨 콜백에서 코드를 꺼내
        // 직접 교환한다 — `auth/signIn.ts`.
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    }),
  )
}
