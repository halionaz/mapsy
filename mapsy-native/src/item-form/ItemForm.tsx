import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StyleSheet } from 'react-native-unistyles'

import {
  CATEGORY_GROUPS,
  CLOTHING_COLORS,
  fitPresetsFor,
  groupIdOf,
  hasFitField,
  MAX_COLORS_PER_ITEM,
  MAX_SEASONS_PER_ITEM,
  SEASONS,
  sizePresetsFor,
  type ColorId,
  type SeasonId,
  type SubcategoryId,
} from '@mapsy/core/config'
import {
  LIMITS,
  MAX_PHOTOS,
  optionalText,
  parsePrice,
  parseTags,
  priceProblem as findPriceProblem,
  samePhotoList,
  tagProblem as findTagProblem,
  type ItemDraft,
  type PhotoEntry,
} from '@mapsy/core/item'
import { parseDay } from '@mapsy/core/lib'
import { Button } from '@/ui/Button'
import { ChipGroup } from '@/ui/ChipGroup'
import type { StoredPhoto } from '@/ui/SquarePhoto'
import { TextField } from '@/ui/TextField'
import { PhotoPicker } from './PhotoPicker'

type Section = 'photos' | 'title' | 'category' | 'optional' | 'price' | 'date' | 'tags'
/** 선택 섹션 안의 칸 — y가 섹션 기준이다. */
const NESTED = new Set<Section>(['price', 'date', 'tags'])

export interface ItemFormValues extends ItemDraft {
  photos: PhotoEntry[]
  /** 사진 목록이 폼이 열릴 때와 다른지 — 편집이 사진을 다시 쓸지 정한다. */
  photosChanged: boolean
}

interface ItemFormProps {
  initial?: Partial<ItemFormValues>
  storedPhotos?: ReadonlyMap<string, StoredPhoto | null>
  /** 폼 맨 위, 사진 위에 — 등록의 "쇼핑몰 링크로 채우기". */
  header?: ReactNode
  submitLabel: string
  pending?: boolean
  /** 저장이 거절됐다. 폼은 서 있고, 고른 사진은 다시 폼의 것이다. */
  error?: string | null
  onSubmit: (values: ItemFormValues) => void
}

/**
 * 등록·편집 폼 — 웹의 `features/item-form/ui/ItemForm`(PRD §6.2).
 *
 * 필수(사진·이름·카테고리)만 채우면 낼 수 있고, 나머지는 접힌 섹션이다. 태그·가격을 읽는 법과
 * 막는 기준은 웹과 같은 core의 것이다(`parseTags`·`tagProblem` …).
 *
 * 문제는 내기 전에는 보이지 않는다 — 처음 여는 폼이 빨간 글씨로 시작하지 않게. 접힌 섹션에
 * 문제가 있으면 펼쳐서 보여준다. 숨긴 채로 버튼만 안 먹히면 이유를 찾을 수 없다.
 */
export function ItemForm({
  initial,
  storedPhotos,
  header,
  submitLabel,
  pending = false,
  error,
  onSubmit,
}: ItemFormProps) {
  const insets = useSafeAreaInsets()
  const [photos, setPhotos] = useState<PhotoEntry[]>(initial?.photos ?? [])
  const openedWith = useRef(initial?.photos ?? [])
  const [title, setTitle] = useState(initial?.title ?? '')
  const [categoryId, setCategoryId] = useState<SubcategoryId | null>(initial?.categoryId ?? null)
  const [colors, setColors] = useState<ColorId[]>(initial?.colors ?? [])
  const [seasons, setSeasons] = useState<SeasonId[]>(initial?.seasons ?? [])
  const [size, setSize] = useState(initial?.size ?? '')
  const [fit, setFit] = useState(initial?.fit ?? '')
  const [brand, setBrand] = useState(initial?.brand ?? '')
  const [price, setPrice] = useState(initial?.price != null ? String(initial.price) : '')
  const [purchasedAt, setPurchasedAt] = useState(initial?.purchasedAt ?? '')
  const [purchasePlace, setPurchasePlace] = useState(initial?.purchasePlace ?? '')
  const [tagText, setTagText] = useState((initial?.tags ?? []).join(', '))
  const [memo, setMemo] = useState(initial?.memo ?? '')
  const [showOptional, setShowOptional] = useState(() => hasOptionalValues(initial))
  const [touched, setTouched] = useState(false)
  const [preparing, setPreparing] = useState(false)
  // 막힌 제출에서 첫 문제로 스크롤하려고 구획의 위치를 잰다 — 카테고리 칩만 화면 두 장이라
  // 버튼 근처에서는 위쪽 문구가 보이지 않는다.
  const scroll = useRef<ScrollViewInstance>(null)
  // 위쪽 넷은 스크롤 내용의 바로 아래 자식이라 y가 곧 스크롤 위치다. 선택 섹션 안의 셋은 그 섹션
  // 기준이라 섹션의 y를 더한다 — 섹션 맨 위로 가면 아래쪽 칸의 문구가 오히려 화면 밖으로 밀린다.
  const layoutY = useRef<Record<Section, number>>({
    photos: 0,
    title: 0,
    category: 0,
    optional: 0,
    price: 0,
    date: 0,
    tags: 0,
  })
  // 방금 펼친 선택 섹션의 칸으로 가야 하면, 섹션이 실제로 배치될 때까지 미룬다.
  const pendingScroll = useRef<Section | null>(null)
  const scrollTo = (section: Section) => {
    const y = NESTED.has(section)
      ? layoutY.current.optional + layoutY.current[section]
      : layoutY.current[section]
    scroll.current?.scrollTo({ y: Math.max(0, y - 16), animated: true })
  }
  const measure = (key: Section) => (event: { nativeEvent: { layout: { y: number } } }) => {
    layoutY.current[key] = event.nativeEvent.layout.y
    // Fabric은 부모(섹션)의 onLayout을 칸보다 먼저 보낸다. 같은 묶음으로 처리되므로 한 프레임
    // 뒤(rAF)에는 칸 값도 들어와 있다 — rAF를 빼면 섹션 맨 위로 간다.
    if (key === 'optional' && pendingScroll.current) {
      const target = pendingScroll.current
      pendingScroll.current = null
      requestAnimationFrame(() => scrollTo(target))
    }
  }

  // 낸 사진은 받은 쪽의 것이다(등록은 업로드 대기열, 편집은 저장이 끝난 화면). 떠날 때 아직 여기
  // 있는 고른 사진은 버려진 것이라 임시 파일을 지운다. 거절된 저장은 사진을 돌려준다.
  const photosRef = useRef(photos)
  photosRef.current = photos
  const submitted = useRef(false)
  if (error) submitted.current = false
  useEffect(
    () => () => {
      if (submitted.current) return
      for (const entry of photosRef.current) {
        if (entry.kind === 'picked') entry.photo.release()
      }
    },
    [],
  )

  // 저장이 거절됐다. iOS VoiceOver는 `accessibilityLiveRegion`을 모른다 — 직접 읽어 준다.
  // Android는 아래 문구의 라이브 리전이 읽는다 — 둘 다 읽으면 두 번 듣는다.
  useEffect(() => {
    if (error && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(error)
  }, [error])

  const groupId = categoryId ? groupIdOf(categoryId) : undefined
  const sizeOptions = useMemo(
    () => sizePresetsFor(groupId).map((value) => ({ value, label: value })),
    [groupId],
  )
  const fitOptions = useMemo(
    () => fitPresetsFor(groupId).map((value) => ({ value, label: value })),
    [groupId],
  )

  const missingPhoto = photos.length === 0
  const missingTitle = title.trim().length === 0
  const missingCategory = categoryId === null
  const parsedPrice = parsePrice(price)
  const parsedTags = useMemo(() => parseTags(tagText), [tagText])
  const tagProblem = findTagProblem(parsedTags)
  const priceProblem = findPriceProblem(parsedPrice)
  const dateProblem =
    purchasedAt.trim() !== '' && parseDay(purchasedAt) === null
      ? '날짜는 2026-11-29처럼 적어주세요.'
      : null
  const hiddenProblems = [tagProblem, priceProblem, dateProblem].filter(Boolean)
  const invalid = missingPhoto || missingTitle || missingCategory || hiddenProblems.length > 0

  function submit() {
    setTouched(true)
    if (invalid || pending || preparing || !categoryId) {
      if (hiddenProblems.length > 0) setShowOptional(true)
      const first: readonly [Section, string] | null = missingPhoto
        ? ['photos', '사진을 한 장 이상 추가해주세요.']
        : missingTitle
          ? ['title', '이름을 입력해주세요.']
          : missingCategory
            ? ['category', '카테고리를 골라주세요.']
            : priceProblem
              ? ['price', priceProblem]
              : dateProblem
                ? ['date', dateProblem]
                : tagProblem
                  ? ['tags', tagProblem]
                  : null
      if (first) {
        if (NESTED.has(first[0]) && !showOptional) pendingScroll.current = first[0]
        else scrollTo(first[0])
        // iOS에는 라이브 리전이 없다 — 막힌 이유를 읽어 준다.
        AccessibilityInfo.announceForAccessibility(first[1])
      }
      return
    }
    submitted.current = true
    onSubmit({
      photos,
      photosChanged: !samePhotoList(openedWith.current, photos),
      title: title.trim(),
      categoryId,
      colors,
      seasons,
      size: optionalText(size),
      fit: fit || null,
      brand: optionalText(brand),
      price: parsedPrice,
      purchasedAt: optionalText(purchasedAt),
      purchasePlace: optionalText(purchasePlace),
      tags: parsedTags,
      memo: optionalText(memo),
    })
  }

  return (
    <ScrollView
      ref={scroll}
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
      // 홈 인디케이터 영역은 위 `paddingBottom`에 이미 들어 있다. iOS가 또 비우면 여백이 두 번이 된다.
      contentInsetAdjustmentBehavior="never"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {header}
      <View style={styles.section} onLayout={measure('photos')}>
        <View style={styles.labelRow}>
          <Text style={styles.label} accessibilityLabel="사진, 필수">
            사진<Text style={styles.required}> *</Text>
          </Text>
          <Text style={styles.hint}>
            최대 {MAX_PHOTOS}장 · 첫 번째가 대표 · 길게 눌러 순서 변경
          </Text>
        </View>
        <PhotoPicker
          photos={photos}
          onChange={setPhotos}
          onBusyChange={setPreparing}
          storedPhotos={storedPhotos}
        />
        {touched && missingPhoto && (
          <Text style={styles.error}>사진을 한 장 이상 추가해주세요.</Text>
        )}
      </View>

      <View onLayout={measure('title')}>
        <TextField
          label="이름"
          required
          hint="나중에 알아볼 수 있는 별명이면 충분해요"
          value={title}
          onChangeText={setTitle}
          maxLength={LIMITS.title}
          placeholder="예) 마산 플리스"
          error={touched && missingTitle ? '이름을 입력해주세요.' : null}
        />
      </View>

      <View style={styles.section} onLayout={measure('category')}>
        <Text style={styles.label} accessibilityLabel="카테고리, 필수">
          카테고리<Text style={styles.required}> *</Text>
        </Text>
        {CATEGORY_GROUPS.map((group) => (
          <ChipGroup
            key={group.id}
            label={group.label}
            options={group.subcategories.map((sub) => ({ value: sub.id, label: sub.label }))}
            selected={categoryId && groupIdOf(categoryId) === group.id ? [categoryId] : []}
            onChange={(next) => {
              // 다른 갈래의 사이즈·핏 프리셋은 이 옷에 맞지 않는다.
              setCategoryId(next[0] ?? null)
              setSize('')
              setFit('')
            }}
          />
        ))}
        {touched && missingCategory && <Text style={styles.error}>카테고리를 골라주세요.</Text>}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: showOptional }}
        onPress={() => setShowOptional((open) => !open)}
        style={({ pressed }) => [styles.disclosure, pressed && styles.pressed]}
      >
        <Text style={styles.disclosureLabel}>
          {showOptional ? '선택 항목 접기' : '선택 항목 더 쓰기'} {showOptional ? '▴' : '▾'}
        </Text>
      </Pressable>

      {showOptional && (
        <View style={styles.optional} onLayout={measure('optional')}>
          <ChipGroup
            label="색상"
            options={CLOTHING_COLORS.map((color) => ({ value: color.id, label: color.label }))}
            selected={colors}
            onChange={setColors}
            multiple
            max={MAX_COLORS_PER_ITEM}
          />
          <ChipGroup
            label="계절"
            options={SEASONS.map((season) => ({ value: season.id, label: season.label }))}
            selected={seasons}
            onChange={setSeasons}
            multiple
            max={MAX_SEASONS_PER_ITEM}
          />
          {sizeOptions.length > 0 && (
            <ChipGroup
              label="사이즈"
              options={sizeOptions}
              selected={size ? [size] : []}
              onChange={(next) => setSize(next[0] ?? '')}
            />
          )}
          <TextField
            label={sizeOptions.length > 0 ? '사이즈 직접 입력' : '사이즈'}
            value={size}
            onChangeText={setSize}
            maxLength={LIMITS.size}
          />
          {hasFitField(groupId) && (
            <ChipGroup
              label="핏"
              options={fitOptions}
              selected={fit ? [fit] : []}
              onChange={(next) => setFit(next[0] ?? '')}
            />
          )}
          <TextField
            label="브랜드"
            value={brand}
            onChangeText={setBrand}
            maxLength={LIMITS.brand}
          />
          <View onLayout={measure('price')}>
            <TextField
              label="가격"
              hint="원 단위"
              value={price}
              onChangeText={setPrice}
              keyboardType="number-pad"
              placeholder="220000"
              error={priceProblem}
            />
          </View>
          <View onLayout={measure('date')}>
            <TextField
              label="구매일"
              value={purchasedAt}
              onChangeText={setPurchasedAt}
              keyboardType="numbers-and-punctuation"
              placeholder="2026-11-29"
              error={dateProblem}
            />
          </View>
          <TextField
            label="구매처"
            value={purchasePlace}
            onChangeText={setPurchasePlace}
            maxLength={LIMITS.purchasePlace}
          />
          <View onLayout={measure('tags')}>
            <TextField
              label="태그"
              hint="쉼표로 구분"
              value={tagText}
              onChangeText={setTagText}
              placeholder="출근용, 러닝"
              error={tagProblem}
            />
          </View>
          <TextField
            label="메모"
            value={memo}
            onChangeText={setMemo}
            maxLength={LIMITS.memo}
            multiline
          />
        </View>
      )}

      {/* 버튼과 한 묶음 — 비어 있는 리전이 폼의 `gap` 한 칸을 차지하지 않게. */}
      <View>
        {/* 라이브 리전은 늘 붙어 있어야 한다 — Android는 새로 붙는 View 안의 글자가 아니라 이미 붙은
            리전의 내용이 바뀔 때 읽는다. 문구만 조건부다. `collapsable={false}`가 없으면 Fabric이
            이 View를 레이아웃용으로 보고 평탄화해 리전 자체가 사라진다. */}
        <View accessibilityLiveRegion="polite" collapsable={false}>
          {error != null && <Text style={[styles.error, styles.formError]}>{error}</Text>}
        </View>
        <Button
          variant="solid"
          label={preparing ? '사진을 준비하는 중' : submitLabel}
          loading={pending}
          disabled={preparing}
          onPress={submit}
        />
      </View>
    </ScrollView>
  )
}

function hasOptionalValues(initial: Partial<ItemFormValues> | undefined): boolean {
  if (!initial) return false
  return Boolean(
    initial.brand ||
    initial.size ||
    initial.fit ||
    initial.price != null ||
    initial.purchasedAt ||
    initial.purchasePlace ||
    initial.memo ||
    initial.colors?.length ||
    initial.seasons?.length ||
    initial.tags?.length,
  )
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg.DEFAULT,
  },
  content: {
    paddingHorizontal: theme.space(5),
    paddingTop: theme.space(4),
    gap: theme.space(6),
  },
  section: {
    gap: theme.space(3),
  },
  labelRow: {
    gap: theme.space(1),
  },
  label: {
    ...theme.text.label,
    color: theme.colors.fg.DEFAULT,
  },
  required: {
    color: theme.colors.danger.DEFAULT,
  },
  hint: {
    ...theme.text.caption,
    color: theme.colors.fg.subtle,
  },
  error: {
    ...theme.text.caption,
    color: theme.colors.danger.DEFAULT,
  },
  formError: {
    marginBottom: theme.space(3),
  },
  disclosure: {
    minHeight: 44,
    justifyContent: 'center',
  },
  disclosureLabel: {
    ...theme.text.label,
    color: theme.colors.fg.muted,
  },
  optional: {
    gap: theme.space(5),
  },
  pressed: {
    opacity: 0.6,
  },
}))
