import { assertEquals } from 'jsr:@std/assert@1.0.19'

import {
  fetchImages,
  type FetchDeps,
  isFetchableImageUrl,
  isPublicIp,
  readCapped,
  sniffImage,
} from './images.ts'

Deno.test('isFetchableImageUrl: 공개 https 도메인만', () => {
  assertEquals(isFetchableImageUrl('https://image.msscdn.net/a.jpg'), true)
  for (const url of [
    'http://image.msscdn.net/a.jpg',
    'https://127.0.0.1/a.jpg',
    'https://[::1]/a.jpg',
    'https://localhost/a.jpg',
    'https://localhost./a.jpg',
    'https://metadata.google.internal./a',
    'https://kubernetes.default.svc/a',
    'https://user:pw@image.msscdn.net/a.jpg',
    'https://image.msscdn.net:8443/a.jpg',
    'not a url',
  ]) {
    assertEquals(isFetchableImageUrl(url), false, url)
  }
})

Deno.test('isPublicIp: 공개되지 않은 대역을 거절한다', () => {
  for (const ip of ['13.124.1.1', '2600:1f18::1']) assertEquals(isPublicIp(ip), true, ip)
  for (const ip of [
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.0.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
  ]) {
    assertEquals(isPublicIp(ip), false, ip)
  }
})

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])
const WEBP = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')

Deno.test('sniffImage: 헤더가 아니라 바이트로', () => {
  assertEquals(sniffImage(JPEG), 'image/jpeg')
  assertEquals(sniffImage(WEBP), 'image/webp')
  assertEquals(sniffImage(new TextEncoder().encode('<!doctype html>')), null)
})

/** 주소마다 정한 응답과 DNS 답을 돌려주는 가짜 네트워크. */
function fakeNet(
  responses: Record<string, () => Response>,
  dns: Record<string, string[]> = {},
): FetchDeps {
  return {
    fetch: (input) => Promise.resolve(responses[String(input)]()),
    resolve: (host) => Promise.resolve(dns[host] ?? ['13.124.1.1']),
  }
}

Deno.test('fetchImages: 형식은 바이트로 정하고, 이미지가 아닌 것과 큰 것은 그 자리만 비운다', async () => {
  const images = await fetchImages(
    ['https://a.example/webp', 'https://a.example/html', 'https://a.example/big'],
    fakeNet({
      // 헤더는 jpeg라고 하지만 webp다
      'https://a.example/webp': () =>
        new Response(WEBP, { headers: { 'content-type': 'image/jpeg' } }),
      'https://a.example/html': () =>
        new Response('<html>', { headers: { 'content-type': 'image/jpeg' } }),
      'https://a.example/big': () =>
        new Response(JPEG, {
          headers: { 'content-type': 'image/jpeg', 'content-length': String(4 * 1024 * 1024) },
        }),
    }),
  )
  assertEquals(images[0]?.mediaType, 'image/webp')
  assertEquals(images.slice(1), [null, null])
})

Deno.test('fetchImages: 리다이렉트도, 내부 주소로 풀리는 이름도 매번 다시 본다', async () => {
  const images = await fetchImages(
    ['https://a.example/to-local', 'https://a.example/to-rebound', 'https://rebound.example/a'],
    fakeNet(
      {
        'https://a.example/to-local': () =>
          new Response(null, { status: 302, headers: { location: 'https://localhost/a' } }),
        'https://a.example/to-rebound': () =>
          new Response(null, { status: 302, headers: { location: 'https://rebound.example/a' } }),
        'https://rebound.example/a': () =>
          new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } }),
        // 검사를 건너뛰면 여기서 사진을 받아 버린다
        'https://localhost/a': () =>
          new Response(JPEG, { headers: { 'content-type': 'image/jpeg' } }),
      },
      { 'rebound.example': ['169.254.169.254'] },
    ),
  )
  assertEquals(images, [null, null, null])
})

Deno.test('readCapped: 상한을 넘는 본문은 길이를 밝히지 않아도 끊는다', async () => {
  const chunked = () =>
    new Request('https://a.example', {
      method: 'POST',
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(6))
          controller.enqueue(new Uint8Array(6))
          controller.close()
        },
      }),
    })
  assertEquals(await readCapped(chunked(), 10), null)
  assertEquals((await readCapped(chunked(), 12))?.byteLength, 12)
})
