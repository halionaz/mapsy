-- Per-user daily ceiling on the `import-product` edge function, which spends
-- money on every call (an LLM judgment of a shopping page).
--
-- The counter lives in `private`, out of PostgREST's reach: no client reads or
-- writes it. The only way in is `take_import_product_call`, which only
-- `service_role` (the edge function) may execute.

create table if not exists private.import_product_calls (
  user_id uuid    not null references auth.users (id) on delete cascade,
  -- Korean calendar day. The ceiling resets at midnight in Seoul, which is when
  -- a person using the app thinks "today" ends — not at 09:00 KST (UTC midnight).
  day     date    not null,
  calls   integer not null,
  primary key (user_id, day)
);

comment on table private.import_product_calls is
  'Calls to the import-product edge function per user per Seoul day. Written only by take_import_product_call.';

/**
 * Counts one call and says whether it fits under the day's ceiling.
 *
 * One statement, so two calls racing at the ceiling cannot both pass: the
 * conflicting insert takes the row lock and the `where` re-reads the count.
 * A refused call is not counted.
 *
 * Rows are never pruned. One row per user per day of use is small enough that
 * pruning would cost more attention than storage; if it ever matters, delete
 * rows older than a week here.
 */
create or replace function public.take_import_product_call(p_user_id uuid, p_daily_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_calls integer;
begin
  if p_daily_limit < 1 then
    return false;
  end if;

  insert into private.import_product_calls as c (user_id, day, calls)
  values (p_user_id, (now() at time zone 'Asia/Seoul')::date, 1)
  on conflict (user_id, day) do update
    set calls = c.calls + 1
    where c.calls < p_daily_limit
  returning c.calls into v_calls;

  return v_calls is not null;
end;
$$;

-- Supabase grants EXECUTE on new public functions to anon and authenticated by
-- default. Either could then spend another user's allowance by passing their id.
revoke all on function public.take_import_product_call(uuid, integer) from public, anon, authenticated;
grant execute on function public.take_import_product_call(uuid, integer) to service_role;
