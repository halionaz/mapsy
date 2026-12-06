/**
 * core가 쓰는, DOM이 아닌 전역. 브라우저·Hermes·Node 모두에 있다.
 *
 * `lib`에 DOM을 열면 `window`·`Blob`까지 따라와 웹에서만 도는 코드가 타입 검사를 통과한다.
 * 그래서 실제로 쓰는 멤버만 적는다. lib.dom과 같은 모양(`interface` + `declare var`)이라
 * DOM이 있는 프로그램에 함께 실려도 합쳐질 뿐 충돌하지 않는다.
 */

interface Console {
  warn(...data: unknown[]): void
}

declare var console: Console

/*
 * 타이머 — `useToday`의 자정 알람. 반환 타입을 `number`로 못 박지 않는 것은 Node의 것이
 * 객체를 돌려주기 때문이다. 호출부는 `ReturnType<typeof setTimeout>`으로만 받는다.
 */
declare function setTimeout(callback: () => void, ms: number): unknown
declare function clearTimeout(id: ReturnType<typeof setTimeout> | undefined): void

/** 상품 판단 요청을 멈추는 신호(`importProduct`). 부르는 쪽이 만들어 넘기기만 한다. */
interface AbortSignal {
  readonly aborted: boolean
}
