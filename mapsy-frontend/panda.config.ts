import { defineConfig } from '@pandacss/dev'

import {
  palette,
  radii,
  semanticColors,
  textStyles,
  type SchemeColor,
  type TextStyle,
} from '@mapsy/core/tokens'

export default defineConfig({
  preflight: true,
  include: ['./src/**/*.{js,jsx,ts,tsx}'],
  exclude: [],
  outdir: 'styled-system',
  jsxFramework: 'react',

  // mapsy는 OS 설정을 따르고 수동 토글을 일부러 두지 않으므로(PRD §9), `_dark`를
  // Panda 기본의 클래스 셀렉터에서 미디어 쿼리로 옮긴다. 아래 시맨틱 토큰이 전부 그것을
  // 물려받고, 어떤 컴포넌트도 자기 테마 분기를 갖지 않는다.
  //
  // 팔레트는 라이트를 뒤집은 것이 아니라 다크를 먼저 설계했다 — 옷 사진으로 가득한
  // 화면이고, 검정에 가까운 페이지라야 옷이 유일하게 빛나는 것이 된다.
  conditions: {
    extend: {
      dark: '@media (prefers-color-scheme: dark)',
    },
  },

  theme: {
    extend: {
      keyframes: {
        // 사진을 받거나 디코드하는 동안 스켈레톤이 숨쉰다. 불투명도만 — 자리표시자로
        // 가득한 격자에서 색이나 그라데이션 위치를 움직이면, 폰이 이미 이미지 디코딩으로
        // 바쁜 바로 그 프레임에 페인트 비용이 든다.
        skeletonPulse: {
          '0%, 100%': { opacity: 0.35 },
          '50%': { opacity: 0.14 },
        },
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        fadeOut: {
          from: { opacity: '1' },
          to: { opacity: '0' },
        },
        // 바텀시트. 자기 높이의 퍼센트로 옮기므로, 시트가 칩 넷을 담든 필터 전체를
        // 담든 거리가 맞는다.
        slideUp: {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'translateY(0)' },
        },
        /**
         * 시트가 지금 있는 자리에서 떠나는 것.
         *
         * Ark의 drawer가 스와이프 매 프레임마다 `--drawer-translate-y`를 콘텐츠에
         * 쓰므로, 키프레임을 거기서 시작하면 절반쯤 내려간 시트가 절반에서 이어간다.
         * 고정된 `from: translateY(0)`은 시트를 맨 위로 되튕긴 뒤 퇴장을 재생한다 —
         * 이 애니메이션이 존재하는 이유인 바로 그 제스처에서 튀는 것이다.
         *
         * 대체값은 끌린 적 없이 쉬는 자리에서 시작하는 나머지 경로(백드롭, Esc,
         * 결과 보기)를 덮는다.
         */
        drawerOut: {
          from: { transform: 'translate3d(0, var(--drawer-translate-y, 0px), 0)' },
          to: { transform: 'translate3d(0, 100%, 0)' },
        },
        // 가운데 다이얼로그는 미끄러지지 않고 조금 작은 크기에서 자란다 — 확인 상자에는
        // 나올 가장자리가 없다.
        popIn: {
          from: { opacity: '0', transform: 'scale(0.96)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        popOut: {
          from: { opacity: '1', transform: 'scale(1)' },
          to: { opacity: '0', transform: 'scale(0.96)' },
        },
        spin: {
          to: { transform: 'rotate(360deg)' },
        },
      },

      tokens: {
        fonts: {
          body: {
            value:
              "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', Pretendard, system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif",
          },
        },

        sizes: {
          // 모든 화면이 배치되는 폰 폭 컬럼. 화면마다가 아니라 여기 있어야 앱이 두
          // 가지 폭을 갖지 않는다.
          app: { value: '480px' },
          // 넓은 화면에서 폼 컨트롤 하나가 가질 편한 최대 폭.
          field: { value: '320px' },
          swatchSm: { value: '10px' },
          swatchMd: { value: '16px' },
          // 44px는 iOS HIG가 컨트롤이라 부르는 가장 작은 것이고, 엄지가 스스로 찾아야
          // 하는 것의 크기다. 앱 전체가 넘는 선은 아니다 — 칩은 일부러 36px이고 44px
          // 밴드를 감싸는 레일에서 받는다. 이 토큰을 부르는 것들의 바닥값이다.
          tap: { value: '44px' },
        },

        radii: toRadii(radii),

        durations: {
          // 칩 탭에서 즉각으로 느껴질 만큼 짧고, 깜빡임이 아니라 전환으로 읽힐 만큼 길게.
          fast: { value: '120ms' },
          normal: { value: '200ms' },
          slow: { value: '280ms' },
        },

        easings: {
          // 빠르게 출발해 길게 가라앉는다. 시트가 선형 슬라이드가 아니라 물체로 읽히게
          // 하는 것이고, 앱의 모든 감속이 타는 하나의 곡선이다.
          out: { value: 'cubic-bezier(0.16, 1, 0.3, 1)' },
          inOut: { value: 'cubic-bezier(0.65, 0, 0.35, 1)' },
        },

        animations: {
          fadeIn: { value: 'fadeIn {durations.normal} {easings.out}' },
          fadeOut: { value: 'fadeOut {durations.fast} {easings.out}' },
          sheetIn: { value: 'slideUp {durations.slow} {easings.out}' },
          sheetOut: { value: 'drawerOut {durations.normal} {easings.inOut}' },
          dialogIn: { value: 'popIn {durations.normal} {easings.out}' },
          dialogOut: { value: 'popOut {durations.fast} {easings.inOut}' },
          spin: { value: 'spin 0.8s linear infinite' },
        },

        zIndex: {
          header: { value: 10 },
          fab: { value: 20 },
          overlay: { value: 40 },
        },

        // 원색 램프·옷 색상 스와치·사진 오버레이. 값과 그 근거는 `@mapsy/core/tokens`.
        colors: toColorTokens(palette),
      },

      // 컴포넌트가 부르는 모든 색. 값과 그 근거는 `@mapsy/core/tokens`에 있고, 네이티브의
      // 테마가 같은 데이터에서 지어진다.
      semanticTokens: {
        colors: toSemanticColors(semanticColors),

        shadows: {
          raised: {
            value: {
              base: '0 8px 24px rgba(12, 11, 10, 0.12)',
              _dark: '0 8px 28px rgba(0, 0, 0, 0.6)',
            },
          },
          // FAB. 임의의 사진 위에서도 읽혀야 한다.
          fab: {
            value: {
              base: '0 6px 20px rgba(238, 84, 23, 0.32)',
              _dark: '0 6px 24px rgba(0, 0, 0, 0.7)',
            },
          },
          sheet: {
            value: {
              base: '0 -8px 40px rgba(12, 11, 10, 0.16)',
              _dark: '0 -8px 40px rgba(0, 0, 0, 0.7)',
            },
          },
        },
      },

      // 타입 스케일 — 값과 그 근거는 `@mapsy/core/tokens`.
      textStyles: toTextStyles(textStyles),

      /**
       * 포커스 링, 한 번만 정의한다.
       *
       * 호출부마다 적어두면 그 수만큼 1px이나 다른 색이 될 기회가 생긴다. layerStyle이
       * 맞는 모양이다 — 자기 `_focusVisible` 조건을 싣고 다녀서, 적용은
       * `layerStyle: 'focusable'` 한 줄이면 끝난다.
       */
      layerStyles: {
        focusable: {
          value: {
            _focusVisible: {
              outline: '2px solid',
              outlineColor: 'accent.ring',
              outlineOffset: '2px',
            },
          },
        },
        // 같은 링을 요소 안쪽에 그린다. 스크롤되는 조상에게 잘리는 것들용 —
        // 사진 스트립의 타일, 레일의 칩.
        focusableInset: {
          value: {
            _focusVisible: {
              outline: '2px solid',
              outlineColor: 'accent.ring',
              outlineOffset: '-3px',
            },
          },
        },
      },
    },
  },

  globalCss: {
    ':root': {
      // index.html이 viewport-fit=cover라 레이아웃이 노치와 홈 인디케이터 아래까지
      // 닿는다. 화면 가장자리에 붙은 것이 스스로 패딩을 되돌릴 때만 안전하다 — 아니면
      // FAB가 홈 인디케이터 밑에 앉는다. 인셋을 평범한 커스텀 프로퍼티로(0px 대체값과
      // 함께) 노출하면 어떤 규칙이든 calc()로 조합할 수 있다.
      '--safe-t': 'env(safe-area-inset-top, 0px)',
      '--safe-b': 'env(safe-area-inset-bottom, 0px)',
    },
    html: {
      // 네이티브 컨트롤(스크롤바, 폼 위젯, 주소창)도 OS 스킴을 따르게 해서, 토큰
      // 둘레의 크롬이 그것들과 싸우지 않게 한다.
      colorScheme: 'light dark',
      // 앱은 폰 폭 컬럼이다. 넓은 창에서 그 뒤 페이지도 같은 색이라 컬럼이 흰 액자
      // 안에 놓이지 않는다.
      bg: 'bg',
    },
    'html, body, #root': {
      minHeight: '100dvh',
    },
    body: {
      bg: 'bg',
      color: 'fg',
      fontFamily: 'body',
      textStyle: 'body',
      WebkitFontSmoothing: 'antialiased',
      // 칩이나 카드를 누르면 그것이 일으키는 상태 변화로 보여야지, 뒤에서 회색 사각형이
      // 번쩍이는 것으로 보이면 안 된다.
      WebkitTapHighlightColor: 'transparent',
    },
    // Ark UI의 다이얼로그가 이 속성으로 스크롤을 잠근다. 규칙이 없으면 iOS에서 시트 뒤
    // 페이지가 끌기에 여전히 움직인다.
    'body[data-scroll-locked]': {
      overflow: 'hidden',
    },
  },
})

/*
 * `@mapsy/core/tokens`의 평범한 데이터를 Panda의 `{ value }` 모양으로 옮긴다. 단위가 붙는 곳이
 * 여기다 — core의 숫자는 단위가 없고, 네이티브는 같은 숫자를 포인트로 읽는다.
 *
 * 출력은 옮기기 전의 손으로 쓴 설정과 같다 — `styled-system/`과 빌드된 CSS를 바이트로 비교했다.
 * 그래서 키 순서를 그대로 두고, 스킴이 같은 색(`accent` 등)은 손으로 쓴 설정이 그랬듯
 * `{ base, _dark }`로 펴지 않고 값 하나로 남긴다.
 */

function mapValues<T, U>(record: Record<string, T>, map: (value: T) => U): Record<string, U> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, map(value)]))
}

function toColorTokens(groups: Record<string, Record<string, string>>) {
  return mapValues(groups, (group) => mapValues(group, (value) => ({ value })))
}

function toSemanticColors(groups: Record<string, Record<string, SchemeColor>>) {
  const ref = (path: string) => `{colors.${path}}`
  return mapValues(groups, (group) =>
    mapValues(group, (color) => ({
      value:
        typeof color === 'string' ? ref(color) : { base: ref(color.light), _dark: ref(color.dark) },
    })),
  )
}

function toRadii(record: Record<string, number>) {
  return mapValues(record, (px) => ({ value: `${px}px` }))
}

/** 글자 크기는 rem — 사용자가 키운 브라우저 기본 글자를 따라가도록. 16px이 1rem이다. */
function toTextStyles(record: Record<string, TextStyle>) {
  return mapValues(record, ({ fontSize, lineHeight, fontWeight, letterSpacing }) => ({
    value: {
      fontSize: `${fontSize / 16}rem`,
      lineHeight: String(lineHeight),
      fontWeight,
      ...(letterSpacing === undefined ? {} : { letterSpacing: `${letterSpacing}em` }),
    },
  }))
}
