/**
 * 디자인 토큰 — 웹(Panda)과 네이티브(Unistyles)가 함께 칠하는 값.
 *
 * 평범한 데이터만 둔다. 어느 쪽의 스타일 시스템도 import하지 않고, 각 앱이 이것으로 자기
 * 테마를 짓는다 — 웹은 `mapsy-frontend/panda.config.ts`, 네이티브는 `mapsy-native/src/theme`.
 * 값이 한 곳에 있어야 두 앱의 주황이 몇 도씩 어긋나지 않는다.
 *
 * 단위가 없는 숫자인 것은 두 플랫폼의 단위가 다르기 때문이다. 웹은 px·rem·em으로 바꾸고,
 * 네이티브는 포인트로 그대로 쓴다.
 *
 * **이 파일은 아무것도 import하지 않는다.** 웹의 `tsconfig.node.json`(nodenext 해석)이
 * panda.config.ts를 거쳐 이 파일을 검사하는데, 거기서는 확장자 없는 상대 import가 에러다.
 * 스와치가 `ColorId`와 짝이 맞는지는 옆의 테스트가 본다.
 *
 * 그림자·애니메이션·폰트 스택은 여기 없다 — CSS 문자열이라 웹에만 뜻이 있다.
 */

/**
 * 원색 램프. 컴포넌트는 이것을 직접 부르지 않고 아래 `semanticColors`를 거친다 — 예외는
 * 스킴과 무관해야 하는 `swatch`·`overlay`뿐이다.
 */
export const palette = {
  // 중립 램프 — UI 크롬이 쓸 수 있는 유일한 회색. 푸른 회색이 아니라 따뜻한
  // 쪽이다. 옷감 사진 아래 깔리는데, 차가운 회색은 베이지와 카멜을 전부 바래 보이게 한다.
  neutral: {
    0: '#FFFFFF',
    50: '#FAFAF9',
    100: '#F4F4F2',
    200: '#E7E5E2',
    300: '#D4D1CD',
    400: '#A8A39D',
    500: '#7A756F',
    600: '#57534E',
    700: '#3C3936',
    800: '#292725',
    850: '#201F1D',
    900: '#191817',
    950: '#0C0B0A',
  },

  // 브랜드 주황. 500이 포인트 색이고 두 스킴에서 같은 hex다 — OS 설정에 따라
  // 바뀌는 브랜드는 브랜드가 아니다.
  //
  // 도메인 데이터인 `swatch.orange`보다 일부러 붉다. 주황 옷의 점이 이 색으로
  // 칠한 카드 위에 앉는데, 몇 도 차이 나는 주황 둘은 렌더링 버그로 읽힌다.
  brand: {
    50: '#FFF3ED',
    100: '#FFE2D2',
    200: '#FFC4A6',
    300: '#FFA274',
    400: '#FF8348',
    500: '#FF6B2C',
    600: '#EE5417',
    700: '#C63D0F',
    800: '#9C300C',
    900: '#7A2708',
    // 어두운 페이지 위 14%의 주황. 알파가 아니라 평평한 hex라, 사진 위를 포함해
    // 어디서 쓰이든 똑같이 합성된다.
    tintDark: '#2E190F',
  },

  red: {
    50: '#FEF2F2',
    400: '#F87171',
    500: '#EF4444',
    600: '#DC2626',
    900: '#7F1D1D',
    tintDark: '#2A1414',
  },

  // ── 옷 색상 스와치 ───────────────────────────────────────────────
  // 테마 크롬이 아니라 도메인 데이터다. 옷에 붙일 수 있는 16색(PRD §5.3)이고,
  // 라이트와 다크에서 똑같이 그려져야 한다 — 베이지 자켓은 어느 스킴에서도
  // 베이지다. 그래서 일부러 `semanticColors` 바깥에 있고, 다크 값을 주면 안 된다.
  //
  // 키는 `@mapsy/core/config`의 `COLOR_IDS`와 같아야 한다(`tokens.test.ts`).
  //
  // `multi`는 여러 색이거나 패턴인 옷이다. 참인 색 하나가 없어 점은 그라데이션으로
  // 그려지고, 이 값은 평평한 대체값일 뿐이다.
  swatch: {
    black: '#1A1A1A',
    white: '#FFFFFF',
    gray: '#9CA3AF',
    beige: '#E3D5BD',
    brown: '#8B5E3C',
    navy: '#1E3A5F',
    blue: '#2563EB',
    sky: '#7DD3FC',
    green: '#16A34A',
    khaki: '#7C7A52',
    yellow: '#FACC15',
    orange: '#F97316',
    red: '#DC2626',
    pink: '#F9A8D4',
    purple: '#7C3AED',
    multi: '#A3A3A3',
  },

  // ── 사진 오버레이 ────────────────────────────────────────────────
  // 사진 위에 놓이는 크롬 — 전체 화면 뷰어, 업로드 중인 썸네일의 스크림, 히어로
  // 이미지 아래 그라데이션. 위 스와치와 마찬가지로 일부러 `semanticColors`
  // 바깥이다. 사진 뷰어는 어느 스킴에서도 어둡다. 사진이 아닌 것을 전부 비키게
  // 하는 것이 요점이기 때문이다.
  overlay: {
    DEFAULT: 'rgba(8, 7, 7, 0.96)',
    scrim: 'rgba(8, 7, 7, 0.45)',
    // 모달 뒤. 타일 하나를 틴트하는 것이 아니라 화면 전체를 밀어내야 해서
    // 썸네일 스크림보다 무겁다.
    backdrop: 'rgba(6, 5, 5, 0.72)',
    fg: '#FAFAF9',
  },
} as const

type Palette = typeof palette

/** `palette`의 한 칸을 가리키는 `'neutral.950'` 꼴의 경로. 오타는 컴파일이 막는다. */
export type PaletteRef = {
  [Group in keyof Palette]: `${Group}.${keyof Palette[Group] & (string | number)}`
}[keyof Palette]

/** 두 스킴에서 같은 칸이거나, 스킴마다 다른 칸. */
export type SchemeColor = PaletteRef | { light: PaletteRef; dark: PaletteRef }

/**
 * 컴포넌트가 부르는 모든 색. 여기서 나와야 다크 모드가 호출부마다 다시 파생되지 않고 한
 * 번만 정의된다.
 *
 * 팔레트는 라이트를 뒤집은 것이 아니라 다크를 먼저 설계했다 — 옷 사진으로 가득한
 * 화면이고, 검정에 가까운 페이지라야 옷이 유일하게 빛나는 것이 된다.
 *
 * 값이 hex가 아니라 팔레트 경로인 것은 웹이 CSS 변수 참조(`{colors.neutral.0}`)로 내보내기
 * 때문이다. `DEFAULT`는 Panda의 규약이다 — 웹에서 `color: 'fg'`가 그것을 부른다.
 */
export const semanticColors = {
  bg: {
    // 페이지. 순수한 검정이 아니라 검정에 가까운 색이다. 순수한 검정은 OLED에서
    // 잘리고, 그 위에 뜬 면이 회색으로 보이지 않고 밝아질 여지를 남기지 않는다.
    DEFAULT: { light: 'neutral.0', dark: 'neutral.950' },
    // 파여 들어간 면 — 검색 필드, 텍스트 입력, 컨트롤이 *위*가 아니라 *안*에
    // 앉는 우물.
    subtle: { light: 'neutral.100', dark: 'neutral.900' },
    // 카드·바텀시트·다이얼로그 — 페이지 평면 위에 뜬 것. 두 스킴에서 `bg`로부터
    // 대비 한 칸씩, 서로 반대 방향으로 떨어져 있어 "떠 있음"이 늘 "밝음"이 아니라
    // "페이지에서 멀어짐"을 뜻한다.
    elevated: { light: 'neutral.50', dark: 'neutral.900' },
    // 떠 있는 면이 포인터 아래에서 되는 것.
    elevatedHover: { light: 'neutral.100', dark: 'neutral.800' },
  },

  fg: {
    // 다크에서 순수한 흰색인 것은 의도다 — 화면에서 흐려 보이지 않고 인쇄된
    // 것처럼 보여야 하는 유일한 것이다.
    DEFAULT: { light: 'neutral.900', dark: 'neutral.0' },
    muted: { light: 'neutral.600', dark: 'neutral.400' },
    subtle: { light: 'neutral.400', dark: 'neutral.500' },
    // 반전된 채움 위에 그려지는 글자(보조 버튼).
    inverted: { light: 'neutral.0', dark: 'neutral.950' },
  },

  border: {
    DEFAULT: { light: 'neutral.200', dark: 'neutral.800' },
    subtle: { light: 'neutral.100', dark: 'neutral.850' },
    // 보이라고 있는 테두리 — 선택되지 않은 칩의 외곽선.
    strong: { light: 'neutral.300', dark: 'neutral.700' },
  },

  accent: {
    // 채움. 두 스킴에서 같다.
    DEFAULT: 'brand.500',
    hover: { light: 'brand.600', dark: 'brand.400' },
    // 강조색 채움 위에 앉는 글자·아이콘 색.
    //
    // 테마를 따르지 않고 *두 스킴 모두* 검정에 가깝다. 강조색 위의 흰색은 어느
    // 크기에서도 대비를 통과하지 못한다.
    fg: 'neutral.950',
    // 페이지 배경 위의 *글자*로서의 강조색. 채움 색은 흰 배경에서 대비가
    // 모자라므로 라이트에서는 어둡게, 다크에서는 밝게 민다.
    text: { light: 'brand.700', dark: 'brand.400' },
    // 틴트된 면. 지금 쓰는 곳은 미리보기 모드 배너뿐이다.
    subtle: { light: 'brand.50', dark: 'brand.tintDark' },
    // 포커스 링. 링을 그릴 수 있는 유일한 색이다.
    ring: 'brand.500',
  },

  danger: {
    DEFAULT: { light: 'red.600', dark: 'red.400' },
    fg: { light: 'neutral.0', dark: 'neutral.950' },
    subtle: { light: 'red.50', dark: 'red.tintDark' },
  },
} as const satisfies Record<string, Record<string, SchemeColor>>

/** 모서리, px. */
export const radii = {
  // 사진과 카드. 면으로 읽힐 만큼은 굽지만, 1:1 사진이 스티커로 보일 만큼은 아니게.
  card: 10,
  field: 12,
  // 바텀시트. 위쪽 가장자리만 둥글다.
  sheet: 20,
} as const

/** 한 단계의 글자. `fontSize`는 px, `lineHeight`는 배수, `letterSpacing`은 em. */
export interface TextStyle {
  fontSize: number
  lineHeight: number
  /** 문자열인 것은 CSS와 React Native가 둘 다 `'800'`을 받기 때문이다. */
  fontWeight: '400' | '500' | '600' | '700' | '800'
  letterSpacing?: number
}

/**
 * 타입 스케일.
 *
 * mapsy는 웹폰트를 싣지 않는다 — 스택은 OS가 시스템 산세리프라 부르는 것이고,
 * 노리는 기기에서는 이미 좋은 한글 서체다. 그래서 타이포그래피의 정체성이
 * 글자꼴이 아니라 스케일에서 나와야 한다 — 두꺼운 굵기, 큰 것에는 좁은 자간,
 * 그리고 다섯 크기에서 끊기.
 */
export const textStyles = {
  display: { fontSize: 32, lineHeight: 1.15, fontWeight: '800', letterSpacing: -0.035 },
  title: { fontSize: 24, lineHeight: 1.2, fontWeight: '800', letterSpacing: -0.025 },
  heading: { fontSize: 18, lineHeight: 1.3, fontWeight: '700', letterSpacing: -0.015 },
  subheading: { fontSize: 15, lineHeight: 1.35, fontWeight: '700', letterSpacing: -0.01 },
  body: { fontSize: 15, lineHeight: 1.55, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 1.5, fontWeight: '600' },
  // 컨트롤 — 칩, 버튼, 탭.
  label: { fontSize: 13, lineHeight: 1.3, fontWeight: '600' },
  caption: { fontSize: 12, lineHeight: 1.4, fontWeight: '500' },
  // 필드 캡션과 눈썹 텍스트. 자간이 12px 볼드 한글이 덩어리로 뭉치는 것을 막는다.
  eyebrow: { fontSize: 11, lineHeight: 1.35, fontWeight: '700', letterSpacing: 0.04 },
} as const satisfies Record<string, TextStyle>
