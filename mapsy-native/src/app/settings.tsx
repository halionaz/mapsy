import { useMemo } from 'react'
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import { useSession } from '@mapsy/core/auth'
import { isSupabaseConfigured } from '@mapsy/core/supabase'
import { useWardrobe } from '@mapsy/core/item'
import { errorMessage, formatDayAgo, useToday } from '@mapsy/core/lib'
import { attachWears, useWears } from '@mapsy/core/wear'
import { useSignOut } from '@/auth/signIn'
import { subscribeAppResume } from '@/lib/appResume'
import { Button } from '@/ui/Button'
import { ItemCard } from '@/wardrobe/ItemCard'

/**
 * 설정 (PRD §6.4) — 웹의 `pages/settings`. 계정, 처분한 옷, 로그아웃.
 *
 * 처분한 옷이 따로 된 화면이 아니라 여기의 한 구획인 것은 웹과 같은 이유다. 이미 불러온 같은
 * 컬렉션에서 상태 하나만 다른 격자라, 화면을 따로 두면 옷장 화면의 사본이 된다.
 */
export default function SettingsScreen() {
  const session = useSession()
  const { data, error } = useWardrobe()
  const { data: wearData } = useWears()
  const today = useToday(subscribeAppResume)

  const email = session.status === 'authenticated' ? (session.session.user.email ?? null) : null
  const signedIn = session.status === 'authenticated'

  // 착용 이력을 붙인다. 이 화면에서는 카드의 줄이 그 옷을 놓아주기 전 마지막으로 입은 때로 읽힌다.
  // `undefined`는 옷장이 아직 답하지 않았다는 뜻이다. 미리보기 모드에서는 쿼리가 꺼져 영영 답하지
  // 않으므로, 기다리지 않고 빈 목록이 답이다.
  const disposed = useMemo(
    () =>
      data === undefined && isSupabaseConfigured()
        ? undefined
        : attachWears(
            (data ?? []).filter((item) => item.status === 'disposed'),
            wearData ?? [],
          ),
    [data, wearData],
  )

  return (
    <ScrollView contentContainerStyle={styles.page} contentInsetAdjustmentBehavior="automatic">
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          계정
        </Text>
        <View style={styles.card}>
          <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no">
            <Text style={styles.avatarLetter}>{(email ?? 'm').slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={styles.accountText}>
            <Text style={styles.email} numberOfLines={1}>
              {signedIn ? (email ?? '이메일 없음') : '미리보기 모드'}
            </Text>
            <Text style={styles.note}>
              {signedIn ? 'Google 계정으로 로그인됨' : 'Supabase 환경변수가 없어요'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          처분한 옷{disposed !== undefined && <Text style={styles.count}> {disposed.length}</Text>}
        </Text>

        {disposed === undefined ? (
          // 옷장이 아직 답하지 않았다. "아직 없어요"라고 하면 있는 옷을 없다고 말하게 된다.
          error != null ? (
            <Text style={styles.note}>{errorMessage(error, '처분한 옷을 불러오지 못했어요.')}</Text>
          ) : (
            <DisposedLoading />
          )
        ) : disposed.length === 0 ? (
          <Text style={styles.note}>처분한 옷이 아직 없어요.</Text>
        ) : (
          <View style={styles.grid}>
            {disposed.map((item) => (
              <View key={item.id} style={styles.cell}>
                <ItemCard
                  item={item}
                  wornLabel={item.lastWornOn ? formatDayAgo(item.lastWornOn, today) : null}
                />
              </View>
            ))}
          </View>
        )}
      </View>

      {signedIn && <SignOutButton />}
    </ScrollView>
  )
}

/**
 * 확인을 묻는 것은 웹과 같은 이유다. 되돌리는 길이 브라우저를 다시 거치는 로그인이다.
 *
 * 성공해도 이동하지 않는다. 세션 리스너가 `Stack.Protected`를 로그인 화면으로 돌린다.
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

  return <Button label="로그아웃" loading={signOut.isPending} onPress={confirm} />
}

function DisposedLoading() {
  // 스피너는 색을 prop으로 받아 Unistyles가 갱신하지 못한다 — 테마를 읽는다.
  const { theme } = useUnistyles()
  return (
    <View accessible accessibilityLabel="처분한 옷을 불러오는 중이에요." style={styles.loading}>
      <ActivityIndicator color={theme.colors.fg.muted} />
    </View>
  )
}

/** 격자의 칸 간격은 옷장과 같다 — 셀이 양옆 6을 두르고 격자가 그만큼 덜 들여 쓴다. */
const CELL_GUTTER = 6

const styles = StyleSheet.create((theme) => ({
  page: {
    gap: theme.space(8),
    paddingHorizontal: theme.space(5),
    paddingTop: theme.space(4),
    paddingBottom: theme.space(10),
    backgroundColor: theme.colors.bg.DEFAULT,
  },
  section: {
    gap: theme.space(3),
  },
  sectionTitle: {
    ...theme.text.label,
    color: theme.colors.fg.muted,
  },
  count: {
    color: theme.colors.fg.subtle,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space(3),
    padding: theme.space(4),
    borderRadius: theme.radii.card,
    backgroundColor: theme.colors.bg.subtle,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.fg.DEFAULT,
  },
  avatarLetter: {
    ...theme.text.bodyStrong,
    color: theme.colors.fg.inverted,
  },
  accountText: {
    flex: 1,
    gap: theme.space(0.5),
  },
  email: {
    ...theme.text.bodyStrong,
    color: theme.colors.fg.DEFAULT,
  },
  note: {
    ...theme.text.caption,
    color: theme.colors.fg.muted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -CELL_GUTTER,
  },
  cell: {
    width: '33.333%',
    paddingHorizontal: CELL_GUTTER,
    paddingBottom: theme.space(4),
  },
  loading: {
    paddingVertical: theme.space(6),
    alignItems: 'center',
  },
}))
