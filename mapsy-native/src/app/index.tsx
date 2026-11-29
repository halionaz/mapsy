import { useEffect, useMemo, useState } from 'react'
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { router, Stack } from 'expo-router'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import {
  groupSections,
  useDiscardUpload,
  usePendingUploads,
  useRetryUpload,
  useWardrobe,
} from '@mapsy/core/item'
import { errorMessage, useToday } from '@mapsy/core/lib'
import { isSupabaseConfigured } from '@mapsy/core/supabase'
import { applyFilters, EMPTY_FILTERS } from '@mapsy/core/wardrobe-filter'
import { attachWears, useWears } from '@mapsy/core/wear'
import { useKnownWears, useWearSelection, type WearSubmitOutcome } from '@mapsy/core/wear-log'
import { useSignOut } from '@/auth/signIn'
import { subscribeAppResume } from '@/lib/appResume'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { PreviewNotice } from '@/ui/PreviewNotice'
import { WardrobeGrid } from '@/wardrobe/WardrobeGrid'
import { WardrobeDock } from '@/wardrobe/WardrobeDock'

/** 이 화면이 될 수 있는 넷. 검색·필터가 오면 웹처럼 `noMatches`가 붙는다. */
type ScreenState = 'loading' | 'failed' | 'empty' | 'grid'

/**
 * 내 옷장 — 홈 화면 (PRD §6.1). 웹의 `pages/wardrobe`에서 검색·필터만 빼고 옮겼다.
 *
 * 검색·칩·필터 시트는 다음 브랜치다. 그래도 목록은 웹과 같은 길로 짓는다 —
 * 착용 이력을 붙이고(`attachWears`), 기본 필터로 거르고 정렬한 뒤(`applyFilters` —
 * 보유한 옷만, 최근 등록순), 카테고리 구획으로 나눈다(`groupSections`). 필터가 오면 이
 * 자리에 값 하나가 들어갈 뿐이다.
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

  const entries = useMemo(() => attachWears(data ?? [], wears), [data, wears])
  const visible = useMemo(() => applyFilters(entries, EMPTY_FILTERS), [entries])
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
      : visible.length === 0 && pending.length === 0
        ? 'empty'
        : 'grid'

  // 무엇을 골랐고 낼 수 있는지는 웹과 같은 `useWearSelection`이 정한다. 이 화면이 답하는 것은
  // 고를 옷을 보여주고 있는지뿐이다.
  const wearLog = useWearSelection({ today, screenReady: view === 'grid' })
  // 미리보기 모드에는 올릴 곳이 없다.
  const register = isSupabaseConfigured() ? () => router.push('/items/new') : null
  const showDock = view === 'grid' && (register != null || wearLog.canRecord)
  const { canRecord, selecting, recordedIds, selectedIds } = wearLog
  const [dockHeight, setDockHeight] = useState(0)

  // 모드에 들어가고 나가는 것이 카드를 누르면 무엇이 되는지를 바꾸는데, 그것을 소리 내어 말하는
  // 것이 달리 없다.
  const isSelecting = selecting !== null
  useEffect(() => {
    if (isSelecting) AccessibilityInfo.announceForAccessibility('오늘 입은 옷을 고르는 중이에요.')
  }, [isSelecting])

  async function submitSelection() {
    const outcome = await wearLog.submit()
    if (outcome !== null) reportSubmit(outcome)
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerTitle: () => <WardrobeTitle ownedCount={visible.length} />,
          headerRight: isSupabaseConfigured() ? () => <SignOutButton /> : undefined,
        }}
      />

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
            error != null ? <Text style={styles.stale}>최신 목록을 불러오지 못했어요</Text> : null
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

/**
 * 로그아웃 — 웹에서는 설정 화면에 있는데, 설정이 아직 없어 헤더에 둔다.
 *
 * 확인을 묻는 것은 웹과 같은 이유다. 되돌리는 길이 브라우저를 다시 거치는 로그인이다.
 */
function SignOutButton() {
  const signOut = useSignOut()

  function confirm() {
    Alert.alert('로그아웃할까요?', '이 기기에 받아 둔 사진도 함께 지워져요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '로그아웃',
        style: 'destructive',
        onPress: () =>
          signOut.mutate(undefined, {
            onError: (e) =>
              Alert.alert('로그아웃하지 못했어요', errorMessage(e, '잠시 후 다시 시도해주세요.')),
          }),
      },
    ])
  }

  return (
    <Pressable
      accessibilityRole="button"
      disabled={signOut.isPending}
      onPress={confirm}
      hitSlop={8}
    >
      <Text style={styles.headerAction}>로그아웃</Text>
    </Pressable>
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
  emptyScroll: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  loading: {
    paddingVertical: theme.space(16),
    alignItems: 'center',
  },
}))
