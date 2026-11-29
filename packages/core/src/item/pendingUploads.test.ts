import { describe, expect, it, vi } from 'vitest'

import { addPending, forgetPendingUploads, getPending } from './pendingUploads'
import type { UploadablePhoto } from './photo'

function photo(release: () => void): UploadablePhoto {
  const body = new ArrayBuffer(0)
  return { full: body, thumb: body, width: 1, height: 1, ext: 'webp', previewUrl: 'p', release }
}

describe('forgetPendingUploads', () => {
  it('전부 지우고 사진을 놓는다', () => {
    const release = vi.fn()
    for (const tempId of ['a', 'b']) {
      addPending({
        tempId,
        draft: { title: tempId, categoryId: 'top.tshirt_short' },
        photos: [photo(release)],
        userId: 'u1',
        state: 'failed',
      })
    }

    forgetPendingUploads()

    expect(getPending('a')).toBeUndefined()
    expect(getPending('b')).toBeUndefined()
    // 놓지 않으면 웹은 object URL이, 네이티브는 임시 파일이 남는다.
    expect(release).toHaveBeenCalledTimes(2)
  })
})
