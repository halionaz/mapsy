import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Keyboard,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { Link, router, Stack, useNavigation } from 'expo-router'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import { CATEGORY_GROUPS, groupIdOf, type CategoryGroupId } from '@mapsy/core/config'
import {
  groupSections,
  useDiscardUpload,
  usePendingUploads,
  useRetryUpload,
  useWardrobe,
} from '@mapsy/core/item'
import { errorMessage, useToday } from '@mapsy/core/lib'
import { isSupabaseConfigured } from '@mapsy/core/supabase'
import {
  applyFilters,
  appliedFilters,
  clearFilters,
  deriveFilterOptions,
  EMPTY_FILTERS,
  removeApplied,
  SORT_OPTIONS,
  type WardrobeFilters,
} from '@mapsy/core/wardrobe-filter'
import { attachWears, useWears } from '@mapsy/core/wear'
import { useKnownWears, useWearSelection, type WearSubmitOutcome } from '@mapsy/core/wear-log'
import { subscribeAppResume } from '@/lib/appResume'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { PreviewNotice } from '@/ui/PreviewNotice'
import { FilterSheet } from '@/wardrobe/FilterSheet'
import { WardrobeControls } from '@/wardrobe/WardrobeControls'
import { WardrobeDock } from '@/wardrobe/WardrobeDock'
import { WardrobeGrid } from '@/wardrobe/WardrobeGrid'

/** 이 화면이 될 수 있는 다섯 가지 — 웹의 `View`와 같다. */
type ScreenState = 'loading' | 'failed' | 'empty' | 'noMatches' | 'grid'

/**
 * 내 옷장 — 홈 화면 (PRD §6.1). 웹의 `pages/wardrobe`.
 *
 * 검색창·카테고리 칩·필터 시트가 각자 상태를 갖지 않고 `WardrobeFilters` 값 하나를 고친다.
 * 적용된 필터 줄이 그 전부를 한 번에 서술하고 하나씩 뺄 수 있어야 해서다. 목록은 착용 이력을
 * 붙이고(`attachWears`), 그 값으로 거르고 정렬한 뒤(`applyFilters`), 카테고리 구획으로
 * 나눈다(`groupSections`).
 */
export default function WardrobeScreen() {
  const { data, isLoading, isFetching, error, refetch } = useWardrobe()
  // 올라가는 중이거나 실패한 등록 — 쿼리 캐시 밖이라 갱신이 지우지 않는다(`pendingUploads.ts`).
  const pending = usePendingUploads()
  const retry = useRetryUpload()
  const discard = useDiscardUpload()
  const { refetch: refetchWears } = useWears()
  // 이 기기가 아는 옷의 착용 기록 — 왜 거르는지는 `useKnownWears`.
  const { wears } = useKnownWears()
  // 착용 기록도 함께 — 다른 기기에서 남긴 착용이 카드의 캡션에 바로 보이도록.
  // 스피너는 사용자가 당긴 동안만 — `isRefetching`은 앱이 앞으로 돌아올 때의 백그라운드 갱신에도
  // 켜지고, iOS의 RefreshControl은 그때 목록을 스피너 높이만큼 끌어내린다. 보고 있던 자리가 이유
  // 없이 내려간다.
  const [pulling, setPulling] = useState(false)
  const refresh = () => {
    setPulling(true)
    void Promise.all([refetch(), refetchWears()]).finally(() => setPulling(false))
  }
  const today = useToday(subscribeAppResume)

  const [filters, setFilters] = useState<WardrobeFilters>(EMPTY_FILTERS)
  const [sheetOpen, setSheetOpen] = useState(false)

  const entries = useMemo(() => attachWears(data ?? [], wears), [data, wears])
  const visible = useMemo(() => applyFilters(entries, filters), [entries, filters])
  // 검색과 칩 이전의 옷장. 칩과 시트의 선택지는 걸러진 결과가 아니라 여기서 읽는다 — 결과에서
  // 읽으면 한 글자 칠 때마다 잡고 있던 칩이 손가락 밑에서 사라진다.
  const inWardrobe = useMemo(
    () => entries.filter((entry) => entry.status === filters.status),
    [entries, filters.status],
  )
  const options = useMemo(() => deriveFilterOptions(inWardrobe), [inWardrobe])
  const applied = appliedFilters(filters)
  const ownedCount = entries.filter((entry) => entry.status === 'owned').length
  const activeGroup = filters.groupIds[0] ?? null
  // 처분한 옷만 남은 옷장은 빈 옷장이다. 그것을 `noMatches`로 그리면 풀어도 아무것도 바뀌지
  // 않는 "필터 모두 해제"를 내민다.
  const hasWardrobe = inWardrobe.length > 0 || pending.length > 0

  // 이 옷장에 있는 대분류만. 고른 것은 비어도 남는다 — 켜진 칩이 지금 보는 갈래를 말하는 유일한
  // 것이라, 사라지면 화면이 이유 없이 빈다.
  const railGroups = useMemo(() => {
    const present = new Set<CategoryGroupId>(inWardrobe.map((entry) => groupIdOf(entry.categoryId)))
    return CATEGORY_GROUPS.filter((group) => present.has(group.id) || group.id === activeGroup)
  }, [inWardrobe, activeGroup])

  const sections = useMemo(() => groupSections(visible), [visible])
  // 구획이 하나뿐이면 제목은 화면 위 타이틀이 이미 하는 말이다.
  const sectioned = sections.length > 1

  // "행이 있다"가 아니라 `data !== undefined`. 빈 옷장도 답이고, 나중의 갱신 실패가 그
  // 답을 도로 가져가지 않는다. `error`는 react-query가 `data` 대신이 아니라 함께 세운다.
  const answered = data !== undefined
  const view: ScreenState = isLoading
    ? 'loading'
    : error != null && !answered
      ? 'failed'
      : !hasWardrobe
        ? 'empty'
        : visible.length === 0 && pending.length === 0
          ? 'noMatches'
          : 'grid'
  // 옷을 보여주거나, 보여줄 수 있는데 조건이 다 가린 화면. 컨트롤과 아래 줄은 둘 다에 있다 —
  // 조건을 풀 자리가 사라지면 안 되고, 고르던 착용 기록이 검색 한 번에 닫히면 안 된다.
  const browsing = view === 'grid' || view === 'noMatches'

  // 무엇을 골랐고 낼 수 있는지는 웹과 같은 `useWearSelection`이 정한다. 이 화면이 답하는 것은
  // 고를 옷을 보여주고 있는지뿐이다.
  const wearLog = useWearSelection({ today, screenReady: browsing })
  // 미리보기 모드에는 올릴 곳이 없다.
  const register = isSupabaseConfigured() ? () => router.push('/items/new') : null
  const showDock = browsing && (register != null || wearLog.canRecord)
  const { canRecord, selecting, recordedIds, selectedIds } = wearLog
  const [dockHeight, setDockHeight] = useState(0)

  // 모드에 들어가고 나가는 것이 카드를 누르면 무엇이 되는지를 바꾸는데, 그것을 소리 내어 말하는
  // 것이 달리 없다.
  const isSelecting = selecting !== null
  useEffect(() => {
    if (isSelecting) AccessibilityInfo.announceForAccessibility('오늘 입은 옷을 고르는 중이에요.')
  }, [isSelecting])

  // 조건을 바꾸면 결과의 수를 읽어 준다 — 웹의 늘 마운트된 `role="status"`. 격자가 바뀌는 것은
  // 보는 사람에게만 보인다. 치는 동안 글자마다 끼어들지 않도록 멈춘 뒤에 한 번.
  //
  // 수가 아니라 조건의 변화에 건다. 수는 다른 화면의 처분·삭제나 업로드 완료로도 바뀌는데, 그때
  // 스택 아래에 깔린 이 화면이 말하면 그 화면의 알림을 끊는다.
  const navigation = useNavigation()
  const resultCount = browsing ? visible.length : null
  const announcedFilters = useRef(filters)
  useEffect(() => {
    if (resultCount === null || filters === announcedFilters.current) return
    const timer = setTimeout(() => {
      announcedFilters.current = filters
      // 멈추기 전에 카드를 눌러 떠났으면 말하지 않는다.
      if (navigation.isFocused()) AccessibilityInfo.announceForAccessibility(`옷 ${resultCount}벌`)
    }, 700)
    return () => clearTimeout(timer)
  }, [filters, resultCount, navigation])

  // 검색창의 키보드가 시트 위로 따라 올라오지 않게.
  function openSheet() {
    Keyboard.dismiss()
    setSheetOpen(true)
  }

  function setGroup(groupId: CategoryGroupId | null) {
    setFilters((current) => ({ ...current, groupIds: groupId ? [groupId] : [] }))
  }

  const sortLabel = SORT_OPTIONS.find((option) => option.id === filters.sort)?.label ?? ''
  // 구획은 카테고리 순서로 돌아가 정렬은 한 구획 안에서만 산다. 둘 다 말한다(웹과 같다).
  const orderLabel = sectioned ? `갈래별 · ${sortLabel}` : sortLabel

  async function submitSelection() {
    const outcome = await wearLog.submit()
    if (outcome !== null) reportSubmit(outcome)
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerTitle: () => <WardrobeTitle ownedCount={ownedCount} />,
          headerRight: () => <SettingsLink />,
        }}
      />

      {browsing && (
        <WardrobeControls
          query={filters.query}
          onQueryChange={(query) => setFilters((current) => ({ ...current, query }))}
          applied={applied}
          onOpenSheet={openSheet}
          onRemoveApplied={(entry) => setFilters((current) => removeApplied(current, entry))}
          railGroups={railGroups}
          activeGroup={activeGroup}
          onGroupChange={setGroup}
        />
      )}

      {view === 'grid' ? (
        <WardrobeGrid
          sections={sections}
          pending={pending}
          onRetry={retry}
          onDiscard={discard}
          sectioned={sectioned}
          today={today}
          refreshing={pulling}
          onRefresh={refresh}
          selectedIds={selectedIds}
          onToggleItem={wearLog.toggle}
          bottomInset={showDock ? dockHeight : 0}
          // 옷장 대신이 아니라 옷장 위에. 화면의 행은 진짜이고 몇 분 지났을 뿐이다.
          // 미리보기 안내는 여기 없다 — 미리보기 모드에는 그릴 행이 없어 격자에 닿지 않는다.
          header={
            <View>
              {error != null && <Text style={styles.stale}>최신 목록을 불러오지 못했어요</Text>}
              <View style={styles.listMeta}>
                <Text style={styles.listCount}>{visible.length}벌</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`정렬, ${orderLabel}`}
                  onPress={openSheet}
                  hitSlop={8}
                >
                  <Text style={styles.sortLabel}>{orderLabel} ▾</Text>
                </Pressable>
              </View>
            </View>
          }
        />
      ) : (
        <View style={styles.fill}>
          {!isSupabaseConfigured() && <PreviewNotice />}
          {view === 'loading' ? (
            <LoadingState />
          ) : view === 'failed' ? (
            <EmptyState
              tone="danger"
              title="옷장을 불러오지 못했어요"
              description={errorMessage(error)}
              action={
                // `isLoading`이 아니라 `isFetching` — 한 번 실패한 쿼리는 재시도 내내
                // `isLoading`이 false라, 누른 것이 먹혔는지 아무것도 말하지 않는다.
                <Button label="다시 시도" loading={isFetching} onPress={() => void refetch()} />
              }
            />
          ) : view === 'noMatches' ? (
            <ScrollView
              contentContainerStyle={[
                styles.emptyScroll,
                showDock && dockHeight > 0 && { paddingBottom: dockHeight },
              ]}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              refreshControl={<RefreshControl refreshing={pulling} onRefresh={refresh} />}
            >
              {error != null && <Text style={styles.stale}>최신 목록을 불러오지 못했어요</Text>}
              <EmptyState
                title="조건에 맞는 옷이 없어요"
                description="검색어를 줄이거나 필터를 풀어보세요."
                action={
                  // 시트의 초기화에 이 버튼만 볼 수 있는 둘(검색창과 카테고리 칩)을 더한다.
                  // 정렬은 남긴다 — 필터가 아니다.
                  <Button
                    label="필터 모두 해제"
                    onPress={() =>
                      setFilters((current) => ({
                        ...clearFilters(current),
                        query: '',
                        groupIds: [],
                      }))
                    }
                  />
                }
              />
            </ScrollView>
          ) : (
            // 당겨서 새로고침이 되는 빈 화면 — 웹에서 등록하고 돌아온 사람이 옷장의
            // `staleTime`(30분)을 기다리지 않게.
            // 미리보기 모드에는 당길 것이 없다 — `refetch()`는 꺼진 쿼리도 돌려서, 백엔드 없이
            // 당기면 "클라이언트가 등록되지 않음"이 화면에 뜬다.
            <ScrollView
              contentContainerStyle={styles.emptyScroll}
              refreshControl={
                isSupabaseConfigured() ? (
                  <RefreshControl refreshing={pulling} onRefresh={refresh} />
                ) : undefined
              }
            >
              {/* 격자와 같은 자리, 같은 말 — 당겼는데 실패하면 스피너만 멈춰 "등록이 안 됐나"로
                  읽힌다. */}
              {error != null && <Text style={styles.stale}>최신 목록을 불러오지 못했어요</Text>}
              <EmptyState
                title="아직 등록한 옷이 없어요"
                description="사진 찍고 이름만 붙이면 등록 끝. 나머지는 나중에 채워도 괜찮아요."
                action={
                  register ? (
                    <Button variant="solid" glyph="＋" label="첫 옷 등록하기" onPress={register} />
                  ) : undefined
                }
              />
            </ScrollView>
          )}
        </View>
      )}

      {showDock && (
        <WardrobeDock
          onRegister={register}
          canRecord={canRecord}
          wornOn={selecting?.wornOn ?? null}
          selectedCount={selectedIds?.size ?? 0}
          recordedCount={recordedIds.size}
          submitting={wearLog.submitting}
          onOpen={wearLog.start}
          onSubmit={() => void submitSelection()}
          onCancel={wearLog.cancel}
          onHeightChange={setDockHeight}
        />
      )}

      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        filters={filters}
        onChange={setFilters}
        options={options}
        resultCount={visible.length}
      />
    </View>
  )
}

/**
 * 제출이 어떻게 끝났는지 알린다. 성공은 바가 닫히고 버튼이 `오늘 N벌`이 되는 것으로 보이므로
 * 화면에는 더하지 않고 읽어 주기만 한다. 실패는 고른 것이 그대로 남은 화면 위에 알림창으로.
 */
function reportSubmit(outcome: WearSubmitOutcome) {
  switch (outcome.kind) {
    case 'saved':
      AccessibilityInfo.announceForAccessibility(
        outcome.count > 0
          ? `오늘 입은 옷 ${outcome.count}벌을 기록했어요.`
          : '오늘 기록을 지웠어요.',
      )
      return
    case 'stale':
      Alert.alert(
        '기록하지 못했어요',
        outcome.reloaded
          ? '옷장에 없는 옷이 섞여 있었어요. 그 옷을 빼고 목록을 새로 불러왔어요.'
          : '옷장을 새로 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해주세요.',
      )
      return
    case 'failed':
      Alert.alert('기록하지 못했어요', errorMessage(outcome.error, '잠시 후 다시 시도해주세요.'))
      return
  }
}

/** "내 옷장 41" — 보유한 옷의 수가 제목 옆에 붙는다(PRD §6.1). */
function WardrobeTitle({ ownedCount }: { ownedCount: number }) {
  return (
    <Text accessibilityRole="header" style={styles.title}>
      내 옷장<Text style={styles.titleCount}> {ownedCount}</Text>
    </Text>
  )
}

/** 설정 — 계정, 처분한 옷, 로그아웃(PRD §6.4). */
function SettingsLink() {
  return (
    <Link href="/settings" asChild>
      {/* 역할은 `Link`가 싣는다(링크) — 화면을 옮기는 것이 맞다. */}
      <Pressable hitSlop={8}>
        <Text style={styles.headerAction}>설정</Text>
      </Pressable>
    </Link>
  )
}

function LoadingState() {
  // 스피너는 색을 prop으로 받아 Unistyles가 갱신하지 못한다 — 테마를 읽는다.
  const { theme } = useUnistyles()
  return (
    <View style={styles.loading} accessible accessibilityLabel="옷장을 불러오는 중이에요.">
      <ActivityIndicator color={theme.colors.fg.muted} />
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg.DEFAULT,
  },
  fill: {
    flex: 1,
    paddingTop: theme.space(3),
  },
  title: {
    ...theme.text.heading,
    color: theme.colors.fg.DEFAULT,
  },
  titleCount: {
    color: theme.colors.fg.subtle,
  },
  headerAction: {
    ...theme.text.label,
    color: theme.colors.fg.muted,
  },
  stale: {
    ...theme.text.caption,
    color: theme.colors.fg.muted,
    paddingHorizontal: 6,
    paddingBottom: theme.space(3),
  },
  listMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingBottom: theme.space(2),
  },
  listCount: {
    ...theme.text.caption,
    color: theme.colors.fg.muted,
  },
  sortLabel: {
    ...theme.text.caption,
    color: theme.colors.fg.muted,
  },
  emptyScroll: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  loading: {
    paddingVertical: theme.space(16),
    alignItems: 'center',
  },
}))
