begin;

create or replace function public.create_attendance_report(
  p_user_id uuid,
  p_attendance_date date,
  p_report_type text,
  p_reason text,
  p_note text,
  p_periods smallint[]
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enrollment public.training_enrollments%rowtype;
  v_periods smallint[];
  v_report_id uuid;
  v_status text;
begin
  if p_report_type not in (
    'absent',
    'late',
    'early_leave',
    'public_absence'
  ) then
    raise exception 'invalid report type' using errcode = '22023';
  end if;

  if length(trim(p_reason)) = 0 or length(p_reason) > 100 then
    raise exception 'invalid reason' using errcode = '22023';
  end if;

  if p_note is not null and length(p_note) > 500 then
    raise exception 'invalid note' using errcode = '22023';
  end if;

  select array_agg(distinct period order by period)
  into v_periods
  from unnest(p_periods) as period;

  if coalesce(cardinality(v_periods), 0) = 0
    or exists (
      select 1
      from unnest(v_periods) as period
      where period not between 1 and 6
    )
  then
    raise exception 'invalid periods' using errcode = '22023';
  end if;

  if p_attendance_date < current_date - 90
    or p_attendance_date > current_date + 30
  then
    raise exception 'date outside report window' using errcode = '22023';
  end if;

  select *
  into v_enrollment
  from public.training_enrollments
  where user_id = p_user_id
    and status = 'active'
    and p_attendance_date between start_date and end_date
  limit 1;

  if not found then
    raise exception 'active enrollment not found' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_user_id::text || ':' || p_attendance_date::text, 0)
  );

  if exists (
    select 1
    from public.attendance_reports as reports
    join public.attendance_report_periods as periods
      on periods.report_id = reports.id
    where reports.user_id = p_user_id
      and reports.attendance_date = p_attendance_date
      and reports.status <> 'cancelled'
      and periods.period_number = any(v_periods)
  ) then
    raise exception 'duplicate attendance period' using errcode = '23505';
  end if;

  v_status := case
    when p_report_type = 'public_absence' then 'public_pending'
    else 'submitted'
  end;

  insert into public.attendance_reports (
    user_id,
    training_enrollment_id,
    attendance_date,
    report_type,
    reason,
    note,
    status
  )
  values (
    p_user_id,
    v_enrollment.id,
    p_attendance_date,
    p_report_type,
    trim(p_reason),
    nullif(trim(coalesce(p_note, '')), ''),
    v_status
  )
  returning id into v_report_id;

  insert into public.attendance_report_periods (
    report_id,
    period_number
  )
  select v_report_id, period
  from unnest(v_periods) as period;

  insert into public.audit_logs (
    actor_user_id,
    action,
    resource_type,
    resource_id,
    metadata
  )
  values (
    p_user_id,
    'attendance_report.created',
    'attendance_report',
    v_report_id::text,
    jsonb_build_object(
      'attendance_date', p_attendance_date,
      'period_count', cardinality(v_periods)
    )
  );

  return v_report_id;
end;
$$;

revoke all on function public.create_attendance_report(
  uuid,
  date,
  text,
  text,
  text,
  smallint[]
) from public, anon, authenticated;

grant execute on function public.create_attendance_report(
  uuid,
  date,
  text,
  text,
  text,
  smallint[]
) to service_role;

insert into public.app_users (
  login_id,
  password_hash,
  display_name,
  role,
  status
)
values
  (
    'ST-2026-0142',
    'argon2id$v=19$m=19456,t=2,p=1$7tIV0g1vohk-13o7Ppzsbw$ZaSWLtVhmQb5Nsn0J_p1nLp4r8aPeRZjGWQAFkLebUE',
    '山田 太郎',
    'student',
    'active'
  ),
  (
    'ADMIN-001',
    'argon2id$v=19$m=19456,t=2,p=1$kKMW2k0v35nWxFL5MjBIrw$O5Ll8Qt83nHIpM8F7IlvvvdMHAVpRE6m9UjeGeX3D2s',
    '管理者 鈴木',
    'admin',
    'active'
  )
on conflict (login_id) do nothing;

insert into public.training_enrollments (
  user_id,
  course_id,
  course_name_snapshot,
  duration_months,
  start_date,
  end_date,
  absence_limit_days,
  status
)
select
  users.id,
  courses.id,
  courses.name,
  3,
  date '2026-07-01',
  date '2026-09-30',
  11.0,
  'active'
from public.app_users as users
cross join lateral (
  select id, name
  from public.training_courses
  where active = true
  order by created_at
  limit 1
) as courses
where users.login_id = 'ST-2026-0142'
  and not exists (
    select 1
    from public.training_enrollments as enrollments
    where enrollments.user_id = users.id
      and enrollments.status = 'active'
  );

commit;
