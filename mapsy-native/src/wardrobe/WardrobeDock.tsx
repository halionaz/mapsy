import { useState } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StyleSheet } from 'react-native-unistyles'

import { formatMonthDay } from '@mapsy/core/lib'
import { Button } from '@/ui/Button'

interface WardrobeDockProps {
  /** 옷을 등록할 수 있는지 — 미리보기 모드에서는 못 한다. */
  onRegister: (() => void) | null
  /** 착용을 기록할 수 있는지(`useWearSelection`의 `canRecord`). 아니면 기록 버튼이 없다. */
  canRecord: boolean
  /** 고르는 중인 날. null이면 고르는 중이 아니다. */
  wornOn: string | null
  selectedCount: number
  /** 이 선택이 시작되기 전에 그날이 담고 있던 수. */
  recordedCount: number
  submitting: boolean
  onOpen: () => void
  onSubmit: () => void
  onCancel: () => void
  /**
   * 줄이 실제로 차지하는 높이(홈 인디케이터 여백 포함). 격자가 그만큼 아래를 비운다 — 글자 크기를
   * 키우면 줄도 높아져서, 고정값으로는 마지막 줄의 카드가 그 밑에 깔린다.
   */
  onHeightChange: (height: number) => void
}

/**
 * 옷장 아래에 떠 있는 줄 — 웹의 옷 등록 버튼, `WearFab`, `WearSelectionBar`(PRD §6.1, §6.5).
 *
 * ```
 * 평상시               [ ＋ 옷 등록 ]       [ ✓ 기록하기 ]  ← 기록이 있으면 `오늘 3벌`
 * 고르는 중   [ 8.15 (오늘) ] [  3벌 기록  ] [ ✕ ]
 * ```
 *
 * 등록은 정중앙, 기록은 오른쪽 끝. 둘은 같은 높이고 서열은 채움이 준다 — 등록은 강조색, 기록은
 * 떠 있는 면. 고르는 동안에는 등록이 빠진다. 이 모드의 목적이 아니고, 셋에 넷째까지는 폰 폭에
 * 들어가지 않는다.
 *
 * 위가 아니라 아래인 것은, 날짜와 취소 둘 다 스크롤하는 엄지가 찾는 것이기 때문이다.
 */
export function WardrobeDock({
  onRegister,
  canRecord,
  wornOn,
  selectedCount,
  recordedCount,
  submitting,
  onOpen,
  onSubmit,
  onCancel,
  onHeightChange,
}: WardrobeDockProps) {
  const insets = useSafeAreaInsets()
  // iOS의 홈 인디케이터 영역은 거의 빈자리라 그것만으로 여백이 된다. Android의 내비게이션 바에는 누르는
  // 버튼이 있을 수 있어 그 위로 띄운다.
  const bottomPadding = Platform.OS === 'ios' ? Math.max(insets.bottom, 12) : insets.bottom + 12
  const [recordWidth, setRecordWidth] = useState(0)

  return (
    <View
      // 줄 자체는 터치를 받지 않는다 — 버튼 사이의 빈자리 아래 카드가 눌려야 한다.
      pointerEvents="box-none"
      onLayout={(event) => onHeightChange(event.nativeEvent.layout.height)}
      style={[styles.dock, { paddingBottom: bottomPadding }]}
    >
      {wornOn === null ? (
        <View style={styles.row} pointerEvents="box-none">
          {/* 왼쪽에 기록 버튼과 같은 폭을 비운다 — 그래야 등록이 화면의 정말 가운데에 서고, 폭이 좁아도
              둘이 겹치지 않는다. 기록 버튼의 폭은 라벨(`오늘 3벌`)과 글자 크기에 따라 달라 잰다. */}
          <View style={{ width: canRecord ? recordWidth : 0 }} pointerEvents="none" />
          <View style={styles.center} pointerEvents="box-none">
            {onRegister != null && (
              <Button variant="solid" glyph="＋" label="옷 등록" onPress={onRegister} />
            )}
          </View>
          {canRecord && (
            <View onLayout={(event) => setRecordWidth(event.nativeEvent.layout.width)}>
              <Button
                variant="surface"
                glyph="✓"
                label={recordedCount > 0 ? `오늘 ${recordedCount}벌` : '기록하기'}
                accessibilityLabel={
                  recordedCount > 0
                    ? `오늘 ${recordedCount}벌 기록 고치기`
                    : '오늘 입은 옷 기록하기'
                }
                onPress={onOpen}
              />
            </View>
          )}
        </View>
      ) : (
        <SelectionBar
          wornOn={wornOn}
          selectedCount={selectedCount}
          recordedCount={recordedCount}
          submitting={submitting}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      )}
    </View>
  )
}

function SelectionBar({
  wornOn,
  selectedCount,
  recordedCount,
  submitting,
  onSubmit,
  onCancel,
}: Omit<WardrobeDockProps, 'wornOn' | 'onOpen' | 'onHeightChange' | 'onRegister' | 'canRecord'> & {
  wornOn: string
}) {
  /**
   * 아무것도 없이 제출하는 것은 두 가지 다른 일이고, 그중 하나만 실수다.
   *
   * 옷이 있던 날을 비우는 것은 진짜 편집이고("결국 그중 아무것도 안 입었다") DB 함수도
   * 빈 집합을 그래서 받는다. 원래 비어 있던 날에 제출을 누르는 것은 아무 일도 아니다.
   */
  const clearing = selectedCount === 0 && recordedCount > 0
  // 날짜는 컨트롤이 아니라 라벨이다 — 쓸 수 있는 날이 오늘뿐이라 옮겨갈 곳이 없다. 그래도
  // 실제 날짜를 싣는다. `오늘`만으로는 자정 전부터 열려 있었을 화면에서 확인할 수 없다.
  const day = `${formatMonthDay(wornOn) ?? wornOn} (오늘)`

  return (
    <View style={styles.bar}>
      {/* 큰 글자에서 먼저 줄어드는 쪽이다. 줄어들지 않으면 제출이 사라지고 ✕가 화면 밖으로 밀린다 —
          아무것도 안 골랐을 때 모드에서 나가는 유일한 길이다. */}
      <Text numberOfLines={1} style={styles.dateLabel} accessibilityLabel={`${day} 입은 옷 고르기`}>
        {day}
      </Text>

      <Button
        variant="solid"
        glyph="✓"
        full
        loading={submitting}
        disabled={selectedCount === 0 && recordedCount === 0}
        label={
          selectedCount > 0
            ? `${selectedCount}벌 기록`
            : clearing
              ? '기록 지우기'
              : '옷을 골라주세요'
        }
        onPress={onSubmit}
      />

      {/* 아무것도 안 골랐을 때 제출이 잠기므로 이것이 모드에서 나가는 유일한 길이다. 라벨 붙은
          알약 셋은 폰 가로폭에 들어가지 않아 셋 중 유일하게 글리프만 쓴다. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="고르기 취소"
        onPress={onCancel}
        hitSlop={4}
        style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}
      >
        <Text style={styles.cancelGlyph}>✕</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 12,
    paddingHorizontal: theme.space(5),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space(2),
  },
  center: {
    flex: 1,
    alignItems: 'center',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space(2),
  },
  dateLabel: {
    ...theme.text.label,
    flexShrink: 1,
    color: theme.colors.fg.DEFAULT,
    paddingHorizontal: theme.space(3),
    paddingVertical: theme.space(3),
    borderRadius: theme.radii.field,
    overflow: 'hidden',
    backgroundColor: theme.colors.bg.elevated,
  },
  cancel: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.bg.elevated,
    borderWidth: 1,
    borderColor: theme.colors.border.strong,
  },
  pressed: {
    opacity: 0.6,
  },
  cancelGlyph: {
    fontSize: 16,
    color: theme.colors.fg.DEFAULT,
  },
}))
