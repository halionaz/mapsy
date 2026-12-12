import { Alert, Linking } from 'react-native'
import { File, Paths } from 'expo-file-system'
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

import type { UploadablePhoto } from '@mapsy/core/item'
import { centerSquare } from './photoGeometry'

/**
 * 고른 사진을 올릴 것으로 바꾼다 — PRD §7. 웹의 `shared/lib/image.ts`(캔버스)의 네이티브 판.
 *
 * 원본은 긴 변 1280px WebP(q 0.82), 썸네일은 가운데 정사각 400px WebP(q 0.8). 웹과 같은 값이라
 * 두 앱이 올린 사진이 같은 모양이다. iOS의 WebP 인코딩은 expo-image-manipulator가
 * SDWebImageWebPCoder로 한다.
 *
 * **불러올 때 줄인다**(`maxWidth`·`maxHeight`). 그러면 ImageIO가 디코딩하면서 줄여, 12MP 원본이
 * 메모리에 통째로 풀리지 않는다. 처음엔 다 풀고 나서 줄였는데, 시뮬레이터에서 한 장에 45초가
 * 걸렸다 — 이 모듈은 모든 단계를 `.background` 우선순위로 돌리고, 원본을 세 번 디코딩했다.
 * EXIF 방향도 이 디코딩이 적용한다(`kCGImageSourceCreateThumbnailWithTransform`).
 */
const FULL_EDGE = 1280
const THUMB_EDGE = 400
const FULL_QUALITY = 0.82
const THUMB_QUALITY = 0.8
const LOAD = { maxWidth: FULL_EDGE, maxHeight: FULL_EDGE }

export async function processPhoto(uri: string): Promise<UploadablePhoto> {
  const full = await save(ImageManipulator.manipulate(uri, LOAD), FULL_QUALITY)
  // 같은 옵션으로 다시 불러오므로 크기가 `full`과 같다 — 잘라낼 영역을 그 크기로 잰다.
  const square = centerSquare(full.width, full.height)
  const thumbEdge = Math.min(THUMB_EDGE, square.width)
  const thumb = await save(
    ImageManipulator.manipulate(uri, LOAD)
      .crop(square)
      .resize({ width: thumbEdge, height: thumbEdge }),
    THUMB_QUALITY,
  )

  const files = [new File(full.uri), new File(thumb.uri)]
  const [fullBody, thumbBody] = await Promise.all(files.map((file) => file.arrayBuffer()))

  return {
    full: fullBody,
    thumb: thumbBody,
    width: full.width,
    height: full.height,
    ext: 'webp',
    // 화면은 작은 쪽을 그린다 — 폼의 타일과 업로드 중 카드 둘 다 썸네일 크기다.
    previewUrl: thumb.uri,
    release: () => {
      for (const file of files) {
        // 캐시 폴더의 임시 파일이다. 못 지워도 OS가 언젠가 비운다.
        if (file.exists) file.delete()
      }
    },
  }
}

/**
 * 피커가 캐시 폴더에 복사해 둔 원본(촬영 위치 등 EXIF가 남아 있을 수 있음)을 지운다. 올리는 것은
 * `processPhoto`가 새로 쓴 파일뿐이라, 다 쓴 원본을 OS가 캐시를 비울 때까지 둘 이유가 없다.
 * 캐시 폴더 밖의 주소는 건드리지 않는다.
 */
export function discardPickedOriginal(uri: string) {
  try {
    if (!uri.startsWith(Paths.cache.uri)) return
    const file = new File(uri)
    if (file.exists) file.delete()
  } catch (error) {
    console.warn('고른 사진의 사본을 지우지 못함:', error)
  }
}

async function save(
  context: ReturnType<typeof ImageManipulator.manipulate>,
  compress: number,
): Promise<{ uri: string; width: number; height: number }> {
  try {
    const rendered: ImageRef = await context.renderAsync()
    try {
      return await rendered.saveAsync({ format: SaveFormat.WEBP, compress })
    } finally {
      rendered.release()
    }
  } finally {
    // 컨텍스트는 디코딩한 그림을 JS가 거둘 때까지 붙든다 — 다섯 장이면 열 장이다.
    context.release()
  }
}

export type PhotoSource = 'camera' | 'library'

/**
 * 사진을 고르거나 찍는다. 고른 것의 파일 주소를, 취소면 빈 목록을.
 *
 * 권한이 거절됐으면 그 사실을 알리고 설정으로 가는 길을 준다 — 아무 반응 없는 버튼은 고장으로
 * 읽힌다. 크기 조절·인코딩은 여기서 하지 않는다(`processPhoto`). 피커의 `quality`는 JPEG를 한 번
 * 더 거치게 할 뿐이라 원본 그대로(1) 받는다.
 */
export async function pickPhotos(source: PhotoSource, limit: number): Promise<string[]> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!permission.granted) {
    Alert.alert(
      source === 'camera' ? '카메라를 쓸 수 없어요' : '사진을 볼 수 없어요',
      '설정에서 mapsy의 접근을 허용해주세요.',
      [
        { text: '닫기', style: 'cancel' },
        { text: '설정 열기', onPress: () => void Linking.openSettings() },
      ],
    )
    return []
  }

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 1,
    allowsMultipleSelection: source === 'library' && limit > 1,
    selectionLimit: limit,
    orderedSelection: true,
  }
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options)
  if (result.canceled) return []
  return result.assets.slice(0, limit).map((asset) => asset.uri)
}
