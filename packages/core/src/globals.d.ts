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
