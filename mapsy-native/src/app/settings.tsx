import { useMemo } from 'react'
import { useIsMutating, useMutation } from '@tanstack/react-query'
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'

import {
  DELETE_ACCOUNT_KEY,
  deleteAccount,
  useDeleteAccountBlocked,
  useSession,
} from '@mapsy/core/auth'
import { isSupabaseConfigured } from '@mapsy/core/supabase'
import { useWardrobe } from '@mapsy/core/item'
import { errorMessage, formatDayAgo, useToday } from '@mapsy/core/lib'
import { attachWears, useWears } from '@mapsy/core/wear'
import { SIGN_OUT_KEY, useSignOut } from '@/auth/signIn'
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

      {signedIn && <AccountActions />}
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

/**
 * 계정 삭제(App Review 5.1.1(v)). 무엇이 지워지는지는 core의 `deleteAccount`.
 *
 * 성공해도 이동하지 않는다 — 로그아웃과 같이 세션이 끝나고 게이트가 로그인 화면으로 돌린다.
 * 남은 캐시와 사진은 `useForgetOnSignOut`이 `SIGNED_OUT`에서 치운다.
 */
function DeleteAccountButton() {
  const remove = useMutation({ mutationFn: deleteAccount })

  function confirm() {
    Alert.alert(
      '계정을 삭제할까요?',
      '등록한 옷과 사진, 착용 기록이 모두 지워지고 되돌릴 수 없어요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: () =>
            remove.mutate(undefined, {
              onError: (e) => Alert.alert('계정을 삭제하지 못했어요', errorMessage(e)),
            }),
        },
      ],
    )
  }

  return <Button variant="danger" label="계정 삭제" loading={remove.isPending} onPress={confirm} />
}

/**
 * 로그아웃과 계정 삭제. 둘은 서로를 막는다 — 삭제하는 동안 로그아웃하면 로그인 화면으로 간 뒤 삭제가
 * 실패해도 알릴 곳이 없다. 진행 여부는 뮤테이션 키로 읽어, 화면을 떠났다 돌아와도 이어진다.
 */
function AccountActions() {
  const signOut = useSignOut()
  // 실패 알림은 `mutate` 콜백이 아니라 옵션에 — 삭제를 기다리다 화면을 떠나도 알린다(TanStack은
  // 언마운트된 관찰자의 `mutate` 콜백을 부르지 않는다). 성공은 로그아웃과 같이 게이트가 로그인 화면으로
  // 돌리고, 남은 캐시와 사진은 `useForgetOnSignOut`이 `SIGNED_OUT`에서 치운다.
  const remove = useMutation({
    mutationKey: DELETE_ACCOUNT_KEY,
    mutationFn: deleteAccount,
    onError: () => Alert.alert('계정을 삭제하지 못했어요', '잠시 후 다시 시도해주세요.'),
  })
  const signingOut = useIsMutating({ mutationKey: SIGN_OUT_KEY }) > 0
  const deleting = useIsMutating({ mutationKey: DELETE_ACCOUNT_KEY }) > 0
  const deleteBlocked = useDeleteAccountBlocked()

  // 확인을 묻는 것은 웹과 같은 이유다. 되돌리는 길이 브라우저를 다시 거치는 로그인이다.
  function confirmSignOut() {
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

  // 계정 삭제(App Review 5.1.1(v)). 무엇이 지워지는지는 core의 `deleteAccount`.
  function confirmDelete() {
    Alert.alert(
      '계정을 삭제할까요?',
      '등록한 옷과 사진, 착용 기록이 모두 지워지고 되돌릴 수 없어요.',
      [
        { text: '취소', style: 'cancel' },
        { text: '삭제', style: 'destructive', onPress: () => remove.mutate() },
      ],
    )
  }

  return (
    <View style={styles.accountActions}>
      <Button label="로그아웃" loading={signingOut} disabled={deleting} onPress={confirmSignOut} />
      <Button
        variant="danger"
        label="계정 삭제"
        loading={deleting}
        disabled={signingOut || deleteBlocked}
        onPress={confirmDelete}
      />
      {deleteBlocked && !deleting && (
        <Text style={styles.blockedNote}>
          사진을 올리거나 옷을 저장하는 중이에요. 끝나면 삭제할 수 있어요.
        </Text>
      )}
    </View>
  )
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
  accountActions: {
    gap: theme.space(2),
  },
  blockedNote: {
    ...theme.text.caption,
    color: theme.colors.fg.muted,
    textAlign: 'center',
  },
  loading: {
    paddingVertical: theme.space(6),
    alignItems: 'center',
  },
}))
