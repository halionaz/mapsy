import { getSupabase } from '../supabase'

/**
 * 이 사람의 계정을 지운다 — 계정, 옷, 사진, 착용 기록 전부, 되돌릴 수 없게(PRD §6.4).
 *
 * 지우는 것은 Edge Function `delete-account`다. 사진을 지우는 Storage API와 계정을 지우는 Admin API가
 * 둘 다 비밀 키를 요구해서 앱이 할 수 없다. 누구의 계정인지는 함수가 이 요청의 세션으로 정한다.
 *
 * 끝나면 이 기기의 세션을 지운다(`scope: 'local'`). 서버에는 이미 계정이 없어 서버에 묻는 로그아웃은
 * 닿을 곳이 없다. 이것이 `SIGNED_OUT`을 내고, 남은 캐시를 치우는 것은 그 이벤트를 듣는 쪽이다 —
 * 로그아웃과 같은 길이다.
 *
 * 실패의 이유는 사람에게 보이지 않는다. 함수는 이유를 로그에만 남기고, 여기서 던지는 것은
 * 한국어 한 문장이다.
 */
export async function deleteAccount(): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' })
  if (error) {
    console.warn('계정 삭제 실패:', error)
    throw new Error('계정을 삭제하지 못했어요. 잠시 후 다시 시도해주세요.')
  }

  const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
  // 계정은 이미 없다. 세션이 남아도 다음 갱신이 거절되며 지워진다.
  if (signOutError) console.warn('삭제 뒤 로그아웃 실패:', signOutError.message)
}
