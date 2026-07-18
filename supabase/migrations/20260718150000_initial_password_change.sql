begin;

alter table public.app_users
  add column if not exists password_change_required boolean not null default false,
  add column if not exists password_changed_at timestamptz;

update public.app_users
set password_change_required = true
where role = 'student'
  and password_changed_at is null;

create or replace function public.create_student_with_enrollment(
  p_actor_user_id uuid,
  p_login_id text,
  p_display_name text,
  p_password_hash text,
  p_course_id uuid,
  p_duration_months integer,
  p_start_date date,
  p_end_date date,
  p_absence_limit_days numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_course public.training_courses%rowtype;
  v_user_id uuid;
  v_enrollment_id uuid;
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

  if p_login_id is null
    or p_login_id !~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,49}$'
  then
    raise exception 'invalid login id' using errcode = '22023';
  end if;

  if length(trim(coalesce(p_display_name, ''))) = 0
    or length(trim(p_display_name)) > 100
  then
    raise exception 'invalid display name' using errcode = '22023';
  end if;

  if p_password_hash is null
    or p_password_hash !~ '^argon2id\$v=19\$'
    or length(p_password_hash) > 500
  then
    raise exception 'invalid password hash' using errcode = '22023';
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

  select *
  into v_course
  from public.training_courses
  where id = p_course_id
    and active = true;

  if not found then
    raise exception 'active course not found' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(lower(p_login_id), 0));

  insert into public.app_users (
    login_id,
    password_hash,
    display_name,
    role,
    status,
    password_change_required
  )
  values (
    trim(p_login_id),
    p_password_hash,
    trim(p_display_name),
    'student',
    'active',
    true
  )
  returning id into v_user_id;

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
  values (
    v_user_id,
    v_course.id,
    v_course.name,
    p_duration_months,
    p_start_date,
    p_end_date,
    p_absence_limit_days,
    'active'
  )
  returning id into v_enrollment_id;

  insert into public.audit_logs (
    actor_user_id,
    action,
    resource_type,
    resource_id,
    metadata
  )
  values (
    p_actor_user_id,
    'student.created',
    'app_user',
    v_user_id::text,
    jsonb_build_object(
      'login_id', trim(p_login_id),
      'display_name', trim(p_display_name),
      'training_enrollment_id', v_enrollment_id,
      'course_id', v_course.id,
      'course_name', v_course.name,
      'duration_months', p_duration_months,
      'start_date', p_start_date,
      'end_date', p_end_date,
      'absence_limit_days', p_absence_limit_days,
      'password_change_required', true
    )
  );

  return jsonb_build_object(
    'user_id', v_user_id,
    'enrollment_id', v_enrollment_id,
    'login_id', trim(p_login_id),
    'display_name', trim(p_display_name),
    'course_name', v_course.name,
    'password_change_required', true
  );
end;
$$;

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
