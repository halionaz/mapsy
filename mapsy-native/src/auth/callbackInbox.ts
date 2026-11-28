import { parseAuthCallback, type AuthCallback } from './parseAuthCallback'

/**
 * 브라우저 시트가 받지 못한 로그인 콜백을 받아 두는 곳.
 *
 * 보통은 `openAuthSessionAsync`가 콜백 URL을 직접 받아 코드를 교환한다(`signIn.ts`). 그런데
 * Android에서는 시트가 기다리지 않는 때에도 콜백이 딥링크로 들어온다.
 *
 * - **앱이 새로 켜졌다.** 브라우저 탭이 열린 사이 시스템이 앱을 죽였고, 로그인을 마친 콜백이
 *   앱을 다시 켰다. 기다리던 시트는 이미 없다.
 * - **시트가 먼저 끝났다.** 로그인 도중 앱으로 돌아오면 시트는 `dismiss`로 끝나지만, 브라우저
 *   탭은 따로 남아(Android의 Custom Tab은 별도 태스크다) 나중에 거기서 로그인을 마칠 수 있다.
 *
 * 둘 다 교환은 된다. 검증자는 SQLite 위 `localStorage`에 남고, `flowId` 없이 부르면 auth-js가
 * 마지막으로 시작된 흐름의 것을 읽는다. 버리면 사용자는 방금 마친 로그인을 다시 해야 한다.
 *
 * 받는 자리(`app/+native-intent.tsx`)는 Supabase 클라이언트가 등록되기 전에 돌 수 있어서 여기서
 * 교환하지 않고, 세션을 듣는 쪽(`useExchangeDeliveredCallback`)이 꺼내 간다.
 */

export type ExchangeState = { exchanging: boolean; error: string | null }

let sheetWaiting = false
let delivered: AuthCallback | null = null
let state: ExchangeState = { exchanging: false, error: null }
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((listener) => listener())

/** 시트가 콜백을 기다리는 동안 켜 둔다 — 그동안 들어온 콜백은 시트의 것이다. */
export function setSheetWaiting(waiting: boolean): void {
  sheetWaiting = waiting
}

/** 딥링크로 들어온 콜백을 받는다. 시트가 기다리는 중이면 시트에 맡기고 `false`. */
export function deliverCallback(url: string): boolean {
  if (sheetWaiting) return false
  delivered = parseAuthCallback(url)
  emit()
  return true
}

/** 받아 둔 콜백을 꺼낸다. 한 번 꺼내면 비운다 — 같은 코드를 두 번 교환하지 않게. */
export function takeDelivered(): AuthCallback | null {
  const callback = delivered
  delivered = null
  return callback
}

export function setExchangeState(next: ExchangeState): void {
  state = next
  emit()
}

export function getExchangeState(): ExchangeState {
  return state
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
