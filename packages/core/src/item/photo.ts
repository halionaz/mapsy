/**
 * 올리는 사진의 본문 — 웹은 `Blob`, 네이티브는 파일에서 읽은 `ArrayBuffer`.
 *
 * Supabase의 `upload` 인자 타입을 그대로 가져오지 않고 모양으로 적는다. 그쪽은 `Blob`·`File`·
 * `Buffer` 같은 DOM·Node 이름의 유니온이라, 그 이름을 모르는 core(DOM 없음)에서는 통째로 `any`가
 * 되어 아무것도 검사하지 않았다 — `{ uri }`를 넘겨도 컴파일됐다. `Blob`은 아래 세 번째 모양을
 * 만족한다.
 */
export type PhotoBody =
  | ArrayBuffer
  | ArrayBufferView
  | { readonly size: number; readonly type: string; arrayBuffer(): Promise<ArrayBuffer> }

/**
 * 고른 사진 한 장을 올릴 수 있게 만든 것 — 원본(긴 변 1280px)과 정사각 썸네일(400px) 두 벌
 * (PRD §7).
 *
 * 만드는 법은 플랫폼마다 다르다. 웹은 캔버스(워커)로, 네이티브는 expo-image-manipulator로
 * 만든다. core는 그 결과만 안다 — 올리는 법, 폼의 사진 목록, 업로드 대기열이 이것을 받는다.
 */
export interface UploadablePhoto {
  full: PhotoBody
  thumb: PhotoBody
  /** `full`의 크기. 상세 화면이 자리를 미리 잡는 데 쓴다. */
  width: number
  height: number
  /** 실제로 인코딩된 것과 맞는 확장자. */
  ext: 'webp' | 'jpg'
  /**
   * 올라가기 전 화면에 바로 보일 주소 — 웹은 object URL, 네이티브는 `file://`. 폼에서 이 사진의
   * 정체로도 쓴다(`photoEntryKey`).
   */
  previewUrl: string
  /** 미리보기가 잡은 것을 놓는다(object URL 반납, 임시 파일 삭제). 두 번 불려도 된다. */
  release(): void
}

export function contentTypeOf(ext: UploadablePhoto['ext']): string {
  return ext === 'webp' ? 'image/webp' : 'image/jpeg'
}
