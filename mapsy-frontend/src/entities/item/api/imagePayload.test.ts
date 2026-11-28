import { describe, expect, it } from 'vitest'
import type { ItemImage } from '@mapsy/core/item'
import type { ProcessedPhoto } from '@/shared/lib/image'
import type { PhotoEntry } from '../model/photoEntries'
import { toImagePayload } from './imagePayload'

describe('toImagePayload', () => {
  const uploaded = [
    { id: 'new1', path: 'p/new1.webp', thumb_path: 'p/new1_thumb.webp', width: 1, height: 1 },
    { id: 'new2', path: 'p/new2.webp', thumb_path: 'p/new2_thumb.webp', width: 2, height: 2 },
  ]

  function stored(id: string): PhotoEntry {
    return { kind: 'stored', image: { id } as ItemImage }
  }

  function picked(previewUrl: string): PhotoEntry {
    return { kind: 'picked', photo: { previewUrl } as ProcessedPhoto }
  }

  it('폼 순서를 지키고 고른 항목마다 자기 업로드를 건넨다', () => {
    // 이 배열의 위치가 *곧* 함수가 쓰는 sort_order라, 맞는 행을 틀린 순서로 실은
    // payload는 아무도 고르지 않은 순서로 사진을 저장한다 — 그리고 아무것도 실패하지 않는다.
    const payload = toImagePayload(
      [picked('blob:a'), stored('old1'), picked('blob:b'), stored('old2')],
      uploaded,
    )

    expect(payload).toEqual([uploaded[0], { id: 'old1' }, uploaded[1], { id: 'old2' }])
  })

  it('저장본은 id만 보낸다 — 행을 다시 쓸 수 있는 것은 아무것도', () => {
    expect(toImagePayload([stored('old1')], [])).toEqual([{ id: 'old1' }])
  })
})
