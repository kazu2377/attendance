begin;

create or replace function public.manage_attendance_report(
  p_actor_user_id uuid,
  p_report_id uuid,
  p_action text,
  p_change_reason text,
  p_attendance_date date default null,
  p_report_type text default null,
  p_reason text default null,
  p_note text default null,
  p_periods smallint[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.attendance_reports%rowtype;
  v_after_report public.attendance_reports%rowtype;
  v_enrollment public.training_enrollments%rowtype;
  v_periods smallint[];
  v_before_periods smallint[];
  v_after_periods smallint[];
  v_before_data jsonb;
  v_after_data jsonb;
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

  if p_action not in (
    'confirm',
    'confirm_public',
    'reject_public',
    'adjust',
    'cancel'
  ) then
    raise exception 'invalid management action' using errcode = '22023';
  end if;

  if length(trim(coalesce(p_change_reason, ''))) = 0
    or length(p_change_reason) > 500
  then
    raise exception 'change reason required' using errcode = '22023';
  end if;

  select *
  into v_report
  from public.attendance_reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'attendance report not found' using errcode = 'P0002';
  end if;

  select coalesce(
    array_agg(period_number order by period_number),
    '{}'::smallint[]
  )
  into v_before_periods
  from public.attendance_report_periods
  where report_id = p_report_id;

  v_before_data := jsonb_build_object(
    'report',
    to_jsonb(v_report),
    'periods',
    to_jsonb(v_before_periods)
  );

  if p_action = 'confirm' then
    if v_report.status <> 'submitted'
      or v_report.report_type = 'public_absence'
    then
      raise exception 'report cannot be confirmed' using errcode = '22023';
    end if;

    update public.attendance_reports
    set status = 'confirmed'
    where id = p_report_id;
    v_audit_action := 'attendance_report.confirmed';

  elsif p_action = 'confirm_public' then
    if v_report.report_type <> 'public_absence'
      or v_report.status <> 'public_pending'
    then
      raise exception 'public absence is not pending' using errcode = '22023';
    end if;

    update public.attendance_reports
    set status = 'public_confirmed'
    where id = p_report_id;
    v_audit_action := 'attendance_report.public_confirmed';

  elsif p_action = 'reject_public' then
    if v_report.report_type <> 'public_absence'
      or v_report.status <> 'public_pending'
    then
      raise exception 'public absence is not pending' using errcode = '22023';
    end if;

    update public.attendance_reports
    set
      report_type = 'absent',
      status = 'public_rejected'
    where id = p_report_id;
    v_audit_action := 'attendance_report.public_rejected';

  elsif p_action = 'cancel' then
    if v_report.status = 'cancelled' then
      raise exception 'report is already cancelled' using errcode = '22023';
    end if;

    update public.attendance_reports
    set status = 'cancelled'
    where id = p_report_id;
    v_audit_action := 'attendance_report.cancelled';

  elsif p_action = 'adjust' then
    if v_report.status = 'cancelled' then
      raise exception 'cancelled report cannot be adjusted' using errcode = '22023';
    end if;

    if p_attendance_date is null then
      raise exception 'attendance date required' using errcode = '22023';
    end if;

    if p_report_type not in (
      'absent',
      'late',
      'early_leave',
      'public_absence'
    ) then
      raise exception 'invalid report type' using errcode = '22023';
    end if;

    if length(trim(coalesce(p_reason, ''))) = 0
      or length(p_reason) > 100
    then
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

    select *
    into v_enrollment
    from public.training_enrollments
    where id = v_report.training_enrollment_id;

    if p_attendance_date not between v_enrollment.start_date and v_enrollment.end_date
    then
      raise exception 'date outside training period' using errcode = '22023';
    end if;

    perform pg_advisory_xact_lock(
      hashtextextended(
        v_report.user_id::text || ':' || p_attendance_date::text,
        0
      )
    );

    if exists (
      select 1
      from public.attendance_reports as reports
      join public.attendance_report_periods as periods
        on periods.report_id = reports.id
      where reports.id <> p_report_id
        and reports.user_id = v_report.user_id
        and reports.attendance_date = p_attendance_date
        and reports.status <> 'cancelled'
        and periods.period_number = any(v_periods)
    ) then
      raise exception 'duplicate attendance period' using errcode = '23505';
    end if;

    update public.attendance_reports
    set
      attendance_date = p_attendance_date,
      report_type = p_report_type,
      reason = trim(p_reason),
      note = nullif(trim(coalesce(p_note, '')), ''),
      status = 'adjusted'
    where id = p_report_id;

    delete from public.attendance_report_periods
    where report_id = p_report_id;

    insert into public.attendance_report_periods (
      report_id,
      period_number
    )
    select p_report_id, period
    from unnest(v_periods) as period;

    v_audit_action := 'attendance_report.adjusted';
  end if;

  select *
  into v_after_report
  from public.attendance_reports
  where id = p_report_id;

  select coalesce(
    array_agg(period_number order by period_number),
    '{}'::smallint[]
  )
  into v_after_periods
  from public.attendance_report_periods
  where report_id = p_report_id;

  v_after_data := jsonb_build_object(
    'report',
    to_jsonb(v_after_report),
    'periods',
    to_jsonb(v_after_periods)
  );

  insert into public.attendance_report_revisions (
    report_id,
    changed_by,
    change_reason,
    before_data,
    after_data
  )
  values (
    p_report_id,
    p_actor_user_id,
    trim(p_change_reason),
    v_before_data,
    v_after_data
  );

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
    'attendance_report',
    p_report_id::text,
    jsonb_build_object(
      'change_reason',
      trim(p_change_reason),
      'student_user_id',
      v_report.user_id
    )
  );

  return jsonb_build_object(
    'id',
    v_after_report.id,
    'status',
    v_after_report.status,
    'report_type',
    v_after_report.report_type
  );
end;
$$;

revoke all on function public.manage_attendance_report(
  uuid,
  uuid,
  text,
  text,
  date,
  text,
  text,
  text,
  smallint[]
) from public, anon, authenticated;

grant execute on function public.manage_attendance_report(
  uuid,
  uuid,
  text,
  text,
  date,
  text,
  text,
  text,
  smallint[]
) to service_role;

commit;
