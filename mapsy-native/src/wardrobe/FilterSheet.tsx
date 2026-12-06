import { Modal, ScrollView, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { StyleSheet } from 'react-native-unistyles'

import { CLOTHING_COLORS, SEASONS, type ColorId, type SeasonId } from '@mapsy/core/config'
import {
  activeFilterCount,
  clearFilters,
  SORT_OPTIONS,
  type FilterOptions,
  type WardrobeFilters,
} from '@mapsy/core/wardrobe-filter'
import { Button } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { ChipGroup } from '@/ui/ChipGroup'
import { ColorDot } from '@/ui/ColorDot'

interface FilterSheetProps {
  open: boolean
  onClose: () => void
  filters: WardrobeFilters
  onChange: (filters: WardrobeFilters) => void
  /** 이 옷장에 실제로 있는 브랜드·사이즈·핏·태그 값. */
  options: FilterOptions
  /** 지금 필터에 걸리는 옷의 수. 푸터 버튼이 쓴다. */
  resultCount: number
}

/**
 * 필터 시트 — 웹의 `WardrobeFilterSheet`(PRD §6.1). 격자 위 카테고리 칩이 표현하지 못하는 축들.
 *
 * 적용 버튼이 없다. 고르는 즉시 반영되고, 주 버튼은 결과의 수를 말하며 닫기만 한다.
 *
 * 라우트가 아니라 `Modal`인 것은 필터가 옷장 화면의 상태라서다. 라우트로 띄우면 그 상태를 화면
 * 밖의 저장소로 꺼내야 하고, 로그아웃할 때 그것을 비우는 일이 하나 더 생긴다.
 */
export function FilterSheet({
  open,
  onClose,
  filters,
  onChange,
  options,
  resultCount,
}: FilterSheetProps) {
  const count = activeFilterCount(filters)

  return (
    <Modal
      visible={open}
      animationType="slide"
      // iOS에서는 아래로 끌어 닫는 카드, Android에서는 전체 화면.
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={onClose}
    >
      {/* 위 여백은 Android의 상태 표시줄 몫이다. iOS의 카드는 그 밑에서 시작해 0이 된다. */}
      {/* 배경은 `SafeAreaView`가 아니라 바깥 `View`에 — Unistyles가 테마 전환 때 갈아 끼우는 것은
          `react-native`의 컴포넌트뿐이다. 안쪽이 아니라 바깥인 것은 인셋 띠까지 칠해야 해서다.
          비면 그 아래 `Modal`의 기본 흰 바탕이 다크 모드에서 드러난다. */}
      <View style={styles.root}>
        <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
          <Text accessibilityRole="header" style={styles.title}>
            필터
          </Text>

          <ScrollView contentContainerStyle={styles.body}>
            {/* 정렬은 끌 수 있는 축이 아니라 다시 눌러도 풀리지 않는다 — `applyFilters`에는
              "정렬 없음"이 없다. */}
            <View style={styles.group}>
              <Text style={styles.label} accessibilityRole="header">
                정렬
              </Text>
              <View style={styles.chips}>
                {SORT_OPTIONS.map((option) => (
                  <Chip
                    key={option.id}
                    label={option.label}
                    on={filters.sort === option.id}
                    onPress={() => onChange({ ...filters, sort: option.id })}
                  />
                ))}
              </View>
            </View>

            <View style={styles.group}>
              <Text style={styles.label} accessibilityRole="header">
                즐겨찾기
              </Text>
              <View style={styles.chips}>
                <Chip
                  label="즐겨찾기만 보기"
                  on={filters.favoriteOnly}
                  onPress={() => onChange({ ...filters, favoriteOnly: !filters.favoriteOnly })}
                />
              </View>
            </View>

            <ChipGroup
              label="색상"
              options={CLOTHING_COLORS.map((color) => ({
                value: color.id,
                label: color.label,
                icon: <ColorDot color={color.id} />,
              }))}
              selected={filters.colors}
              onChange={(colors: ColorId[]) => onChange({ ...filters, colors })}
              multiple
            />

            <ChipGroup
              label="계절"
              options={SEASONS.map((season) => ({ value: season.id, label: season.label }))}
              selected={filters.seasons}
              onChange={(seasons: SeasonId[]) => onChange({ ...filters, seasons })}
              multiple
            />

            {/* 값이 없는 축은 빈 제목이 아니라 아무것도 그리지 않는다(`deriveFilterOptions`). */}
            {options.brands.length > 0 && (
              <ChipGroup
                label="브랜드"
                options={options.brands.map((brand) => ({ value: brand, label: brand }))}
                selected={filters.brands}
                onChange={(brands) => onChange({ ...filters, brands })}
                multiple
              />
            )}

            {options.sizes.length > 0 && (
              <ChipGroup
                label="사이즈"
                options={options.sizes.map((size) => ({ value: size, label: size }))}
                selected={filters.sizes}
                onChange={(sizes) => onChange({ ...filters, sizes })}
                multiple
              />
            )}

            {options.fits.length > 0 && (
              <ChipGroup
                label="핏"
                options={options.fits.map((fit) => ({ value: fit, label: fit }))}
                selected={filters.fits}
                onChange={(fits) => onChange({ ...filters, fits })}
                multiple
              />
            )}

            {options.tags.length > 0 && (
              <ChipGroup
                label="태그"
                options={options.tags.map((tag) => ({ value: tag, label: `#${tag}` }))}
                selected={filters.tags}
                onChange={(tags) => onChange({ ...filters, tags })}
                multiple
              />
            )}
          </ScrollView>

          <View style={styles.footer}>
            <Button
              label="초기화"
              onPress={() => onChange(clearFilters(filters))}
              disabled={count === 0}
            />
            <Button variant="solid" full label={`${resultCount}벌 보기`} onPress={onClose} />
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create((theme) => ({
  safeArea: {
    flex: 1,
  },
  root: {
    flex: 1,
    backgroundColor: theme.colors.bg.DEFAULT,
  },
  title: {
    ...theme.text.heading,
    color: theme.colors.fg.DEFAULT,
    textAlign: 'center',
    paddingTop: theme.space(5),
    paddingBottom: theme.space(3),
  },
  body: {
    gap: theme.space(6),
    paddingHorizontal: theme.space(5),
    paddingBottom: theme.space(6),
  },
  group: {
    gap: theme.space(2),
  },
  label: {
    ...theme.text.label,
    color: theme.colors.fg.DEFAULT,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.space(2),
  },
  footer: {
    flexDirection: 'row',
    gap: theme.space(2),
    paddingHorizontal: theme.space(5),
    paddingVertical: theme.space(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border.subtle,
  },
}))
