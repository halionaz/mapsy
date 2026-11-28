import { removeObjects } from '../storage'
import { getSupabase } from '../supabase'
import type { ItemStatus } from './types'

/**
 * 사진이 없는 옷 쓰기의 Supabase 접근 — 즐겨찾기, 처분, 삭제. 등록·편집은 사진을 올려야 해서
 * 아직 웹(`entities/item/api/itemApi.ts`)에 있다.
 *
 * 갱신에는 소유자 조건이 없다. 정책이 이미 모든 행을 auth.uid()로 좁히고, 클라이언트에서
 * 그것을 되풀이하면 보안이 DB가 아니라 여기 있는 것처럼 보인다.
 *
 * **삭제만 예외다** — `.eq('user_id', …)`를 더한다. RLS를 의심해서가 아니라, 실수를 되돌릴 수
 * 없는 쿼리이기 때문이다. 나머지와 일관되게 "정리"하지 말 것.
 */

export async function setFavorite(id: string, isFavorite: boolean): Promise<void> {
  const { error } = await getSupabase()
    .from('items')
    .update({ is_favorite: isFavorite })
    .eq('id', id)
  if (error) throw error
}

export async function setStatus(id: string, status: ItemStatus): Promise<void> {
  const { error } = await getSupabase().from('items').update({ status }).eq('id', id)
  if (error) throw error
}

/**
 * 옷과 그 사진 행, 스토리지 객체를 지운다.
 *
 * 경로를 먼저 읽고, 행을 지우고, 객체를 지운다.
 *
 * 스토리지를 먼저 비우는 쪽이 깔끔해 보이지만 더 나쁜 방향으로 실패한다. 객체를 지운 뒤
 * 행 삭제가 실패하면 사진은 영영 사라지고 옷은 깨진 이미지를 그린다. 이 순서가 남길 수
 * 있는 것은 고아 객체뿐이고, 그것은 버킷을 나열해 행과 맞춰보면 복구된다.
 */
export async function deleteItem(id: string, userId: string): Promise<void> {
  const supabase = getSupabase()

  const { data, error: listError } = await supabase
    .from('item_images')
    .select('path, thumb_path')
    .eq('item_id', id)
  if (listError) throw listError

  const paths = (data ?? []).flatMap((row) => [row.path, row.thumb_path])

  const { data: deleted, error } = await supabase
    .from('items')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .select('id')
  if (error) throw error

  // PostgREST는 "아무것도 안 맞음"을 에러로 부르지 않는다. 행을 돌려받지 않으면 하나도
  // 못 지운 삭제가 성공으로 보고되고, 호출부는 그대로 움직인다 — 카드가 캐시에서
  // 빠지고 화면이 떠나고, 다음 갱신에 옷이 설명 없이 되살아난다.
  if (!deleted?.length) throw new Error('삭제할 옷을 찾지 못했어요.')

  // 치명적이지 않다 — 요청받은 행은 사라졌다. 남은 객체는 용량을 먹을 뿐이고, 여기서
  // 실패하면 사용자에게 삭제가 안 됐다고 말하게 된다.
  await removeObjects(paths)
}
