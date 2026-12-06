/**
 * 공유로 받은 글이나 붙여넣은 글에서 상품 링크를 꺼낸다. 쇼핑 앱은 링크만이 아니라
 * "[무신사] 상품명 https://…"처럼 앞뒤에 글을 붙여 보낸다. 링크가 여럿이면 첫 번째.
 *
 * 링크는 ASCII까지로 끊는다 — 링크 바로 뒤에 띄어쓰기 없이 한글이 붙어 오는 글이 있고, 실제
 * 주소의 한글은 퍼센트 인코딩돼 있다. 끝에 붙은 문장부호와 짝 없는 닫는 괄호는 뗀다.
 * 스킴 없이 붙여넣은 주소(`musinsa.com/products/1`)는 글 전체가 그것 하나일 때만 https로 읽는다.
 */
export function findProductUrl(text: string): string | null {
  const found = text.match(/https?:\/\/[!#-;=?-~]+/i)?.[0]
  const bare = text.trim()
  const candidate =
    (found && trimTrailing(found)) ??
    (/^[\w-]+(\.[\w-]+)+(?:[/?#][!#-;=?-~]*)?$/.test(bare) ? `https://${bare}` : null)
  // `URL`은 쓰지 않는다(`shops.ts`와 같은 이유). 호스트는 글자로 된 최상위 도메인이 붙은 이름이어야
  // 한다 — `localhost`, 숫자(`1.5`), 사용자 정보(`a@b`)가 붙은 주소는 상품 페이지가 아니다.
  return candidate && /^https?:\/\/([a-z\d-]+\.)+[a-z][a-z\d-]*(:\d+)?([/?#]|$)/i.test(candidate)
    ? candidate
    : null
}

/** `(https://…/p/1).` → `https://…/p/1`. `…/Foo_(bar)`의 괄호는 짝이 있어 남긴다. */
function trimTrailing(url: string): string {
  let end = url
  for (;;) {
    const unpaired = end.endsWith(')') && count(end, '(') < count(end, ')')
    if (!unpaired && !/[.,!?;:'\]}]$/.test(end)) return end
    end = end.slice(0, -1)
  }
}

function count(text: string, char: string): number {
  return text.split(char).length - 1
}
