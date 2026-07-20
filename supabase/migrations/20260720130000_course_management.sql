begin;

-- 管理者のみが訓練コースを新規作成できる RPC。
-- DB 上でも管理者権限を再確認し、監査ログへ作成内容を記録する。
create or replace function public.create_training_course(
  p_actor_user_id uuid,
  p_name text,
  p_default_duration_months integer,
  p_default_absence_limit_days numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.training_courses%rowtype;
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

  if p_name is null
    or length(trim(p_name)) = 0
    or length(trim(p_name)) > 100
  then
    raise exception 'invalid course name' using errcode = '22023';
  end if;

  if p_default_duration_months is null
    or p_default_duration_months not between 1 and 60
  then
    raise exception 'invalid course duration' using errcode = '22023';
  end if;

  if p_default_absence_limit_days is null
    or p_default_absence_limit_days <= 0
    or p_default_absence_limit_days > 366
    or p_default_absence_limit_days * 2 <> trunc(p_default_absence_limit_days * 2)
  then
    raise exception 'invalid absence limit' using errcode = '22023';
  end if;

  insert into public.training_courses (
    name,
    default_duration_months,
    default_absence_limit_days
  )
  values (
    trim(p_name),
    p_default_duration_months,
    p_default_absence_limit_days
  )
  returning * into v_course;

  insert into public.audit_logs (
    actor_user_id,
    action,
    resource_type,
    resource_id,
    metadata
  )
  values (
    p_actor_user_id,
    'course.created',
    'training_course',
    v_course.id::text,
    jsonb_build_object('after', to_jsonb(v_course))
  );

  return to_jsonb(v_course);
end;
$$;

-- 管理者のみが既存コースを変更できる RPC。
-- 引数が null のフィールドは変更せず現状を維持する（PATCH セマンティクス）。
-- active フラグの切り替えで利用停止/再開を表現し、物理削除はしない。
-- 監査ログへ変更前後の全行を記録する。
create or replace function public.update_training_course(
  p_actor_user_id uuid,
  p_course_id uuid,
  p_name text default null,
  p_default_duration_months integer default null,
  p_default_absence_limit_days numeric default null,
  p_active boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before public.training_courses%rowtype;
  v_after public.training_courses%rowtype;
  v_name text;
  v_duration integer;
  v_absence numeric;
  v_active boolean;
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

  select *
  into v_before
  from public.training_courses
  where id = p_course_id
  for update;

  if not found then
    raise exception 'course not found' using errcode = 'P0002';
  end if;

  if p_name is not null then
    if length(trim(p_name)) = 0 or length(trim(p_name)) > 100 then
      raise exception 'invalid course name' using errcode = '22023';
    end if;
    v_name := trim(p_name);
  else
    v_name := v_before.name;
  end if;

  if p_default_duration_months is not null then
    if p_default_duration_months not between 1 and 60 then
      raise exception 'invalid course duration' using errcode = '22023';
    end if;
    v_duration := p_default_duration_months;
  else
    v_duration := v_before.default_duration_months;
  end if;

  if p_default_absence_limit_days is not null then
    if p_default_absence_limit_days <= 0
      or p_default_absence_limit_days > 366
      or p_default_absence_limit_days * 2 <> trunc(p_default_absence_limit_days * 2)
    then
      raise exception 'invalid absence limit' using errcode = '22023';
    end if;
    v_absence := p_default_absence_limit_days;
  else
    v_absence := v_before.default_absence_limit_days;
  end if;

  v_active := coalesce(p_active, v_before.active);

  update public.training_courses
  set
    name = v_name,
    default_duration_months = v_duration,
    default_absence_limit_days = v_absence,
    active = v_active
  where id = p_course_id
  returning * into v_after;

  insert into public.audit_logs (
    actor_user_id,
    action,
    resource_type,
    resource_id,
    metadata
  )
  values (
    p_actor_user_id,
    case
      when v_before.active and not v_after.active then 'course.deactivated'
      when not v_before.active and v_after.active then 'course.reactivated'
      else 'course.updated'
    end,
    'training_course',
    v_after.id::text,
    jsonb_build_object(
      'before', to_jsonb(v_before),
      'after', to_jsonb(v_after)
    )
  );

  return to_jsonb(v_after);
end;
$$;

revoke all on function public.create_training_course(
  uuid,
  text,
  integer,
  numeric
) from public, anon, authenticated;

grant execute on function public.create_training_course(
  uuid,
  text,
  integer,
  numeric
) to service_role;

revoke all on function public.update_training_course(
  uuid,
  uuid,
  text,
  integer,
  numeric,
  boolean
) from public, anon, authenticated;

grant execute on function public.update_training_course(
  uuid,
  uuid,
  text,
  integer,
  numeric,
  boolean
) to service_role;

commit;
