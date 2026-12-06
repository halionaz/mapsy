import { authKeys } from '@mapsy/core/auth'
import { isSupabaseConfigured } from '@mapsy/core/supabase'
import { deliverCallback } from '@/auth/callbackInbox'
import { planIncomingLink } from '@/auth/decisions'
import { isAuthCallbackUrl } from '@/auth/parseAuthCallback'
import { queryClient } from '@/lib/queryClient'
import { takeSharedProductUrl, tellShareBlocked } from '@/product-import/incomingShare'
import { importPath, isShareUrl } from '@/product-import/shareLink'

/**
 * 라우터가 딥링크를 화면으로 열기 전에 거른다. 무엇을 열지는 `planIncomingLink`.
 *
 * 시스템 브라우저가 로그인 뒤 여는 `mapsy://auth-callback?code=…`는 화면으로 열지 않는다.
 * Android에서는 이 URL이 딥링크로도 앱에 들어와, 그대로 두면 라우터가 없는 경로로 가 "찾을 수
 * 없음" 화면을 띄운다. 코드는 `callbackInbox`에 넘긴다 — 시트가 기다리는 중이면 시트의 것이라
 * 버려지고, 아니면(앱이 새로 켜졌거나 시트가 먼저 끝났으면) 받아 두었다가 교환한다. 실행 중이면
 * 지금 화면에 머물고, 새로 켜졌다면 홈으로 — 세션이 생기면 게이트가 옷장으로 옮긴다.
 *
 * 기본 내보내기가 없는 파일이라 라우트가 아니다.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (isAuthCallbackUrl(path)) {
    deliverCallback(path)
    return initial ? '/' : null
  }
  // 다른 앱의 공유 시트로 받은 링크 — 링크 화면으로. 링크가 없는 글을 공유했어도 링크 화면이
  // "찾지 못했어요"를 보여준다. 공유 확장은 늘 앱으로 넘어와서, 아무것도 안 열면 앱만 켜진다.
  if (isShareUrl(path)) {
    const target = importPath(takeSharedProductUrl())
    if (initial || canEnter()) return target
    tellShareBlocked()
    return null
  }
  return planIncomingLink(path, initial, canEnter())
}

/**
 * 루트 레이아웃의 게이트(`Stack.Protected`)와 같은 판단을 캐시에서 동기로 — 세션이 있거나
 * 미리보기 모드. 아직 읽는 중(`loading`)이나 `offline`도 못 들어간다고 본다.
 */
function canEnter(): boolean {
  return !isSupabaseConfigured() || queryClient.getQueryData(authKeys.session()) != null
}
