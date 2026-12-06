import { deleteAccount as deleteAccountOnServer } from '@mapsy/core/auth'
import { getSupabase } from '@mapsy/core/supabase'
import { clearPhotoCache } from '@/shared/api/photoCache'

/**
 * Google OAuth 왕복을 시작한다 — PRD §3.
 *
 * 세션이 생겼을 때가 아니라 브라우저가 Google로 넘겨졌을 때 resolve한다. 리다이렉트는
 * `redirectTo`로 돌아오고 세션을 집어 드는 것은 `onAuthStateChange`다. 그래서 호출부가
 * 알릴 수 있는 실패는 *떠나지 못한 것*뿐, 로그인 실패가 아니다.
 */
export async function signInWithGoogle(): Promise<void> {
  const { error } = await getSupabase().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  })
  if (error) throw error
}

/**
 * 세션을 끝낸다 — PRD §6.4.
 *
 * 여기서 이동하지 않는다. 세션이 사라지는 것을 `onAuthStateChange`가 보고, `AppLayout`이
 * 게이트로 다시 그려지며, 인증되지 않은 모든 방문이 처리되는 그 자리에서 /login으로 간다.
 * 옆에 `navigate`를 두면 같은 사건에 길이 둘이 되고, 로그아웃이 실패하는 첫 순간 둘이
 * 어긋난다.
 *
 * 사진 캐시는 세션이 실제로 끝난 뒤에만 비운다. 실패한 로그아웃은 아직 그 사람의 세션이고,
 * 남의 것도 아닌 사진을 지울 이유가 없다.
 */
export async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut()
  if (error) throw error
  await clearPhotoCache()
}

/**
 * 계정을 지운다 — 무엇이 지워지는지는 core의 `deleteAccount`. 로그아웃과 같이, 세션이 끝난 뒤에만
 * 이 기기의 사진 캐시를 비운다.
 */
export async function deleteAccount(): Promise<void> {
  await deleteAccountOnServer()
  await clearPhotoCache()
}
