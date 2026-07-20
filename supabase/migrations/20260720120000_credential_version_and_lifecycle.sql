begin;

-- ---------------------------------------------------------------------------
-- 1. credential_version の導入
--    app_users 側が「現在の資格情報世代」、app_sessions 側が「発行時点の
--    スナップショット」。両者が一致するセッションだけを有効とみなすことで、
--    パスワード変更・停止・権限変更などで credential_version を増やすと、
--    既存セッションが次回リクエスト時に一括失効する。
-- ---------------------------------------------------------------------------
alter table public.app_users
  add column if not exists credential_version integer not null default 1;

alter table public.app_sessions
  add column if not exists credential_version integer not null default 1;

-- ---------------------------------------------------------------------------
-- 2. LOGIN-TOCTOU 対策
--    ログイン時のセッション発行を SECURITY DEFINER 関数に集約する。
--    呼び出し側（login route）はパスワード照合に使ったスナップショットの
--    credential_version を渡す。この関数は対象行を FOR UPDATE でロックして
--    最新の status / credential_version を再取得し、照合時から変化していれば
--    セッションを発行しない。これにより「照合 → 発行」の隙間に停止・権限変更・
--    パスワード再設定が割り込んでも、古い資格情報に基づくセッションが生き
--    残らない。既存の create_student_with_enrollment 等と同じ DB 関数スタイル。
-- ---------------------------------------------------------------------------
create or replace function public.issue_login_session(
  p_user_id uuid,
  p_expected_credential_version integer,
  p_token_hash text,
  p_expires_at timestamptz,
  p_user_agent text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.app_users%rowtype;
  v_session_id uuid;
begin
  -- 対象ユーザー行をロックし、照合と発行の間で status / credential_version が
  -- 変化しないようにする（TOCTOU ウィンドウを閉じる）。
  select *
  into v_user
  from public.app_users
  where id = p_user_id
  for update;

  if not found or v_user.status <> 'active' then
    raise exception 'account not eligible for login' using errcode = '42501';
  end if;

  -- 呼び出し側はこの credential_version のスナップショットでパスワードを
  -- 照合している。照合後に世代が進んでいれば（パスワード再設定・停止・権限
  -- 変更などが割り込んだ）、その照合は陳腐化しているため発行を拒否する。
  if v_user.credential_version <> p_expected_credential_version then
    raise exception 'credentials changed during login' using errcode = '40001';
  end if;

  update public.app_users
  set failed_login_count = 0,
      locked_until = null,
      last_login_at = now()
  where id = p_user_id;

  insert into public.app_sessions (
    user_id,
    token_hash,
    expires_at,
    user_agent,
    credential_version
  )
  values (
    p_user_id,
    p_token_hash,
    p_expires_at,
    p_user_agent,
    v_user.credential_version
  )
  returning id into v_session_id;

  insert into public.audit_logs (
    actor_user_id,
    action,
    resource_type,
    resource_id,
    metadata
  )
  values (
    p_user_id,
    'auth.login',
    'app_session',
    v_session_id::text,
    jsonb_build_object('credential_version', v_user.credential_version)
  );

  return jsonb_build_object(
    'session_id', v_session_id,
    'credential_version', v_user.credential_version,
    'login_id', v_user.login_id,
    'display_name', v_user.display_name,
    'role', v_user.role,
    'password_change_required', v_user.password_change_required
  );
end;
$$;

revoke all on function public.issue_login_session(
  uuid,
  integer,
  text,
  timestamptz,
  text
) from public, anon, authenticated;

grant execute on function public.issue_login_session(
  uuid,
  integer,
  text,
  timestamptz,
  text
) to service_role;

-- ---------------------------------------------------------------------------
-- 4. アカウントライフサイクル用 RPC
--    停止 / 修了 / 退校（status 変更）・権限変更（role）・管理者による
--    パスワード再設定を 1 トランザクションで実施し、いずれの操作でも
--    credential_version をインクリメントして全セッションを即失効させる。
-- ---------------------------------------------------------------------------
create or replace function public.manage_user_account(
  p_actor_user_id uuid,
  p_target_user_id uuid,
  p_action text,
  p_role text default null,
  p_password_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.app_users%rowtype;
  v_new_status text;
  v_new_role text;
  v_new_password_hash text;
  v_new_password_change_required boolean;
  v_removes_active_admin boolean;
  v_active_admin_count integer;
  v_audit_action text;
begin
  if not exists (
    select 1
    from public.app_users
    where id = p_actor_user_id
      and role = 'admin'
      and status = 'active'
  ) then
    raise exception 'admin authorization required' using errcode = '42501';
  end if;

  -- 自己操作ガード: 実行管理者が自分自身を停止・降格・再設定して、自分
  -- （および運用）を締め出す事故を防ぐ。自身に対する変更は別ルートを持たず、
  -- ここでは一律に禁止する。
  if p_actor_user_id = p_target_user_id then
    raise exception 'cannot target own account' using errcode = '42501';
  end if;

  if p_action not in (
    'suspend',
    'graduate',
    'withdraw',
    'set_role',
    'reset_password'
  ) then
    raise exception 'invalid action' using errcode = '22023';
  end if;

  select *
  into v_target
  from public.app_users
  where id = p_target_user_id
  for update;

  if not found then
    raise exception 'target user not found' using errcode = 'P0002';
  end if;

  v_new_status := v_target.status;
  v_new_role := v_target.role;
  v_new_password_hash := v_target.password_hash;
  v_new_password_change_required := v_target.password_change_required;

  if p_action = 'suspend' then
    v_new_status := 'suspended';
    v_audit_action := 'user.suspended';
  elsif p_action = 'graduate' then
    v_new_status := 'graduated';
    v_audit_action := 'user.graduated';
  elsif p_action = 'withdraw' then
    v_new_status := 'withdrawn';
    v_audit_action := 'user.withdrawn';
  elsif p_action = 'set_role' then
    if p_role is null or p_role not in ('student', 'admin') then
      raise exception 'invalid role' using errcode = '22023';
    end if;
    v_new_role := p_role;
    v_audit_action := 'user.role_changed';
  elsif p_action = 'reset_password' then
    if p_password_hash is null
      or p_password_hash !~ '^argon2id\$v=19\$'
      or length(p_password_hash) > 500
    then
      raise exception 'invalid password hash' using errcode = '22023';
    end if;
    v_new_password_hash := p_password_hash;
    -- 管理者が再設定したパスワードは暫定扱いとし、次回ログイン時に本人へ
    -- 変更を強制する。
    v_new_password_change_required := true;
    v_audit_action := 'user.password_reset';
  end if;

  -- 最後の現役管理者保護: 対象が唯一の active admin であるとき、その人物を
  -- active-admin 集合から外す変更（停止/修了/退校、または student への降格）は
  -- 拒否する。誰も管理できない状態を防ぐ。
  v_removes_active_admin :=
    (v_target.role = 'admin' and v_target.status = 'active')
    and (v_new_status <> 'active' or v_new_role <> 'admin');
  if v_removes_active_admin then
    select count(*)
    into v_active_admin_count
    from public.app_users
    where role = 'admin'
      and status = 'active';
    if v_active_admin_count <= 1 then
      raise exception 'cannot remove the last active admin' using errcode = '42501';
    end if;
  end if;

  -- 変更を適用し、常に credential_version を +1 する。既存セッションは
  -- 次回リクエスト時に version 不一致で失効する（即時の全セッション失効）。
  -- 併せてサーバー側でも revoked_at を立てて即クリーンアップする。
  update public.app_users
  set status = v_new_status,
      role = v_new_role,
      password_hash = v_new_password_hash,
      password_change_required = v_new_password_change_required,
      credential_version = credential_version + 1,
      failed_login_count = case
        when p_action = 'reset_password' then 0
        else failed_login_count
      end,
      locked_until = case
        when p_action = 'reset_password' then null
        else locked_until
      end
  where id = p_target_user_id;

  update public.app_sessions
  set revoked_at = now()
  where user_id = p_target_user_id
    and revoked_at is null;

  insert into public.audit_logs (
    actor_user_id,
    action,
    resource_type,
    resource_id,
    metadata
  )
  values (
    p_actor_user_id,
    v_audit_action,
    'app_user',
    p_target_user_id::text,
    jsonb_build_object(
      'action', p_action,
      'before', jsonb_build_object(
        'status', v_target.status,
        'role', v_target.role,
        'credential_version', v_target.credential_version
      ),
      'after', jsonb_build_object(
        'status', v_new_status,
        'role', v_new_role,
        'credential_version', v_target.credential_version + 1
      ),
      'password_reset', p_action = 'reset_password'
    )
  );

  return jsonb_build_object(
    'user_id', p_target_user_id,
    'status', v_new_status,
    'role', v_new_role,
    'password_change_required', v_new_password_change_required,
    'credential_version', v_target.credential_version + 1
  );
end;
$$;

revoke all on function public.manage_user_account(
  uuid,
  uuid,
  text,
  text,
  text
) from public, anon, authenticated;

grant execute on function public.manage_user_account(
  uuid,
  uuid,
  text,
  text,
  text
) to service_role;

-- ---------------------------------------------------------------------------
-- 5. セルフ（初期）パスワード変更と credential_version 方式の整合
--    本人のパスワード変更成功時も credential_version を +1 し、全セッション
--    失効を version 方式に一致させる。既存の revoked_at 一括失効も維持。
-- ---------------------------------------------------------------------------
create or replace function public.change_initial_password(
  p_user_id uuid,
  p_current_password_hash text,
  p_new_password_hash text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.app_users%rowtype;
begin
  if p_current_password_hash is null
    or p_new_password_hash is null
    or p_new_password_hash !~ '^argon2id\$v=19\$'
    or length(p_new_password_hash) > 500
  then
    raise exception 'invalid password hash' using errcode = '22023';
  end if;

  select *
  into v_user
  from public.app_users
  where id = p_user_id
    and status = 'active'
  for update;

  if not found then
    raise exception 'active user not found' using errcode = '42501';
  end if;

  if not v_user.password_change_required then
    raise exception 'password change is not required' using errcode = '22023';
  end if;

  if v_user.password_hash <> p_current_password_hash then
    raise exception 'password changed concurrently' using errcode = '40001';
  end if;

  update public.app_users
  set password_hash = p_new_password_hash,
      password_change_required = false,
      password_changed_at = now(),
      credential_version = credential_version + 1,
      failed_login_count = 0,
      locked_until = null
  where id = p_user_id;

  update public.app_sessions
  set revoked_at = now()
  where user_id = p_user_id
    and revoked_at is null;

  insert into public.audit_logs (
    actor_user_id,
    action,
    resource_type,
    resource_id,
    metadata
  )
  values (
    p_user_id,
    'auth.initial_password_changed',
    'app_user',
    p_user_id::text,
    jsonb_build_object('all_sessions_revoked', true)
  );

  return true;
end;
$$;

revoke all on function public.change_initial_password(
  uuid,
  text,
  text
) from public, anon, authenticated;

grant execute on function public.change_initial_password(
  uuid,
  text,
  text
) to service_role;

commit;
