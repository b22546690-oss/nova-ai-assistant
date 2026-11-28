-- Atomic per-user rate limiting for AI requests.
create table if not exists public.ai_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null default 0,
  primary key (user_id, window_started_at)
);
alter table public.ai_rate_limits enable row level security;
-- No browser policies: only trusted server code invokes the function.

create or replace function public.consume_nova_rate_limit(
  p_user_id uuid,
  p_limit integer default 30,
  p_window_seconds integer default 60
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz;
  v_count integer;
begin
  if p_user_id is null or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;
  v_window := to_timestamp(floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds);
  insert into public.ai_rate_limits(user_id, window_started_at, request_count)
  values (p_user_id, v_window, 1)
  on conflict (user_id, window_started_at)
  do update set request_count = public.ai_rate_limits.request_count + 1
  returning request_count into v_count;
  return v_count <= p_limit;
end;
$$;
revoke all on function public.consume_nova_rate_limit(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_nova_rate_limit(uuid, integer, integer) to service_role;
