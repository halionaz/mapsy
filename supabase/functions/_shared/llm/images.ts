import { encodeBase64 } from 'jsr:@std/encoding@1.0.10/base64'

import type { LlmImage } from './types.ts'

/**
 * 앱이 보낸 사진 주소를 서버가 받아 base64로 싣는다. 주소를 회사에 그대로 넘기지 않는 것은
 * 쇼핑몰 CDN이 회사의 수집기를 막을 수 있고, 회사마다 주소 입력을 받는 방식이 달라서다.
 *
 * 주소는 사용자 기기가 보낸 것이라 서버가 대신 여는 통로가 된다(SSRF). 그래서 https와 공개
 * 도메인만, 이름이 공개 주소로 풀리는 것만, 리다이렉트는 매번 다시 검사하고, 크기·시간·형식을
 * 묶는다. DNS 리바인딩(검사와 연결 사이에 답이 바뀌는 것)까지는 막지 못한다 — 막으려면 나가는
 * 요청을 프록시로 보내야 한다.
 */

/**
 * 사진 한 장의 상한. 다섯 장이 모두 이만하면 base64로 20MB라 Gemini의 인라인 요청 한도로 알려진
 * 20MB(확인 못 함)에 닿는다. 평가 세트에서 받은 사진 263장 중 2MB를 넘는 것은 13장이었다. 더
 * 낮추면 그 사진들을 잃는다 — 걸리면 서버에서 줄이는 쪽으로 간다.
 */
const MAX_BYTES = 3 * 1024 * 1024
const TIMEOUT_MS = 5000
const MAX_REDIRECTS = 3

export function isFetchableImageUrl(value: string): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false
  if (url.port && url.port !== '443') return false
  // "localhost."처럼 끝에 점을 붙인 이름도 같은 이름이다.
  const host = url.hostname.toLowerCase().replace(/\.+$/, '')
  // IP 리터럴(IPv4, [IPv6])과 점 없는 이름, 내부용 이름은 받지 않는다.
  if (host.startsWith('[') || /^[\d.]+$/.test(host) || !host.includes('.')) return false
  return !/(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|svc)$/.test(host)
}

/** 사설·루프백·링크로컬·CGNAT·멀티캐스트 같은 공개되지 않은 주소. */
export function isPublicIp(ip: string): boolean {
  const v4 = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b < 128) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b < 32) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    )
  }
  const v6 = ip.toLowerCase()
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return isPublicIp(mapped[1])
  return !(
    v6 === '::' ||
    v6 === '::1' ||
    v6.startsWith('::ffff:') ||
    v6.startsWith('64:ff9b:') ||
    /^f[cd]/.test(v6) ||
    /^fe[89ab]/.test(v6) ||
    v6.startsWith('ff')
  )
}

export interface FetchDeps {
  fetch: typeof fetch
  /** 이름의 A·AAAA 주소들. */
  resolve: (host: string, signal: AbortSignal) => Promise<string[]>
}

const DEFAULT_DEPS: FetchDeps = {
  fetch: (input, init) => fetch(input, init),
  async resolve(host, signal) {
    const answers = await Promise.allSettled([
      Deno.resolveDns(host, 'A', { signal }),
      Deno.resolveDns(host, 'AAAA', { signal }),
    ])
    return answers.flatMap((answer) => (answer.status === 'fulfilled' ? answer.value : []))
  },
}

/** 하나라도 실패하면 그 자리는 null — 번호가 앱의 후보 목록과 맞아야 한다. */
export function fetchImages(urls: string[], deps = DEFAULT_DEPS): Promise<(LlmImage | null)[]> {
  return Promise.all(urls.map((url) => fetchImage(url, deps).catch(() => null)))
}

async function fetchImage(url: string, deps: FetchDeps): Promise<LlmImage | null> {
  // 이름 풀기·리다이렉트·받기를 모두 합쳐 이 시간 안에.
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let current = url
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isFetchableImageUrl(current)) return null
    const addresses = await deps.resolve(new URL(current).hostname, signal)
    if (addresses.length === 0 || !addresses.every(isPublicIp)) return null

    const response = await deps.fetch(current, { redirect: 'manual', signal })
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel()
      const location = response.headers.get('location')
      if (!location) return null
      current = new URL(location, current).href
      continue
    }
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) {
      await response.body?.cancel()
      return null
    }
    const bytes = await readCapped(response, MAX_BYTES)
    // 헤더가 아니라 바이트로 형식을 정한다 — CDN이 webp를 image/jpeg라고 보내면 회사가 요청
    // 전체를 거절해, 나머지 사진까지 잃는다.
    const mediaType = bytes && sniffImage(bytes)
    if (!mediaType) return null
    return { mediaType, data: encodeBase64(bytes) }
  }
  return null
}

/** 세 회사가 모두 받는 형식만. AVIF·HEIC 등은 null. */
export function sniffImage(bytes: Uint8Array): LlmImage['mediaType'] | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end))
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png'
  if (ascii(0, 4) === 'GIF8') return 'image/gif'
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}

/** 본문을 `limit` 바이트까지만 읽는다. 넘으면 null — 요청 본문에도 쓴다. */
export async function readCapped(
  response: Pick<Response, 'headers' | 'body'>,
  limit: number,
): Promise<Uint8Array | null> {
  const declared = Number(response.headers.get('content-length'))
  if (declared > limit) {
    await response.body?.cancel()
    return null
  }
  const reader = response.body?.getReader()
  if (!reader) return null
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}
