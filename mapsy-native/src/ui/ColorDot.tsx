import { View } from 'react-native'
import { StyleSheet } from 'react-native-unistyles'

import type { ColorId } from '@mapsy/core/config'
import { palette } from '@mapsy/core/tokens'

/**
 * 옷의 색 점 — 웹의 `ColorSwatch`.
 *
 * 색은 테마가 아니라 토큰의 `swatch`에서 곧장 읽는다. 스킴과 무관한 도메인 데이터라서다.
 * `multi`는 웹이 원뿔 그라데이션으로 그리는데 여기는 평평한 대체값이다 — React Native에는
 * 그라데이션이 없고, 그것 하나로 의존성을 더할 일은 아직 아니다.
 */
export function ColorDot({ color, size = 'sm' }: { color: ColorId; size?: 'sm' | 'md' }) {
  return (
    <View
      style={[
        styles.dot,
        size === 'md' ? styles.md : styles.sm,
        { backgroundColor: palette.swatch[color] },
      ]}
    />
  )
}

const styles = StyleSheet.create((theme) => ({
  dot: {
    borderRadius: 999,
    // 흰 옷의 점이 흰 페이지에, 검은 옷의 점이 다크 페이지에 녹지 않도록. 웹과 같은 1 —
    // hairline(3x에서 0.33pt)은 다크 모드의 검은 점 테두리가 시뮬레이터에서 보이지 않았다.
    borderWidth: 1,
    borderColor: theme.colors.border.DEFAULT,
  },
  sm: { width: 10, height: 10 },
  md: { width: 16, height: 16 },
}))
