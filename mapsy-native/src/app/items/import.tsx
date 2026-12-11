import { useCallback, useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, Platform, Text, View } from 'react-native'
import { randomUUID } from 'expo-crypto'
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StyleSheet } from 'react-native-unistyles'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'

import {
  COLLECT_PAGE_META,
  importProduct,
  parseRawPageMeta,
  readProductPage,
} from '@mapsy/core/product-import'
import { deliverImport } from '@/product-import/importInbox'
import { downloadPhotos } from '@/product-import/downloadPhotos'
import { heldImportLink, pageHost } from '@/product-import/shareLink'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'

/**
 * `waiting`은 저절로 읽기 전 — 페이지가 뜨기를 기다린다. `browsing`은 저절로 읽지 못해 사용자가
 * 누르기를 기다린다. 나머지는 읽는 중이고, 누가 시작했든 같다.
 */
type Phase = 'waiting' | 'browsing' | 'reading' | 'judging' | 'photos'

/**
 * react-native-webview 14.0.1의 선언은 `WebView<P = undefined>`라 props가 `WebViewProps & undefined`,
 * 곧 never가 된다. 덧붙일 props가 없다는 뜻으로 빈 객체를 넣는다.
 */
const PageView = WebView<Record<never, never>>

const PHASE_LABEL: Record<Phase, string> = {
  waiting: '페이지를 여는 중',
  browsing: '이 상품으로 채우기',
  reading: '페이지를 읽는 중',
  judging: '상품을 알아보는 중',
  photos: '사진을 받는 중',
}

/** 주입한 스크립트가 답하지 않으면 — 페이지가 막았거나 웹뷰가 멈췄다. */
const COLLECT_TIMEOUT_MS = 5000

/**
 * 페이지가 다 뜬 뒤 저절로 읽기까지. 상품 정보(JSON-LD·OG)를 스크립트로 늦게 채우는 쇼핑몰이 있다.
 * 못 찾으면 `RETRY_MS` 뒤에 다시, 모두 `AUTO_TRIES`번. 그래도 안 되면 버튼으로 넘긴다 — 로그인 벽이나
 * 팝업은 사람이 넘겨야 한다.
 */
const SETTLE_MS = 600
const RETRY_MS = 1500
const AUTO_TRIES = 3
/**
 * 다 뜬 뒤 다시 이동이 시작됐는데 완료 알림이 오지 않을 때 기다리는 한도. Android는 SPA의 주소 바뀜도
 * 시작 알림으로 오지만 완료 알림은 오지 않는다 — 기다리기만 하면 "페이지를 여는 중"에 멈춘다.
 */
const NAVIGATION_SETTLE_MS = 2000

const AUTO_HINT = '상품 정보를 읽어서 등록 폼을 채워요'
const PAUSED_HINT = '다른 화면이 열려서 멈췄어요. 이 상품이 맞으면 눌러주세요.'

/**
 * 쇼핑몰 링크로 등록 — 상품 페이지를 앱 안에서 열고, 다 뜨면 저절로 모은다(`COLLECT_PAGE_META`).
 * 서버가 아니라 기기에서 여는 이유는 `@mapsy/core/product-import`.
 *
 * 모은 뒤에는 규칙으로 읽고, 서버의 판단을 얹고, 고른 사진을 받아 등록 폼에 넘긴다(`importInbox`).
 * 아래에 등록 폼이 있으면 그리로 돌아가고(그 폼이 채워져 있다), 없으면 폼을 새로 연다. 확인 버튼이
 * 없다 — 사람이 확인하는 곳은 폼이다.
 *
 * 저절로 읽지 못하면(상품 정보가 없다, 상품 페이지가 아니라는 판단, 판단을 받지 못함, 스크립트가
 * 답하지 않음, 다른 화면에 가려짐) 페이지를 그대로 두고 버튼을 낸다. 로그인 벽·팝업·옵션 선택은
 * 사람이 넘긴 뒤 누른다. 저절로 읽는 도중에 페이지가 다른 곳으로 가면(단축 주소의 리다이렉트) 하던
 * 것을 버리고 새 페이지에서 다시 읽는다.
 *
 * 제목은 지금 페이지의 호스트다 — 앱 화면 안에 남의 페이지를 띄우므로, 앱처럼 꾸민 로그인 폼이
 * 어디의 것인지 보이게. 이동이 확정된 주소만 쓴다 — iOS의 시작 알림은 이동을 허락하기 전에
 * 오는 요청 주소라, 그것을 믿으면 페이지가 남의 주소로 이동을 걸었다 멈춰 그 호스트를 제목에
 * 띄울 수 있다. 그래서 iOS는 시작에 제목을 비우고("주소 확인 중") 걸린 이동이 없을 때의
 * 완료 알림(history API로 바뀐 것 포함)에서 정한다. Android의 시작 알림은 확정된 뒤에 온다(SPA의 주소 바뀜도 이것).
 *
 * 웹뷰는 시크릿 모드다. 모은 글은 서버와 모델로 가는데, 사용자가 그 쇼핑몰에 로그인해 있으면
 * 이름·등급·쿠폰 같은 것이 함께 실린다.
 */
export default function ItemImportScreen() {
  // 링크가 아니라 표가 온다(`holdImportLink`). 같은 키가 둘이면 배열로 온다.
  const params = useLocalSearchParams<{ link?: string | string[] }>()
  const start = heldImportLink(params.link)
  const [host, setHost] = useState<string | null>(null)
  const insets = useSafeAreaInsets()
  const web = useRef<InstanceType<typeof PageView>>(null)
  const [phase, setPhaseState] = useState<Phase>('waiting')
  const phaseRef = useRef<Phase>('waiting')
  const [loaded, setLoaded] = useState(false)
  const loadedOnce = useRef(false)
  const [hint, setHint] = useState(AUTO_HINT)
  // 저절로 읽는 중인가 — 버튼으로 넘어가면 다시 저절로 읽지 않는다.
  const auto = useRef(true)
  const autoTries = useRef(0)
  const work = useRef<AbortController | null>(null)
  const collectTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const autoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // 누를 때마다 새로 — 페이지의 다른 스크립트나 iframe이 같은 통로로 보낸 것과 가린다.
  const collectNonce = useRef('')
  // 폼에 넘겼다 — 이 화면이 닫히며 가려지는 것은 멈출 일이 아니다.
  const delivered = useRef(false)

  const setPhase = (next: Phase) => {
    phaseRef.current = next
    setPhaseState(next)
  }

  // 떠나면 진행 중인 판단·사진 받기를 멈춘다. 끝난 것은 폼에 넘기지 않는다.
  useEffect(
    () => () => {
      work.current?.abort()
      if (collectTimer.current) clearTimeout(collectTimer.current)
      if (autoTimer.current) clearTimeout(autoTimer.current)
    },
    [],
  )

  // 가려지면(위에 다른 링크 화면이 쌓였다) 하던 것을 멈추고 버튼으로 넘긴다. 그대로 두면 가려진 채
  // 끝나 `dismissTo`로 위 화면을 닫고, 사용자가 방금 연 것이 아닌 상품을 폼에 채운다.
  useFocusEffect(
    useCallback(
      () => () => {
        if (delivered.current || phaseRef.current === 'browsing') return
        work.current?.abort()
        if (collectTimer.current) clearTimeout(collectTimer.current)
        if (autoTimer.current) clearTimeout(autoTimer.current)
        auto.current = false
        phaseRef.current = 'browsing'
        setPhaseState('browsing')
        setHint(PAUSED_HINT)
      },
      [],
    ),
  )

  if (!start) {
    return (
      <View style={styles.screen}>
        <EmptyState
          title="상품 링크를 찾지 못했어요"
          description="쇼핑몰 상품 페이지의 링크를 공유하거나, 옷 등록의 링크 칸에 붙여넣어 주세요."
        />
      </View>
    )
  }

  /** 버튼으로 넘긴다. 저절로 읽다 실패한 이유를 힌트에 남긴다. */
  function toManual(reason: string) {
    auto.current = false
    if (autoTimer.current) clearTimeout(autoTimer.current)
    setPhase('browsing')
    setHint(reason)
    AccessibilityInfo.announceForAccessibility(reason)
  }

  /**
   * 읽지 못했다. 저절로 읽던 중이면 — 다시 해 볼 만한 실패(`retry`)는 조금 뒤 다시, 아니면 버튼으로.
   * 사용자가 누른 것이면 알림창으로 알리고 버튼을 돌려준다.
   */
  function fail(title: string, message: string, retry = false) {
    if (collectTimer.current) clearTimeout(collectTimer.current)
    if (!auto.current) {
      setPhase('browsing')
      Alert.alert(title, message)
    } else if (retry) {
      setPhase('waiting')
      scheduleAuto(RETRY_MS)
    } else {
      toManual(`${title}. ${message}`)
    }
  }

  /** 저절로 읽기를 예약한다. 다시 예약하면 앞의 것은 취소된다. 횟수는 `AUTO_TRIES`까지 — 판단 한 번이 돈이다. */
  function scheduleAuto(delay: number) {
    if (autoTimer.current) clearTimeout(autoTimer.current)
    autoTimer.current = setTimeout(() => {
      if (!auto.current || phaseRef.current !== 'waiting') return
      if (autoTries.current >= AUTO_TRIES) {
        toManual('상품 정보를 찾지 못했어요. 상품 하나가 보이는 페이지에서 눌러주세요.')
        return
      }
      autoTries.current += 1
      collect()
    }, delay)
  }

  /**
   * 이동이 시작됐다. 모으는 중이었으면 그 답은 이전 페이지의 것이라 버린다. 판단을 받는 중이면 두고
   * 간다 — 이미 상품을 읽었고, 그 뒤의 주소 바뀜(옵션 고르기, 추적 쿼리)에 판단을 다시 사지 않는다.
   */
  function navigated() {
    if (!auto.current) return
    if (phaseRef.current === 'reading') {
      if (collectTimer.current) clearTimeout(collectTimer.current)
      setPhase('waiting')
    }
    // 처음 뜨는 중이면 완료 알림을 기다린다 — 느린 페이지에서 반쯤 뜬 것을 읽어 횟수를 쓰지 않게.
    if (phaseRef.current === 'waiting' && loadedOnce.current) scheduleAuto(NAVIGATION_SETTLE_MS)
  }

  function collect() {
    const from = auto.current ? 'waiting' : 'browsing'
    if (phaseRef.current !== from) return
    setPhase('reading')
    collectTimer.current = setTimeout(
      () => fail('페이지를 읽지 못했어요', '페이지가 다 뜬 뒤에 다시 눌러주세요.', true),
      COLLECT_TIMEOUT_MS,
    )
    collectNonce.current = randomUUID()
    web.current?.injectJavaScript(
      `window.ReactNativeWebView.postMessage(${JSON.stringify(collectNonce.current)} + ${COLLECT_PAGE_META});true;`,
    )
  }

  async function receive(event: WebViewMessageEvent) {
    const { data } = event.nativeEvent
    const nonce = collectNonce.current
    if (phaseRef.current !== 'reading' || !data.startsWith(nonce)) return
    if (collectTimer.current) clearTimeout(collectTimer.current)
    // 이 실행의 것 — 가려져 멈춘 뒤 다시 누르면 `work`가 새 실행을 가리킨다. 지난 실행의 실패가 새
    // 실행을 끊거나, 새 실행의 실패가 지난 것의 취소에 가려 "읽는 중"에 멈추지 않게.
    const controller = new AbortController()
    work.current = controller
    try {
      await fill(data.slice(nonce.length), controller.signal)
    } catch (error) {
      // 사진 폴더를 못 만들었거나 하는 기기 쪽 실패 — 버튼이 "받는 중"에 멈춰 있지 않게.
      console.warn('링크로 채우기 실패:', error)
      if (!controller.signal.aborted) fail('가져오지 못했어요', '잠시 후 다시 눌러주세요.')
    }
  }

  async function fill(message: string, signal: AbortSignal) {
    const page = parseRawPageMeta(message)
    const reading = page && readProductPage(page)
    // 이름도 사진도 없으면 아직 덜 떴거나(단축 주소의 중간 페이지, 늦게 채우는 SPA) 상품이 아니다.
    // 저절로 읽는 중이면 판단을 사지 않고 기다린다. 사용자가 누른 것이면 판단에 맡긴다.
    const blank = reading && !reading.prefill.draft.title && reading.prefill.imageUrls.length === 0
    if (!reading || (auto.current && blank)) {
      fail('상품 정보를 찾지 못했어요', '상품 하나가 보이는 페이지에서 눌러주세요.', true)
      return
    }

    setPhase('judging')
    const outcome = await importProduct(reading, signal)
    if (signal.aborted) return
    if (!outcome) {
      fail('상품 페이지가 아닌 것 같아요', '상품 하나가 보이는 페이지에서 눌러주세요.')
      return
    }

    const { product, dailyLimitReached } = outcome
    // 판단 없이 규칙으로만 읽은 것은 저절로 넘기지 않는다 — 로그인 벽이나 중간 페이지가 상품처럼
    // 폼에 들어간다. 사람이 페이지를 보고 누르면 넘긴다.
    if (auto.current && !outcome.judged) {
      toManual(
        dailyLimitReached
          ? '오늘은 자동 분류를 다 썼어요. 이 상품이 맞으면 눌러주세요.'
          : '상품인지 알아보지 못했어요. 이 상품이 맞으면 눌러주세요.',
      )
      return
    }
    setPhase('photos')
    const photos = await downloadPhotos(product.imageUrls, product.sourceUrl, signal)
    if (signal.aborted) return
    delivered.current = true
    deliverImport({ product, photos, dailyLimitReached })
    // 아래에 등록 폼이 있으면 그 사이를 닫고, 없으면 이 화면을 폼으로 바꾼다.
    router.dismissTo('/items/new')
  }

  const busy = phase !== 'browsing'

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: host ?? '주소 확인 중' }} />
      <PageView
        ref={web}
        source={{ uri: start }}
        incognito
        startInLoadingState
        allowsBackForwardNavigationGestures
        // `target="_blank"`도 같은 웹뷰에서 — 새 창은 받을 곳이 없다.
        setSupportMultipleWindows={false}
        // 모든 이동을 아래 함수가 정한다. 기본 허용 목록(http·https·about:blank) 밖의 주소는
        // 라이브러리가 묻지 않고 `Linking.openURL`로 앱 밖에서 연다 — 이 앱의 `mapsy://`까지.
        originWhitelist={['*']}
        // "앱으로 열기"(intent:, 쇼핑몰 스킴, 앱스토어)는 막는다. 여기서 나가면 돌아올 길이 없다.
        // 화면 전체는 웹 주소만 — blob:·data: 문서는 호스트가 없어 제목으로 출처를 알 수 없다.
        // iframe은 about:blank 따위로 열린다(Android는 iframe을 여기로 묻지 않는다).
        onShouldStartLoadWithRequest={(request) =>
          /^https?:/i.test(request.url) ||
          (!request.isTopFrame && /^(about|data|blob):/i.test(request.url))
        }
        onLoadStart={(event) => {
          setHost(Platform.OS === 'android' ? pageHost(event.nativeEvent.url) : null)
          navigated()
        }}
        onLoad={(event) => {
          // iOS의 이 알림은 페이지가 history 통로로 아무 때나 부를 수 있고, 주소는 확정 전이면
          // 걸어 둔 이동의 목적지다. 이동이 걸려 있는 동안(`loading`)은 믿지 않는다.
          if (Platform.OS === 'ios' && event.nativeEvent.loading) return
          setHost(pageHost(event.nativeEvent.url))
        }}
        onLoadEnd={() => {
          setLoaded(true)
          loadedOnce.current = true
          if (auto.current && phaseRef.current === 'waiting') scheduleAuto(SETTLE_MS)
        }}
        onMessage={(event) => void receive(event)}
      />
      <View style={[styles.bar, { paddingBottom: insets.bottom + 12 }]}>
        <Text style={styles.hint}>{phase === 'browsing' ? hint : AUTO_HINT}</Text>
        <Button
          variant="solid"
          label={PHASE_LABEL[phase]}
          loading={busy}
          disabled={!loaded}
          onPress={collect}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.bg.DEFAULT,
  },
  bar: {
    gap: theme.space(2),
    paddingHorizontal: theme.space(5),
    paddingTop: theme.space(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border.DEFAULT,
    backgroundColor: theme.colors.bg.DEFAULT,
  },
  hint: {
    ...theme.text.caption,
    color: theme.colors.fg.subtle,
    textAlign: 'center',
  },
}))
