import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { StyleSheet, useUnistyles } from 'react-native-unistyles'
import { scheduleOnRN } from 'react-native-worklets'

import { MAX_PHOTOS, photoEntryKey, type PhotoEntry } from '@mapsy/core/item'
import { SquarePhoto, type StoredPhoto } from '@/ui/SquarePhoto'
import { discardPickedOriginal, pickPhotos, processPhoto, type PhotoSource } from './photo'
import { displaySlot, moveItem, slotAt, slotOrigin, type Grid } from './photoGeometry'

interface PhotoPickerProps {
  photos: PhotoEntry[]
  onChange: (next: PhotoEntry[]) => void
  /** 고른 사진을 만드는 중인지 — 폼이 그동안 내기를 막는다. 아니면 만드는 중인 사진이 빠진 채 나간다. */
  onBusyChange: (busy: boolean) => void
  /** 저장된 사진의 썸네일 — 편집 화면. 사진 id → 서명된 URL과 경로, 아직이면 null. */
  storedPhotos?: ReadonlyMap<string, StoredPhoto | null>
}

const COLUMNS = 3
const GAP = 12

/**
 * 폼의 사진 줄 — 웹의 `features/item-form/ui/PhotoPicker`. 최대 다섯 장, 첫 번째가 대표(PRD §6.2).
 *
 * 순서는 **길게 눌러 끌어** 바꾼다. 위치는 JS가 아니라 UI 스레드의 `order`가 쥐고, 놓는 순간
 * 그것을 먼저 바꾼 뒤 폼에 알린다 — 폼이 다시 그릴 때까지 기다리면 놓은 사진이 한 프레임 제
 * 자리로 튀었다가 간다. 화면 읽기 사용자는 끌 수 없으므로 사진마다 같은 일을 하는 접근성 동작
 * (앞으로·뒤로·대표로·빼기)을 둔다.
 */
export function PhotoPicker({ photos, onChange, onBusyChange, storedPhotos }: PhotoPickerProps) {
  const [width, setWidth] = useState(0)
  const [processing, setProcessing] = useState(0)
  const tile = width > 0 ? (width - GAP * (COLUMNS - 1)) / COLUMNS : 0
  const grid: Grid = { tile, gap: GAP, columns: COLUMNS }

  const keys = photos.map(photoEntryKey)
  const order = useSharedValue(keys)
  const dragKey = useSharedValue<string | null>(null)
  const dragFrom = useSharedValue(0)
  const dragTo = useSharedValue(0)

  // 폼이 목록을 바꿨다(추가·삭제·접근성 동작·놓기). 놓기는 UI가 이미 같은 순서라 아무것도 안 움직인다.
  const keyList = keys.join('|')
  useEffect(() => {
    order.value = keyList === '' ? [] : keyList.split('|')
  }, [keyList, order])

  // 만드는 사진이 끝나면 그 순간의 목록에 붙인다 — 고른 뒤 기다리는 동안 빼거나 옮긴 것이 처리가
  // 끝나며 되돌아가지 않게(웹 `PhotoPicker`가 같은 이유로 ref를 쓴다).
  const photosRef = useRef(photos)
  photosRef.current = photos
  // 고른 사진을 만드는 동안 폼을 떠날 수 있다. 그 뒤에 끝난 사진은 받을 폼이 없으니 바로 놓는다 —
  // 폼의 정리는 떠날 때의 목록만 돈다.
  // setup에서 다시 세운다 — 개발 중 Fast Refresh는 ref를 둔 채 이펙트를 다시 돌린다. cleanup만
  // 있으면 한 번 정리된 뒤로 고른 사진이 전부 버려진다.
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => onBusyChange(processing > 0), [processing, onBusyChange])

  // 추가 타일은 만드는 동안에도 남아 스피너를 든다 — 다섯 장째를 고르면 자리가 꽉 차도 처리 중이라는
  // 표시는 있어야 한다.
  const showAddTile = processing > 0 || photos.length < MAX_PHOTOS
  const slots = photos.length + (showAddTile ? 1 : 0)
  const rows = Math.max(1, Math.ceil(slots / COLUMNS))
  const height = tile > 0 ? rows * tile + (rows - 1) * GAP : 0

  function drop(from: number, to: number) {
    if (from !== to) onChange(moveItem(photos, from, to))
  }

  function act(index: number, action: string) {
    if (action === 'remove') {
      // 뺀 고른 사진은 다시 쓸 일이 없다 — 지금 임시 파일을 지운다. 폼을 떠날 때의 정리는 남은
      // 목록만 돈다.
      const removed = photos[index]
      if (removed?.kind === 'picked') removed.photo.release()
      onChange(photos.filter((_, i) => i !== index))
    } else if (action === 'cover') onChange(moveItem(photos, index, 0))
    else if (action === 'earlier' && index > 0) onChange(moveItem(photos, index, index - 1))
    else if (action === 'later' && index < photos.length - 1) {
      onChange(moveItem(photos, index, index + 1))
    }
  }

  async function add(source: PhotoSource) {
    let uris: string[]
    try {
      uris = await pickPhotos(source, MAX_PHOTOS - photos.length - processing)
    } catch (error) {
      // 피커의 예외는 영어 디버그 문장이다(예: 카메라가 없는 기기). 화면에는 싣지 않는다.
      console.warn('사진 고르기를 열지 못함:', error)
      Alert.alert(
        '사진을 열지 못했어요',
        source === 'camera' ? '이 기기에서는 카메라를 쓸 수 없어요.' : '잠시 후 다시 시도해주세요.',
      )
      return
    }
    if (uris.length === 0) return
    setProcessing((n) => n + uris.length)
    // 차례로 — 한꺼번에 하면 고해상도 다섯 장이 메모리에 동시에 풀린다.
    const added: PhotoEntry[] = []
    let failed = 0
    for (const uri of uris) {
      try {
        const photo = await processPhoto(uri)
        if (mounted.current) added.push({ kind: 'picked', photo })
        else photo.release()
      } catch (error) {
        // 모듈의 예외는 영어 디버그 문장이라 화면에 싣지 않는다 — 장수만 말한다(웹과 같다).
        console.warn('사진을 만들지 못함:', error)
        failed += 1
      } finally {
        discardPickedOriginal(uri)
        setProcessing((n) => n - 1)
      }
    }
    if (!mounted.current) {
      // 떠나기 전에 끝나 `added`에 들어간 사진도 받을 폼이 없다.
      for (const entry of added) if (entry.kind === 'picked') entry.photo.release()
      return
    }
    if (added.length > 0) onChange([...photosRef.current, ...added])
    if (failed > 0) {
      Alert.alert(
        '사진을 읽지 못했어요',
        `${failed}장은 불러오지 못했어요. 다른 사진으로 다시 시도해주세요.`,
      )
    }
  }

  function chooseSource() {
    Alert.alert('사진 추가', undefined, [
      { text: '사진 찍기', onPress: () => void add('camera') },
      { text: '앨범에서 고르기', onPress: () => void add('library') },
      { text: '취소', style: 'cancel' },
    ])
  }

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height }}>
      {tile > 0 &&
        photos.map((entry, index) => (
          <Tile
            key={keys[index]}
            entryKey={keys[index]}
            index={index}
            count={photos.length}
            grid={grid}
            photo={tilePhoto(entry, storedPhotos)}
            order={order}
            dragKey={dragKey}
            dragFrom={dragFrom}
            dragTo={dragTo}
            onDrop={drop}
            onAction={(action) => act(index, action)}
          />
        ))}
      {tile > 0 && showAddTile && (
        <AddTile
          grid={grid}
          index={photos.length}
          processing={processing > 0}
          onPress={chooseSource}
        />
      )}
    </View>
  )
}

function tilePhoto(
  entry: PhotoEntry,
  storedPhotos: ReadonlyMap<string, StoredPhoto | null> | undefined,
): StoredPhoto | null {
  // 고른 사진은 기기 안의 파일이라 그 주소가 곧 캐시 키다.
  if (entry.kind === 'picked') return { url: entry.photo.previewUrl, path: entry.photo.previewUrl }
  return storedPhotos?.get(entry.image.id) ?? null
}

interface TileProps {
  entryKey: string
  index: number
  count: number
  grid: Grid
  photo: StoredPhoto | null
  order: SharedValue<string[]>
  dragKey: SharedValue<string | null>
  dragFrom: SharedValue<number>
  dragTo: SharedValue<number>
  onDrop: (from: number, to: number) => void
  onAction: (action: string) => void
}

function Tile({
  entryKey,
  index,
  count,
  grid,
  photo,
  order,
  dragKey,
  dragFrom,
  dragTo,
  onDrop,
  onAction,
}: TileProps) {
  const start = slotOrigin(index, grid)
  const x = useSharedValue(start.x)
  const y = useSharedValue(start.y)
  const lifted = useSharedValue(false)

  // 끌리지 않는 사진은 서야 할 칸으로 미끄러진다 — 다른 사진이 끌리는 동안에도, 놓인 뒤에도.
  useAnimatedReaction(
    () => {
      const position = order.value.indexOf(entryKey)
      const dragging = dragKey.value
      if (dragging === entryKey || position < 0) return null
      const slot =
        dragging === null ? position : displaySlot(position, dragFrom.value, dragTo.value)
      return slotOrigin(slot, grid)
    },
    (target) => {
      if (target === null) return
      x.value = withTiming(target.x, { duration: 180 })
      y.value = withTiming(target.y, { duration: 180 })
    },
    [entryKey, grid.tile],
  )

  const pan = usePanGesture({
    activateAfterLongPress: 250,
    onActivate: () => {
      'worklet'
      const from = order.value.indexOf(entryKey)
      dragFrom.value = from
      dragTo.value = from
      dragKey.value = entryKey
      lifted.value = true
    },
    onUpdate: (event) => {
      'worklet'
      const origin = slotOrigin(dragFrom.value, grid)
      x.value = origin.x + event.translationX
      y.value = origin.y + event.translationY
      dragTo.value = slotAt(
        { x: x.value + grid.tile / 2, y: y.value + grid.tile / 2 },
        grid,
        order.value.length,
      )
    },
    onFinalize: () => {
      'worklet'
      if (dragKey.value !== entryKey) return
      const from = dragFrom.value
      const to = dragTo.value
      // 순서를 UI에서 먼저 바꾸고 끌기를 끝낸다 — 위의 반응이 이 사진을 새 칸으로 데려간다.
      order.value = moveItem(order.value, from, to)
      dragKey.value = null
      lifted.value = false
      scheduleOnRN(onDrop, from, to)
    },
  })

  const style = useAnimatedStyle(() => ({
    width: grid.tile,
    height: grid.tile,
    zIndex: lifted.value ? 10 : 0,
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { scale: withTiming(lifted.value ? 1.06 : 1, { duration: 120 }) },
    ],
  }))

  const cover = index === 0

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[styles.tile, style]}
        accessible
        accessibilityLabel={`사진 ${index + 1}${cover ? ', 대표' : ''}`}
        accessibilityHint="길게 눌러 끌면 순서가 바뀌어요."
        accessibilityActions={[
          ...(cover ? [] : [{ name: 'cover', label: '대표로' }]),
          ...(index > 0 ? [{ name: 'earlier', label: '앞으로' }] : []),
          ...(index < count - 1 ? [{ name: 'later', label: '뒤로' }] : []),
          { name: 'remove', label: '빼기' },
        ]}
        onAccessibilityAction={(event) => onAction(event.nativeEvent.actionName)}
      >
        <SquarePhoto photo={photo} />
        {cover && (
          <View style={styles.coverBadge}>
            <Text style={styles.coverLabel}>대표</Text>
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`사진 ${index + 1} 빼기`}
          hitSlop={6}
          onPress={() => onAction('remove')}
          style={styles.remove}
        >
          <Text style={styles.removeGlyph}>✕</Text>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  )
}

function AddTile({
  grid,
  index,
  processing,
  onPress,
}: {
  grid: Grid
  index: number
  processing: boolean
  onPress: () => void
}) {
  const { theme } = useUnistyles()
  const origin = slotOrigin(index, grid)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={processing ? '사진을 준비하는 중' : '사진 추가'}
      accessibilityState={{ busy: processing, disabled: processing }}
      disabled={processing}
      onPress={onPress}
      style={({ pressed }) => [
        styles.add,
        {
          width: grid.tile,
          height: grid.tile,
          transform: [{ translateX: origin.x }, { translateY: origin.y }],
        },
        pressed && styles.pressed,
      ]}
    >
      {processing ? (
        <ActivityIndicator color={theme.colors.fg.muted} />
      ) : (
        <Text style={styles.addLabel}>＋ 사진</Text>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create((theme) => ({
  tile: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  coverBadge: {
    position: 'absolute',
    left: theme.space(1.5),
    bottom: theme.space(1.5),
    paddingHorizontal: theme.space(2),
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: theme.colors.overlay.scrim,
  },
  coverLabel: {
    ...theme.text.caption,
    color: theme.colors.overlay.fg,
  },
  remove: {
    position: 'absolute',
    top: theme.space(1),
    right: theme.space(1),
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.overlay.scrim,
  },
  removeGlyph: {
    fontSize: 12,
    color: theme.colors.overlay.fg,
  },
  add: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: theme.radii.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: theme.colors.border.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: {
    ...theme.text.label,
    color: theme.colors.fg.muted,
  },
  pressed: {
    opacity: 0.6,
  },
}))
