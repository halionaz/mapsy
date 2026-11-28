/**
 * 옷 색상 팔레트 — PRD §5.3.
 *
 * 자유 입력이 아니라 16색 고정이다. 자유 입력은 "베이지 / 아이보리 / 크림 / 오트밀"을
 * 서로 무관한 네 값으로 만들고 색상 필터의 뜻을 지운다. 정확한 뉘앙스는 이름이나 메모의 몫.
 *
 * hex는 여기 없다 — 어휘가 아니라 칠하는 값이라 `../tokens`의 `palette.swatch`에 있고, 두
 * 앱의 테마가 거기서 짓는다. 두 목록의 짝은 `tokens.test.ts`가 본다.
 * 라벨이 배열이 아니라 `ColorId` 키의 `Record`인 것은, 라벨 없이 id만 추가하면 원시 id를
 * 그리는 UI가 아니라 컴파일 에러가 되게 하기 위해서다.
 */

export const COLOR_IDS = [
  'black',
  'white',
  'gray',
  'beige',
  'brown',
  'navy',
  'blue',
  'sky',
  'green',
  'khaki',
  'yellow',
  'orange',
  'red',
  'pink',
  'purple',
  'multi',
] as const

export type ColorId = (typeof COLOR_IDS)[number]

const COLOR_LABELS: Record<ColorId, string> = {
  black: '블랙',
  white: '화이트',
  gray: '그레이',
  beige: '베이지',
  brown: '브라운',
  navy: '네이비',
  blue: '블루',
  sky: '스카이',
  green: '그린',
  khaki: '카키',
  yellow: '옐로우',
  orange: '오렌지',
  red: '레드',
  pink: '핑크',
  purple: '퍼플',
  multi: '멀티/패턴',
}

export interface ClothingColor {
  id: ColorId
  label: string
}

/** 표시 순서는 COLOR_IDS를 따른다 — 어두운 무채색 먼저, 패턴이 마지막. */
export const CLOTHING_COLORS: ClothingColor[] = COLOR_IDS.map((id) => ({
  id,
  label: COLOR_LABELS[id],
}))

/** 옷 하나가 가질 수 있는 색상의 최대 개수. 첫 번째가 대표색이다. */
export const MAX_COLORS_PER_ITEM = 3

export function colorLabel(id: ColorId): string {
  return COLOR_LABELS[id]
}
