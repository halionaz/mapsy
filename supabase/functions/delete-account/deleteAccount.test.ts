import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19'

import { type AccountAdmin, BUCKET, deleteAccount } from './deleteAccount.ts'

/** 경로 → 내용 없는 파일. 폴더는 경로에서 저절로 생긴다. */
function fakeAdmin(files: string[], failures: { remove?: boolean; deleteUser?: boolean } = {}) {
  const stored = new Set(files)
  const calls: string[] = []

  const admin: AccountAdmin = {
    storage: {
      from(bucket) {
        assertEquals(bucket, BUCKET)
        return {
          async list(folder, { limit, offset }) {
            const children = new Map<string, string | null>()
            for (const path of stored) {
              if (!path.startsWith(`${folder}/`)) continue
              const [name, ...rest] = path.slice(folder.length + 1).split('/')
              children.set(name, rest.length > 0 ? null : `id-${name}`)
            }
            const entries = [...children].map(([name, id]) => ({ name, id }))
            return { data: entries.slice(offset, offset + limit), error: null }
          },
          async remove(paths) {
            calls.push(`remove:${paths.length}`)
            if (failures.remove) return { data: null, error: { message: 'boom' } }
            for (const path of paths) stored.delete(path)
            return { data: paths, error: null }
          },
        }
      },
    },
    auth: {
      admin: {
        async deleteUser(id) {
          calls.push(`deleteUser:${id}`)
          return failures.deleteUser
            ? { data: null, error: { message: 'boom' } }
            : { data: {}, error: null }
        },
      },
    },
  }
  return { admin, stored, calls }
}

Deno.test('그 사람 폴더 아래의 사진을 전부 지우고 나서 계정을 지운다', async () => {
  const { admin, stored, calls } = fakeAdmin([
    'u1/item1/a.webp',
    'u1/item1/a_thumb.webp',
    'u1/item2/b.webp',
    // 행이 생기기 전에 실패한 업로드가 남긴 것도 그 사람의 것이다.
    'u1/orphan/c.webp',
    'u2/item9/z.webp',
  ])

  await deleteAccount(admin, 'u1')

  assertEquals([...stored], ['u2/item9/z.webp'])
  assertEquals(calls, ['remove:4', 'deleteUser:u1'])
})

Deno.test('1000개를 넘으면 나눠 지운다', async () => {
  const files = Array.from({ length: 1500 }, (_, i) => `u1/item/${i}.webp`)
  const { admin, stored, calls } = fakeAdmin(files)

  await deleteAccount(admin, 'u1')

  assertEquals(stored.size, 0)
  assertEquals(calls, ['remove:1000', 'remove:500', 'deleteUser:u1'])
})

Deno.test('사진을 못 지우면 계정을 남긴다 — 다시 시도할 수 있게', async () => {
  const { admin, calls } = fakeAdmin(['u1/item/a.webp'], { remove: true })

  await assertRejects(() => deleteAccount(admin, 'u1'))

  assertEquals(calls, ['remove:1'])
})

Deno.test('사진이 없어도 계정은 지운다', async () => {
  const { admin, calls } = fakeAdmin([])

  await deleteAccount(admin, 'u1')

  assertEquals(calls, ['deleteUser:u1'])
})

Deno.test('계정을 지운 뒤 그 사이 착지한 업로드도 지운다', async () => {
  const { admin, stored, calls } = fakeAdmin(['u1/item/a.webp'])
  // 계정 삭제 순간에 늦은 업로드 하나가 들어온다.
  const deleteUser = admin.auth.admin.deleteUser
  admin.auth.admin.deleteUser = async (id) => {
    stored.add('u1/late/b.webp')
    return deleteUser(id)
  }

  await deleteAccount(admin, 'u1')

  assertEquals(stored.size, 0)
  assertEquals(calls, ['remove:1', 'deleteUser:u1', 'remove:1'])
})

Deno.test('계정을 지운 뒤의 재정리가 실패해도 삭제는 성공이다', async () => {
  const { admin, calls } = fakeAdmin([])
  const bucket = admin.storage.from(BUCKET)
  let lists = 0
  admin.storage.from = () => ({
    ...bucket,
    // 첫 목록(삭제 전)은 되고, 둘째(삭제 뒤)는 실패한다.
    list: (folder, options) =>
      ++lists === 1
        ? bucket.list(folder, options)
        : Promise.resolve({ data: null, error: { message: 'boom' } }),
  })
  const warn = console.warn
  console.warn = () => {}
  try {
    await deleteAccount(admin, 'u1')
  } finally {
    console.warn = warn
  }

  assertEquals(calls, ['deleteUser:u1'])
})
