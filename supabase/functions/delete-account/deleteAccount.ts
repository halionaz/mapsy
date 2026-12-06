/**
 * 계정 하나를 지운다 — 사진, 그리고 계정과 함께 캐스케이드되는 행 전부(옷·사진 행·착용 기록).
 *
 * 사진이 먼저다. `storage.objects`에는 `auth.users`로 가는 외래키가 없어 계정을 지워도 사진은
 * 남고, Supabase는 SQL로 그 행을 지우는 것을 막는다(Storage API로만). 순서를 뒤집으면 사진을 지우다
 * 실패했을 때 계정은 이미 없어 다시 시도할 사람이 없다. 이 순서면 실패해도 계정이 남아 같은 요청을
 * 다시 보낼 수 있고, 두 번째 시도는 남은 사진만 본다.
 *
 * Supabase 클라이언트를 받지 않고 쓰는 메서드만 적은 모양을 받는다 — Deno 밖(테스트)에서 돌리려고.
 */

/** 사진 버킷. 경로는 `{user_id}/{item_id}/{image_id}.webp`(`20260801000002_wardrobe_storage.sql`). */
export const BUCKET = 'wardrobe'

/** Storage의 `list`·`remove`가 한 번에 다루는 최대 수. */
const PAGE = 1000

type Result<T> = Promise<{ data: T | null; error: { message: string } | null }>

/** 폴더는 `id`가 null인 항목으로 온다. */
interface Entry {
  name: string
  id: string | null
}

export interface AccountAdmin {
  storage: {
    from(bucket: string): {
      list(path: string, options: { limit: number; offset: number }): Result<Entry[]>
      remove(paths: string[]): Result<unknown>
    }
  }
  auth: { admin: { deleteUser(id: string): Result<unknown> } }
}

export async function deleteAccount(admin: AccountAdmin, userId: string): Promise<void> {
  const bucket = admin.storage.from(BUCKET)
  await removeTree(bucket, userId)

  // `shouldSoftDelete`를 주지 않는다 — 완전 삭제. 유예는 MAPSY-35.
  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error) throw new Error(`계정 삭제 실패: ${error.message}`)

  // 한 번 더. 그 사이 착지한 업로드가 있을 수 있다 — Storage는 계정의 존재를 묻지 않고 JWT만 보며,
  // 지운 계정의 액세스 토큰도 만료까지는 살아 있다. 앱이 올리는 중에는 삭제를 막지만(`useDeleteAccountBlocked`)
  // 이미 출발한 요청은 막지 못한다. 계정은 이미 없으므로 여기서의 실패는 삭제를 되돌리지 않는다.
  try {
    await removeTree(bucket, userId)
  } catch (failure) {
    console.warn('계정 삭제 뒤 사진 재정리 실패', userId, failure)
  }
}

async function removeTree(bucket: Bucket, root: string): Promise<void> {
  const paths = await listTree(bucket, root)
  for (let start = 0; start < paths.length; start += PAGE) {
    const { error } = await bucket.remove(paths.slice(start, start + PAGE))
    if (error) throw new Error(`사진 삭제 실패: ${error.message}`)
  }
}

/**
 * 폴더 아래의 파일 전부. 옷 폴더에 든 사진만이 아니라 행이 생기기 전에 실패한 업로드가 남긴 것까지
 * — 경로가 사용자 폴더로 시작하면 다 그 사람의 것이다.
 */
type Bucket = ReturnType<AccountAdmin['storage']['from']>

async function listTree(bucket: Bucket, root: string): Promise<string[]> {
  const files: string[] = []
  const folders = [root]

  while (folders.length > 0) {
    const folder = folders.pop()!
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await bucket.list(folder, { limit: PAGE, offset })
      if (error) throw new Error(`사진 목록 실패: ${error.message}`)
      const entries = data ?? []
      for (const entry of entries) {
        const path = `${folder}/${entry.name}`
        if (entry.id === null) folders.push(path)
        else files.push(path)
      }
      if (entries.length < PAGE) break
    }
  }

  return files
}
