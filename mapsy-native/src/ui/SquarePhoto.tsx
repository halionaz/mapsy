import { useState } from 'react'
import { Text, View } from 'react-native'
import { Image } from 'expo-image'
import { StyleSheet } from 'react-native-unistyles'

/**
 * 크기가 변하지 않는 1:1 사진 상자 — 웹의 `shared/ui/SquarePhoto`.
 *
 * **캐시 키가 서명 URL이 아니라 스토리지 경로다.** 이 컴포넌트의 존재 이유다. 비공개 버킷이라
 * 모든 URL이 토큰을 싣고 네 시간마다 다시 서명되는데, expo-image는 기본으로 URL 전체를 키로
 * 잡아 재서명 한 번이 바이트 하나 바뀌지 않은 사진 전부를 다시 받게 한다. 경로는 사진마다 새로
 * 지은 id를 담고 덮어쓰지 않으므로 같은 경로는 늘 같은 사진이다 — 웹이 서비스워커 캐시 키에서
 * 토큰을 떼는 것과 같은 거래다(PRD §7). 서명을 우회하지는 않는다. 캐시에 없는 사진은
 * 그대로 네트워크로 가고 거기서 만료된 토큰은 거절당한다.
 */

/** 사진이 없다는 것이 무슨 뜻인지. 셋 다 `photo == null`이라 호출부가 말해줘야 한다. */
export type PhotoFallback =
  /** 오는 중 — 빈 면을 유지한다. */
  | 'pending'
  /** 기다릴 사진이 없다. */
  | 'empty'
  /** 있었는데 도착하지 못했다. */
  | 'failed'

/** 서명된 URL과 그것이 가리키는 스토리지 경로. 둘은 늘 함께 온다. */
export interface StoredPhoto {
  url: string
  path: string
}

interface SquarePhotoProps {
  photo: StoredPhoto | null
  /** 여기서 `photo == null`이 무슨 뜻인지. */
  fallback?: PhotoFallback
  /** 원본이 도착할 때까지 깔 저해상도 사진 — 상세 화면의 400px 썸네일. */
  placeholder?: StoredPhoto | null
  /** `flush`는 모서리를 없앤다 — 화면 가장자리까지 가는 사진용. */
  shape?: 'card' | 'flush'
  /**
   * 재활용되는 목록(FlashList)에서 셀이 다른 옷을 맡을 때 바뀌는 값. 없으면 새 사진이 오는
   * 동안 이전 옷의 사진이 그 칸에 남아 있다.
   */
  recyclingKey?: string
  /** 사진이 있었는데 로드되지 않았다. 호출부가 그 사진을 더 내주지 않도록 알린다. */
  onLoadError?: () => void
  /** 사진 위에 그리는 것 — 즐겨찾기 별. */
  children?: React.ReactNode
}

const FALLBACK_LABELS: Record<Exclude<PhotoFallback, 'pending'>, string> = {
  empty: '사진 없음',
  failed: '불러오지 못함',
}

export function SquarePhoto({
  photo,
  fallback = 'pending',
  placeholder,
  shape = 'card',
  recyclingKey,
  onLoadError,
  children,
}: SquarePhotoProps) {
  // boolean이 아니라 실패한 URL. 재서명되거나 재활용된 셀이 새 사진을 맡으면 저절로 풀린다.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const failed = photo != null && failedUrl === photo.url
  const showing: PhotoFallback | null = failed ? 'failed' : photo == null ? fallback : null

  return (
    <View style={[styles.frame, shape === 'card' && styles.card]}>
      {showing != null && showing !== 'pending' && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{FALLBACK_LABELS[showing]}</Text>
        </View>
      )}

      {!failed && (photo != null || placeholder != null) && (
        <Image
          style={styles.photo}
          source={photo ? { uri: photo.url, cacheKey: photo.path } : null}
          placeholder={placeholder ? { uri: placeholder.url, cacheKey: placeholder.path } : null}
          placeholderContentFit="cover"
          contentFit="cover"
          recyclingKey={recyclingKey}
          transition={{ duration: 120, skipOnCacheHit: 'all' }}
          // 장식이다. 이름은 옆의 제목이 진다 — 두 번 읽히는 것은 설명이 아니라 소음이다.
          accessible={false}
          onError={() => {
            if (!photo) return
            setFailedUrl(photo.url)
            onLoadError?.()
          }}
        />
      )}

      {children}
    </View>
  )
}

const styles = StyleSheet.create((theme) => ({
  frame: {
    width: '100%',
    aspectRatio: 1,
    overflow: 'hidden',
    backgroundColor: theme.colors.bg.subtle,
  },
  card: {
    borderRadius: theme.radii.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border.subtle,
  },
  photo: {
    ...StyleSheet.absoluteFillObject,
  },
  notice: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.space(2),
  },
  noticeText: {
    ...theme.text.caption,
    color: theme.colors.fg.subtle,
    textAlign: 'center',
  },
}))
