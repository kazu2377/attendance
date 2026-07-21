begin;

-- 登録済み生徒の有効な訓練条件を管理者だけが変更できる RPC。
-- Route Handler の検証に依存せず、権限・対象境界・入力・競合を DB 側でも
-- 強制し、変更前後と理由を同一トランザクションの監査ログへ保存する。
create or replace function public.update_training_enrollment(
  p_actor_user_id uuid,
  p_enrollment_id uuid,
  p_target_user_id uuid,
  p_course_id uuid,
  p_duration_months integer,
  p_start_date date,
  p_end_date date,
  p_absence_limit_days numeric,
  p_change_reason text,
  p_expected_updated_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before public.training_enrollments%rowtype;
  v_after public.training_enrollments%rowtype;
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

  if not exists (
    select 1
    from public.app_users
    where id = p_target_user_id
      and role = 'student'
  ) then
    raise exception 'student not found' using errcode = 'P0002';
  end if;

  select *
  into v_before
  from public.training_enrollments
  where id = p_enrollment_id
    and user_id = p_target_user_id
    and status = 'active'
  for update;

  if not found then
    raise exception 'active enrollment not found' using errcode = 'P0002';
  end if;

  if p_expected_updated_at is null
    or v_before.updated_at is distinct from p_expected_updated_at
  then
    raise exception 'enrollment was updated by another request'
      using errcode = '40001';
  end if;

  if p_duration_months is null
    or p_duration_months not between 1 and 60
  then
    raise exception 'invalid training duration' using errcode = '22023';
  end if;

  if p_start_date is null
    or p_end_date is null
    or p_end_date < p_start_date
  then
    raise exception 'invalid training dates' using errcode = '22023';
  end if;

  if p_absence_limit_days is null
    or p_absence_limit_days <= 0
    or p_absence_limit_days > 366
    or p_absence_limit_days * 2 <> trunc(p_absence_limit_days * 2)
  then
    raise exception 'invalid absence limit' using errcode = '22023';
  end if;

  if length(trim(coalesce(p_change_reason, ''))) = 0
    or length(trim(p_change_reason)) > 500
  then
    raise exception 'invalid change reason' using errcode = '22023';
  end if;

  select *
  into v_course
  from public.training_courses
  where id = p_course_id
    and (active = true or id = v_before.course_id);

  if not found then
    raise exception 'active course not found' using errcode = 'P0002';
  end if;

  -- 過去の届出を訓練期間外に追い出す変更は、集計と履歴の整合性を壊すため拒否する。
  if exists (
    select 1
    from public.attendance_reports
    where training_enrollment_id = v_before.id
      and (
        attendance_date < p_start_date
        or attendance_date > p_end_date
      )
  ) then
    raise exception 'attendance report exists outside requested dates'
      using errcode = '23514';
  end if;

  if v_before.course_id = v_course.id
    and v_before.duration_months = p_duration_months
    and v_before.start_date = p_start_date
    and v_before.end_date = p_end_date
    and v_before.absence_limit_days = p_absence_limit_days
  then
    raise exception 'no enrollment changes requested' using errcode = '22023';
  end if;

  update public.training_enrollments
  set
    course_id = v_course.id,
    course_name_snapshot = v_course.name,
    duration_months = p_duration_months,
    start_date = p_start_date,
    end_date = p_end_date,
    absence_limit_days = p_absence_limit_days
  where id = v_before.id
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
    'student.enrollment_updated',
    'training_enrollment',
    v_after.id::text,
    jsonb_build_object(
      'target_user_id', p_target_user_id,
      'change_reason', trim(p_change_reason),
      'before', to_jsonb(v_before),
      'after', to_jsonb(v_after)
    )
  );

  return to_jsonb(v_after);
end;
$$;

revoke all on function public.update_training_enrollment(
  uuid,
  uuid,
  uuid,
  uuid,
  integer,
  date,
  date,
  numeric,
  text,
  timestamptz
) from public, anon, authenticated;

grant execute on function public.update_training_enrollment(
  uuid,
  uuid,
  uuid,
  uuid,
  integer,
  date,
  date,
  numeric,
  text,
  timestamptz
) to service_role;

commit;
