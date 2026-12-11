import { useIsMutating } from '@tanstack/react-query'
import { FunctionsHttpError } from '@supabase/supabase-js'

import { usePendingUploads } from '../item'
import { getSupabase } from '../supabase'

/**
 * 이 사람의 계정을 지운다 — 계정, 옷, 사진, 착용 기록 전부, 되돌릴 수 없게(PRD §6.4).
 *
 * 지우는 것은 Edge Function `delete-account`다. 사진을 지우는 Storage API와 계정을 지우는 Admin API가
 * 둘 다 비밀 키를 요구해서 앱이 할 수 없다. 누구의 계정인지는 함수가 이 요청의 세션으로 정한다.
 *
 * 끝나면 이 기기의 세션을 지운다(`scope: 'local'`). auth-js는 그때도 서버에 로그아웃을 알리지만
 * 계정이 없어 돌아오는 거절은 무시하고 지운다. 이것이 `SIGNED_OUT`을 내고, 남은 캐시를 치우는 것은
 * 그 이벤트를 듣는 쪽이다 — 로그아웃과 같은 길이다.
 *
 * `appleAuthorizationCode`는 Apple ID가 이어진 계정을 iOS에서 지울 때 — 함수가 그 연결을 먼저 끊는다.
 *
 * 실패의 이유는 사람에게 보이지 않는다. 함수는 이유를 로그에만 남기고, 여기서 던지는 것은
 * 한국어 한 문장이다.
 */
export async function deleteAccount(appleAuthorizationCode?: string): Promise<void> {
  const supabase = getSupabase()
  const { error } = await supabase.functions.invoke('delete-account', {
    method: 'POST',
    body: appleAuthorizationCode ? { appleAuthorizationCode } : undefined,
  })
  if (error && !isGone(error)) {
    console.warn('계정 삭제 실패:', error)
    throw new Error('계정을 삭제하지 못했어요. 잠시 후 다시 시도해주세요.')
  }

  const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
  // 계정은 이미 없다. 세션이 남아도 다음 갱신이 거절되며 지워진다.
  if (signOutError) console.warn('삭제 뒤 로그아웃 실패:', signOutError.message)
}

/**
 * 함수가 "이 세션의 계정은 이미 없다"(410)고 답했는지 — 앞선 요청이 지웠는데 그 응답을 잃은 경우다.
 * 실패로 보면 다시 눌러도 같은 답이 와서, 세션이 갱신에 거절될 때까지 지운 계정의 빈 옷장에 갇힌다.
 */
function isGone(error: unknown): boolean {
  return (
    error instanceof FunctionsHttpError && (error.context as { status?: number }).status === 410
  )
}

/** 계정 삭제 뮤테이션의 키 — 화면을 떠났다 돌아와도 진행 중인 삭제가 보이도록 앱이 함께 쓴다. */
export const DELETE_ACCOUNT_KEY = ['account', 'delete'] as const

/** 로그아웃 뮤테이션의 키 — 두 앱의 로그아웃이 붙인다. 계정 삭제와 서로를 막는 데 쓴다. */
export const SIGN_OUT_KEY = ['account', 'signOut'] as const

/**
 * 지금은 계정을 지우면 안 되는지 — 사진을 올리거나 옷을 쓰는 중이다.
 *
 * 함수가 목록을 훑은 뒤에 착지한 업로드는 주인 없는 사진으로 남는다(Storage는 계정이 있는지 묻지 않고
 * JWT만 본다). 함수가 지운 뒤 한 번 더 훑지만, 그 뒤에 도착하는 것까지는 막지 못한다. 그래서
 * 보내기 전에 막는다. 계정 뮤테이션(삭제 자신과 로그아웃)은 세지 않는다 — 옷장에 쓰는 것이 아니다.
 */
export function useDeleteAccountBlocked(): boolean {
  const uploading = usePendingUploads().some((pending) => pending.state === 'uploading')
  const writing = useIsMutating({
    predicate: (mutation) => mutation.options.mutationKey?.[0] !== DELETE_ACCOUNT_KEY[0],
  })
  return uploading || writing > 0
}
