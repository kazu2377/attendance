begin;

-- 退校判定は実欠席日数で行う。ceil は「切り上げ時」の参考表示専用とし、
-- 実欠席 10.5 日 / 上限 11 日を退校扱いにしない。
create or replace view public.training_absence_summary
with (security_invoker = true)
as
select
  enrollments.id as training_enrollment_id,
  enrollments.user_id,
  enrollments.course_id,
  enrollments.course_name_snapshot,
  enrollments.start_date,
  enrollments.end_date,
  enrollments.absence_limit_days,
  coalesce(sum(daily.absence_days), 0.0)::numeric(7, 1) as actual_absence_days,
  ceil(coalesce(sum(daily.absence_days), 0.0))::integer as judged_absence_days,
  greatest(
    enrollments.absence_limit_days - coalesce(sum(daily.absence_days), 0.0),
    0.0
  )::numeric(7, 1) as remaining_absence_days,
  (
    coalesce(sum(daily.absence_days), 0.0)
    >= enrollments.absence_limit_days
  ) as reached_withdrawal_line
from public.training_enrollments as enrollments
left join public.attendance_daily_totals as daily
  on daily.training_enrollment_id = enrollments.id
group by enrollments.id;

-- 対応履歴は更新・削除しない追記専用イベントとして保存する。
-- 同じ段階でも実欠席または上限が変われば別スナップショットとなり、再対応が必要。
create table public.attendance_intervention_events (
  id bigint generated always as identity primary key,
  training_enrollment_id uuid not null
    references public.training_enrollments(id) on delete restrict,
  user_id uuid not null references public.app_users(id) on delete restrict,
  stage text not null
    check (
      stage in (
        'notice_5',
        'warning_10',
        'warning_15',
        'withdrawal_20'
      )
    ),
  action text not null check (action in ('complete', 'reopen')),
  threshold_percent smallint not null
    check (threshold_percent in (5, 10, 15, 20)),
  snapshot_actual_absence_days numeric(7, 1) not null
    check (snapshot_actual_absence_days >= 0),
  snapshot_judged_absence_days integer not null
    check (snapshot_judged_absence_days >= 0),
  snapshot_absence_limit_days numeric(5, 1) not null
    check (snapshot_absence_limit_days > 0),
  snapshot_estimated_training_days numeric(8, 1) not null
    check (snapshot_estimated_training_days > 0),
  snapshot_threshold_absence_days numeric(8, 2) not null
    check (snapshot_threshold_absence_days > 0),
  actor_user_id uuid not null references public.app_users(id) on delete restrict,
  note text not null check (
    length(trim(note)) between 1 and 500
  ),
  occurred_at timestamptz not null default now(),
  check (
    threshold_percent = case stage
      when 'notice_5' then 5
      when 'warning_10' then 10
      when 'warning_15' then 15
      when 'withdrawal_20' then 20
    end
  )
);

create index attendance_intervention_events_current_idx
  on public.attendance_intervention_events (
    training_enrollment_id,
    stage,
    snapshot_actual_absence_days,
    snapshot_absence_limit_days,
    occurred_at desc,
    id desc
  );

create index attendance_intervention_events_user_idx
  on public.attendance_intervention_events (user_id, occurred_at desc);

alter table public.attendance_intervention_events enable row level security;

revoke all on table public.attendance_intervention_events
  from public, anon, authenticated;

-- service_role にも UPDATE / DELETE を与えず、履歴の追記は RPC だけに限定する。
grant select on table public.attendance_intervention_events to service_role;

-- 現在の実欠席スナップショットごとに、4段階の到達状況と対応状況を返す。
-- absence_limit_days は20%相当の上限なので、推定訓練日数は上限×5。
create view public.training_attendance_intervention_status
with (security_invoker = true)
as
select
  summary.training_enrollment_id,
  summary.user_id,
  stages.stage,
  stages.threshold_percent,
  summary.actual_absence_days,
  summary.judged_absence_days,
  summary.absence_limit_days,
  (summary.absence_limit_days * 5)::numeric(8, 1)
    as estimated_training_days,
  (
    summary.absence_limit_days
    * stages.threshold_percent::numeric
    / 20::numeric
  )::numeric(8, 2) as threshold_absence_days,
  (
    summary.actual_absence_days
    / (summary.absence_limit_days * 5)
    * 100
  )::numeric(7, 2) as absence_rate_percent,
  (
    summary.actual_absence_days
    >= summary.absence_limit_days
      * stages.threshold_percent::numeric
      / 20::numeric
  ) as reached,
  coalesce(latest.action = 'complete', false)
    as current_snapshot_handled,
  case when latest.action = 'complete' then latest.occurred_at end
    as handled_at,
  case when latest.action = 'complete' then latest.actor_user_id end
    as handled_by_user_id,
  latest.id as latest_event_id,
  latest.action as latest_event_action,
  latest.note as latest_event_note,
  latest.occurred_at as latest_event_at
from public.training_absence_summary as summary
cross join (
  values
    ('notice_5'::text, 5::smallint),
    ('warning_10'::text, 10::smallint),
    ('warning_15'::text, 15::smallint),
    ('withdrawal_20'::text, 20::smallint)
) as stages(stage, threshold_percent)
left join lateral (
  select events.*
  from public.attendance_intervention_events as events
  where events.training_enrollment_id = summary.training_enrollment_id
    and events.user_id = summary.user_id
    and events.stage = stages.stage
    and events.snapshot_actual_absence_days = summary.actual_absence_days
    and events.snapshot_absence_limit_days = summary.absence_limit_days
  order by events.occurred_at desc, events.id desc
  limit 1
) as latest on true;

revoke all on table public.training_attendance_intervention_status
  from public, anon, authenticated;
grant select on table public.training_attendance_intervention_status
  to service_role;

create or replace function public.manage_attendance_intervention(
  p_actor_user_id uuid,
  p_enrollment_id uuid,
  p_target_user_id uuid,
  p_stage text,
  p_action text,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_enrollment public.training_enrollments%rowtype;
  v_actual numeric(7, 1);
  v_judged integer;
  v_limit numeric(5, 1);
  v_estimated_training_days numeric(8, 1);
  v_threshold_percent smallint;
  v_threshold_days numeric(8, 2);
  v_reached boolean;
  v_latest public.attendance_intervention_events%rowtype;
  v_event public.attendance_intervention_events%rowtype;
  v_current_handled boolean := false;
  v_changed boolean := false;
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

  if p_stage is null then
    raise exception 'invalid intervention stage' using errcode = '22023';
  end if;

  if p_stage not in (
    'notice_5',
    'warning_10',
    'warning_15',
    'withdrawal_20'
  ) then
    raise exception 'invalid intervention stage' using errcode = '22023';
  end if;

  if p_action is null then
    raise exception 'invalid intervention action' using errcode = '22023';
  end if;

  if p_action not in ('complete', 'reopen') then
    raise exception 'invalid intervention action' using errcode = '22023';
  end if;

  if length(trim(coalesce(p_note, ''))) = 0
    or length(trim(p_note)) > 500
  then
    raise exception 'invalid intervention note' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.app_users
    where id = p_target_user_id
      and role = 'student'
  ) then
    raise exception 'student not found' using errcode = 'P0002';
  end if;

  -- 同一受講の対応操作を直列化する。summary は view のため、基表をロックする。
  select *
  into v_enrollment
  from public.training_enrollments
  where id = p_enrollment_id
    and user_id = p_target_user_id
    and status = 'active'
  for update;

  if not found then
    raise exception 'active enrollment not found' using errcode = 'P0002';
  end if;

  select
    actual_absence_days,
    judged_absence_days,
    absence_limit_days
  into
    v_actual,
    v_judged,
    v_limit
  from public.training_absence_summary
  where training_enrollment_id = v_enrollment.id
    and user_id = p_target_user_id;

  if not found then
    raise exception 'absence summary not found' using errcode = 'P0002';
  end if;

  v_threshold_percent := case p_stage
    when 'notice_5' then 5
    when 'warning_10' then 10
    when 'warning_15' then 15
    when 'withdrawal_20' then 20
  end;
  v_estimated_training_days := (v_limit * 5)::numeric(8, 1);
  v_threshold_days := (
    v_limit * v_threshold_percent::numeric / 20::numeric
  )::numeric(8, 2);
  v_reached := v_actual >= v_threshold_days;

  select *
  into v_latest
  from public.attendance_intervention_events
  where training_enrollment_id = v_enrollment.id
    and user_id = p_target_user_id
    and stage = p_stage
    and snapshot_actual_absence_days = v_actual
    and snapshot_absence_limit_days = v_limit
  order by occurred_at desc, id desc
  limit 1;

  if found then
    v_current_handled := v_latest.action = 'complete';
    v_event := v_latest;
  end if;

  if p_action = 'complete' and not v_reached then
    raise exception 'intervention stage has not been reached'
      using errcode = '23514';
  end if;

  -- 同一スナップショット・同一状態への再送は成功扱いだが、イベントも監査も増やさない。
  if (p_action = 'complete' and not v_current_handled)
    or (p_action = 'reopen' and v_current_handled)
  then
    insert into public.attendance_intervention_events (
      training_enrollment_id,
      user_id,
      stage,
      action,
      threshold_percent,
      snapshot_actual_absence_days,
      snapshot_judged_absence_days,
      snapshot_absence_limit_days,
      snapshot_estimated_training_days,
      snapshot_threshold_absence_days,
      actor_user_id,
      note
    )
    values (
      v_enrollment.id,
      p_target_user_id,
      p_stage,
      p_action,
      v_threshold_percent,
      v_actual,
      v_judged,
      v_limit,
      v_estimated_training_days,
      v_threshold_days,
      p_actor_user_id,
      trim(p_note)
    )
    returning * into v_event;

    v_changed := true;
    v_current_handled := p_action = 'complete';

    insert into public.audit_logs (
      actor_user_id,
      action,
      resource_type,
      resource_id,
      metadata
    )
    values (
      p_actor_user_id,
      case p_action
        when 'complete' then 'attendance_intervention.completed'
        else 'attendance_intervention.reopened'
      end,
      'training_enrollment',
      v_enrollment.id::text,
      jsonb_build_object(
        'event_id', v_event.id,
        'target_user_id', p_target_user_id,
        'stage', p_stage,
        'threshold_percent', v_threshold_percent,
        'snapshot_actual_absence_days', v_actual,
        'snapshot_judged_absence_days', v_judged,
        'snapshot_absence_limit_days', v_limit,
        'snapshot_estimated_training_days', v_estimated_training_days,
        'snapshot_threshold_absence_days', v_threshold_days,
        'note', trim(p_note)
      )
    );
  end if;

  return jsonb_build_object(
    'changed', v_changed,
    'training_enrollment_id', v_enrollment.id,
    'target_user_id', p_target_user_id,
    'stage', p_stage,
    'threshold_percent', v_threshold_percent,
    'actual_absence_days', v_actual,
    'judged_absence_days', v_judged,
    'absence_limit_days', v_limit,
    'estimated_training_days', v_estimated_training_days,
    'threshold_absence_days', v_threshold_days,
    'reached', v_reached,
    'current_snapshot_handled', v_current_handled,
    'event_id', v_event.id,
    'handled_at', case
      when v_current_handled then v_event.occurred_at
      else null
    end,
    'handled_by_user_id', case
      when v_current_handled then v_event.actor_user_id
      else null
    end
  );
end;
$$;

revoke all on function public.manage_attendance_intervention(
  uuid,
  uuid,
  uuid,
  text,
  text,
  text
) from public, anon, authenticated;

grant execute on function public.manage_attendance_intervention(
  uuid,
  uuid,
  uuid,
  text,
  text,
  text
) to service_role;

commit;
