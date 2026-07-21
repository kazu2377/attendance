begin;

-- Vercel Serverless の複数インスタンス間で共有するログイン試行バケット。
-- IPアドレスの生値は保存せず、アプリケーション側でHMAC-SHA256化した値だけを
-- 主キーにする。ログインIDをキーに含めないため、429応答からアカウントの存在を
-- 推測できない。
create table if not exists public.login_rate_limits (
  ip_hash text primary key
    check (ip_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null default now(),
  attempt_count integer not null default 0
    check (attempt_count >= 0),
  blocked_until timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists login_rate_limits_updated_at_idx
  on public.login_rate_limits(updated_at);

alter table public.login_rate_limits enable row level security;
revoke all on table public.login_rate_limits from anon, authenticated;

create or replace function public.consume_login_rate_limit(
  p_ip_hash text,
  p_max_attempts integer default 30,
  p_window_seconds integer default 900,
  p_block_seconds integer default 900
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_bucket public.login_rate_limits%rowtype;
  v_next_count integer;
  v_retry_after integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid IP hash' using errcode = '22023';
  end if;
  if p_max_attempts not between 5 and 1000
    or p_window_seconds not between 60 and 86400
    or p_block_seconds not between 60 and 86400
  then
    raise exception 'invalid rate limit settings' using errcode = '22023';
  end if;

  insert into public.login_rate_limits (
    ip_hash,
    window_started_at,
    attempt_count,
    updated_at
  )
  values (p_ip_hash, v_now, 0, v_now)
  on conflict (ip_hash) do nothing;

  select *
  into v_bucket
  from public.login_rate_limits
  where ip_hash = p_ip_hash
  for update;

  if v_bucket.blocked_until is not null and v_bucket.blocked_until > v_now then
    v_retry_after := greatest(
      1,
      ceil(extract(epoch from (v_bucket.blocked_until - v_now)))::integer
    );
    update public.login_rate_limits
    set updated_at = v_now
    where ip_hash = p_ip_hash;
    return jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', v_retry_after,
      'audit_event', false
    );
  end if;

  if v_bucket.window_started_at + make_interval(secs => p_window_seconds) <= v_now then
    update public.login_rate_limits
    set window_started_at = v_now,
        attempt_count = 1,
        blocked_until = null,
        updated_at = v_now
    where ip_hash = p_ip_hash;
    return jsonb_build_object(
      'allowed', true,
      'retry_after_seconds', 0,
      'audit_event', false
    );
  end if;

  v_next_count := v_bucket.attempt_count + 1;
  if v_next_count > p_max_attempts then
    update public.login_rate_limits
    set attempt_count = v_next_count,
        blocked_until = v_now + make_interval(secs => p_block_seconds),
        updated_at = v_now
    where ip_hash = p_ip_hash;
    return jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', p_block_seconds,
      'audit_event', true
    );
  end if;

  update public.login_rate_limits
  set attempt_count = v_next_count,
      blocked_until = null,
      updated_at = v_now
  where ip_hash = p_ip_hash;

  return jsonb_build_object(
    'allowed', true,
    'retry_after_seconds', 0,
    'audit_event', false
  );
end;
$$;

revoke all on function public.consume_login_rate_limit(
  text,
  integer,
  integer,
  integer
) from public, anon, authenticated;

grant execute on function public.consume_login_rate_limit(
  text,
  integer,
  integer,
  integer
) to service_role;

commit;
