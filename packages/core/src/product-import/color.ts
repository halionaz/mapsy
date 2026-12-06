import type { ColorId } from '../config'

/**
 * 쇼핑몰의 색 이름 → 16색 팔레트. 이름 전체가 사전에 있을 때만 — "민트"처럼 팔레트 사이에
 * 있는 색과 "(16)Light Gray, (19)Black, …" 같은 목록은 채우지 않는다.
 *
 * 베이지·아이보리·크림·오트밀을 하나로 접는 것은 PRD §5의 결정이다.
 *
 * 객체가 아니라 Map인 것은 "constructor" 같은 이름이 Object.prototype의 것을 꺼내지 않게 하려는 것.
 */
const COLOR_WORDS = new Map<string, ColorId>(
  Object.entries<ColorId>({
    블랙: 'black',
    검정: 'black',
    black: 'black',
    화이트: 'white',
    흰색: 'white',
    오프화이트: 'white',
    white: 'white',
    offwhite: 'white',
    그레이: 'gray',
    회색: 'gray',
    차콜: 'gray',
    멜란지: 'gray',
    라이트그레이: 'gray',
    다크그레이: 'gray',
    gray: 'gray',
    grey: 'gray',
    charcoal: 'gray',
    lightgray: 'gray',
    darkgray: 'gray',
    베이지: 'beige',
    아이보리: 'beige',
    크림: 'beige',
    오트밀: 'beige',
    beige: 'beige',
    ivory: 'beige',
    cream: 'beige',
    oatmeal: 'beige',
    브라운: 'brown',
    갈색: 'brown',
    카멜: 'brown',
    brown: 'brown',
    camel: 'brown',
    네이비: 'navy',
    navy: 'navy',
    블루: 'blue',
    파랑: 'blue',
    blue: 'blue',
    스카이: 'sky',
    스카이블루: 'sky',
    하늘색: 'sky',
    라이트블루: 'sky',
    sky: 'sky',
    skyblue: 'sky',
    lightblue: 'sky',
    그린: 'green',
    초록: 'green',
    green: 'green',
    카키: 'khaki',
    올리브: 'khaki',
    khaki: 'khaki',
    olive: 'khaki',
    옐로우: 'yellow',
    노랑: 'yellow',
    yellow: 'yellow',
    오렌지: 'orange',
    orange: 'orange',
    레드: 'red',
    빨강: 'red',
    버건디: 'red',
    red: 'red',
    burgundy: 'red',
    핑크: 'pink',
    분홍: 'pink',
    pink: 'pink',
    퍼플: 'purple',
    보라: 'purple',
    라벤더: 'purple',
    purple: 'purple',
    lavender: 'purple',
    멀티: 'multi',
    multi: 'multi',
  }),
)

export function colorFromName(name: string): ColorId | null {
  return COLOR_WORDS.get(name.toLowerCase().replace(/[\s_-]/g, '')) ?? null
}
