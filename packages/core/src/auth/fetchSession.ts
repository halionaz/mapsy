import type { Session } from '@supabase/supabase-js'

import { getSupabase } from '../supabase'

/** 저장된 토큰에서 읽은 현재 세션. 없으면 null. */
export async function fetchSession(): Promise<Session | null> {
  const { data, error } = await getSupabase().auth.getSession()
  if (error) throw error
  return data.session
}
