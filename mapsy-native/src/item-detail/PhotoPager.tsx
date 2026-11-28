import { useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { StyleSheet } from 'react-native-unistyles'

import type { ItemImage } from '@mapsy/core/item'
import type { PhotoSlot } from '@mapsy/core/item-photos'
import { SquarePhoto, type StoredPhoto } from '@/ui/SquarePhoto'

interface PhotoPagerProps {
  /** 커버가 먼저 — core `useItemPhotos`의 순서. `slots`와 위치로 짝지어져 있다. */
  photos: ItemImage[]
  slots: PhotoSlot[]
  /**
   * 격자가 이미 서명해 둔 커버 썸네일. 상세 화면의 서명이 돌아오기 전 첫 장에 깐다 —
   * 같은 경로라 캐시에서 곧장 나온다.
   */
  coverUrl: string | null
  onLoadError: (photoId: string) => void
}

/**
 * 제목 위 전폭 사진 페이저 — 좌우로 넘기고 아래 점이 위치를 말한다(PRD §6.3).
 *
 * 원본을 그리는 동안 400px 썸네일이 그 자리에 깔린다. 둘 다 스토리지 경로를 캐시 키로 쓰므로
 * 같은 옷을 다시 열 때는 재서명된 URL이어도 네트워크로 가지 않는다.
 *
 * 전체 화면 뷰어와 확대는 아직 없다 — 웹의 `features/item-photos`가 다음 브랜치로 온다.
 */
export function PhotoPager({ photos, slots, coverUrl, onLoadError }: PhotoPagerProps) {
  const { width } = useWindowDimensions()
  const [index, setIndex] = useState(0)

  if (photos.length === 0) {
    return (
      <View>
        <SquarePhoto photo={null} fallback="empty" shape="flush" />
        <View style={styles.dots} />
      </View>
    )
  }

  // 화면 밑에서 사진이 지워지면 인덱스가 끝을 넘는다.
  const current = Math.min(index, photos.length - 1)

  return (
    <View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / width))
        }
      >
        {slots.map((slot, position) => {
          const photo = photos[position]
          return (
            <View
              key={slot.id}
              style={{ width }}
              accessible
              accessibilityRole="image"
              accessibilityLabel={`사진 ${position + 1}/${photos.length}${slot.state === 'failed' ? ', 불러오지 못함' : ''}`}
            >
              <SquarePhoto
                photo={slot.state === 'ready' ? { url: slot.url, path: photo.path } : null}
                // 슬롯 자신의 상태에서 `ready`를 뺀 것 — 사진이 있어 그릴 대체물이 없는 경우다.
                fallback={slot.state === 'ready' ? undefined : slot.state}
                placeholder={placeholderFor(slot, photo, position, coverUrl)}
                shape="flush"
                onLoadError={() => onLoadError(slot.id)}
              />
            </View>
          )
        })}
      </ScrollView>

      {/* 사진이 하나뿐이어도 자리를 잡아둬, 아래 블록이 모든 옷에서 같은 높이에서 시작한다. */}
      <View style={styles.dots} accessible={false}>
        {photos.length > 1 &&
          photos.map((photo, position) => (
            <View key={photo.id} style={[styles.dot, position === current && styles.dotCurrent]} />
          ))}
      </View>
    </View>
  )
}

/**
 * 원본 아래 깔 썸네일. 이 화면의 서명이 왔으면 그것을, 아직이면 첫 장에 한해 격자의 커버를.
 *
 * `ready`가 아닌 슬롯에 서명된 썸네일이 있을 수는 없다(`photoSlots`). 실패한 슬롯에 커버를
 * 깔지 않는 것도 같은 이유다 — 열 수 없는 사진이 있는 것처럼 보인다.
 */
function placeholderFor(
  slot: PhotoSlot,
  photo: ItemImage,
  position: number,
  coverUrl: string | null,
): StoredPhoto | null {
  if (slot.thumbUrl) return { url: slot.thumbUrl, path: photo.thumbPath }
  if (slot.state === 'pending' && position === 0 && coverUrl) {
    return { url: coverUrl, path: photo.thumbPath }
  }
  return null
}

const styles = StyleSheet.create((theme) => ({
  dots: {
    height: theme.space(6),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.space(1.5),
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.border.strong,
  },
  dotCurrent: {
    backgroundColor: theme.colors.fg.DEFAULT,
  },
}))
