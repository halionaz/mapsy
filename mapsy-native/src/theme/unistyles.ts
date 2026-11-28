import { StyleSheet } from 'react-native-unistyles'

import {
  palette,
  radii,
  semanticColors,
  textStyles,
  type PaletteRef,
  type SchemeColor,
} from '@mapsy/core/tokens'

/**
 * Unistyles 테마 — 웹의 Panda 테마와 같은 `@mapsy/core/tokens`에서 짓는다.
 *
 * 앱의 진입점(`index.ts`)이 이 파일을 가장 먼저 import한다. `StyleSheet.configure`는 어떤
 * `StyleSheet.create`보다 먼저 돌아야 하고, Unistyles는 스타일시트를 담은 파일이 import되는
 * 순간 그것을 읽는다.
 *
 * 테마는 OS 설정을 따르고 수동 토글이 없다(PRD §9) — `adaptiveThemes`.
 */

type Scheme = 'light' | 'dark'

function resolve(ref: PaletteRef): string {
  const [group, key] = ref.split('.') as [keyof typeof palette, string]
  return (palette[group] as Record<string, string>)[key]
}

function pick(color: SchemeColor, scheme: Scheme): string {
  return resolve(typeof color === 'string' ? color : color[scheme])
}

type SemanticColors = {
  [Group in keyof typeof semanticColors]: { [Key in keyof (typeof semanticColors)[Group]]: string }
}

function colorsFor(scheme: Scheme): SemanticColors {
  return Object.fromEntries(
    Object.entries(semanticColors).map(([group, colors]) => [
      group,
      Object.fromEntries(
        Object.entries(colors).map(([key, color]) => [key, pick(color as SchemeColor, scheme)]),
      ),
    ]),
  ) as SemanticColors
}

/**
 * 웹의 textStyle과 같은 스케일을 포인트로. 웹은 배수·em으로 쓰는 것을 React Native는 절대값으로
 * 받는다 — 줄 높이와 자간을 글자 크기에 곱한다.
 */
const text = Object.fromEntries(
  Object.entries(textStyles).map(([name, style]) => [
    name,
    {
      fontSize: style.fontSize,
      lineHeight: Math.round(style.fontSize * style.lineHeight),
      fontWeight: style.fontWeight,
      letterSpacing: 'letterSpacing' in style ? style.fontSize * style.letterSpacing : 0,
    },
  ]),
) as {
  [Name in keyof typeof textStyles]: {
    fontSize: number
    lineHeight: number
    fontWeight: (typeof textStyles)[Name]['fontWeight']
    letterSpacing: number
  }
}

function themeFor(scheme: Scheme) {
  return {
    colors: {
      ...colorsFor(scheme),
      // 스킴과 무관한 두 묶음 — 옷의 색과 사진 위 크롬. 근거는 토큰 파일에.
      swatch: palette.swatch,
      overlay: palette.overlay,
    },
    radii,
    text,
    /** Panda의 기본 간격 눈금과 같다 — `space(2)`가 웹의 `gap: '2'`(8px)다. */
    space: (step: number) => step * 4,
  }
}

const themes = {
  light: themeFor('light'),
  dark: themeFor('dark'),
}

type AppThemes = typeof themes

declare module 'react-native-unistyles' {
  export interface UnistylesThemes extends AppThemes {}
}

StyleSheet.configure({
  themes,
  settings: { adaptiveThemes: true },
})
