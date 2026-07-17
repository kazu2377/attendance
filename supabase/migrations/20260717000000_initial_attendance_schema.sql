begin;

create extension if not exists citext with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.app_users (
  id uuid primary key default gen_random_uuid(),
  login_id extensions.citext not null unique,
  password_hash text not null,
  display_name text not null,
  role text not null default 'student'
    check (role in ('student', 'admin')),
  status text not null default 'active'
    check (status in ('active', 'suspended', 'graduated', 'withdrawn')),
  failed_login_count integer not null default 0
    check (failed_login_count >= 0),
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.app_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);

create table public.training_courses (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  default_duration_months integer not null
    check (default_duration_months > 0),
  default_absence_limit_days numeric(5, 1) not null
    check (default_absence_limit_days > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.training_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete restrict,
  course_id uuid not null references public.training_courses(id) on delete restrict,
  course_name_snapshot text not null,
  duration_months integer not null
    check (duration_months > 0),
  start_date date not null,
  end_date date not null,
  absence_limit_days numeric(5, 1) not null
    check (absence_limit_days > 0),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'active', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create unique index training_enrollments_one_active_per_user
  on public.training_enrollments(user_id)
  where status = 'active';

create table public.attendance_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete restrict,
  training_enrollment_id uuid not null
    references public.training_enrollments(id) on delete restrict,
  attendance_date date not null,
  report_type text not null
    check (report_type in ('absent', 'late', 'early_leave', 'public_absence')),
  reason text not null,
  note text,
  status text not null default 'submitted'
    check (
      status in (
        'submitted',
        'confirmed',
        'adjusted',
        'cancelled',
        'public_pending',
        'public_confirmed',
        'public_rejected'
      )
    ),
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.attendance_report_periods (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null
    references public.attendance_reports(id) on delete cascade,
  period_number smallint not null
    check (period_number between 1 and 6),
  created_at timestamptz not null default now(),
  unique (report_id, period_number)
);

create table public.attendance_report_revisions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null
    references public.attendance_reports(id) on delete restrict,
  changed_by uuid not null references public.app_users(id) on delete restrict,
  change_reason text not null,
  before_data jsonb not null,
  after_data jsonb not null,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references public.app_users(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_hash text,
  created_at timestamptz not null default now()
);

create index app_sessions_user_id_idx
  on public.app_sessions(user_id);
create index app_sessions_active_lookup_idx
  on public.app_sessions(token_hash, expires_at)
  where revoked_at is null;
create index training_enrollments_user_id_idx
  on public.training_enrollments(user_id);
create index attendance_reports_user_date_idx
  on public.attendance_reports(user_id, attendance_date desc);
create index attendance_reports_enrollment_date_idx
  on public.attendance_reports(training_enrollment_id, attendance_date desc);
create index attendance_reports_status_idx
  on public.attendance_reports(status);
create index attendance_report_periods_report_id_idx
  on public.attendance_report_periods(report_id);
create index attendance_report_revisions_report_id_idx
  on public.attendance_report_revisions(report_id);
create index audit_logs_actor_created_idx
  on public.audit_logs(actor_user_id, created_at desc);
create index audit_logs_resource_idx
  on public.audit_logs(resource_type, resource_id);

create trigger app_users_set_updated_at
before update on public.app_users
for each row execute function public.set_updated_at();

create trigger training_courses_set_updated_at
before update on public.training_courses
for each row execute function public.set_updated_at();

create trigger training_enrollments_set_updated_at
before update on public.training_enrollments
for each row execute function public.set_updated_at();

create trigger attendance_reports_set_updated_at
before update on public.attendance_reports
for each row execute function public.set_updated_at();

create view public.attendance_daily_totals
with (security_invoker = true)
as
select
  reports.training_enrollment_id,
  reports.user_id,
  reports.attendance_date,
  count(distinct periods.period_number)::integer as absent_period_count,
  case
    when count(distinct periods.period_number) between 1 and 3 then 0.5::numeric
    when count(distinct periods.period_number) >= 4 then 1.0::numeric
    else 0.0::numeric
  end as absence_days
from public.attendance_reports as reports
join public.attendance_report_periods as periods
  on periods.report_id = reports.id
where reports.status <> 'cancelled'
  and reports.report_type <> 'public_absence'
group by
  reports.training_enrollment_id,
  reports.user_id,
  reports.attendance_date;

create view public.training_absence_summary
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
    ceil(coalesce(sum(daily.absence_days), 0.0))
    >= enrollments.absence_limit_days
  ) as reached_withdrawal_line
from public.training_enrollments as enrollments
left join public.attendance_daily_totals as daily
  on daily.training_enrollment_id = enrollments.id
group by enrollments.id;

alter table public.app_users enable row level security;
alter table public.app_sessions enable row level security;
alter table public.training_courses enable row level security;
alter table public.training_enrollments enable row level security;
alter table public.attendance_reports enable row level security;
alter table public.attendance_report_periods enable row level security;
alter table public.attendance_report_revisions enable row level security;
alter table public.audit_logs enable row level security;

revoke all on table public.app_users from anon, authenticated;
revoke all on table public.app_sessions from anon, authenticated;
revoke all on table public.training_courses from anon, authenticated;
revoke all on table public.training_enrollments from anon, authenticated;
revoke all on table public.attendance_reports from anon, authenticated;
revoke all on table public.attendance_report_periods from anon, authenticated;
revoke all on table public.attendance_report_revisions from anon, authenticated;
revoke all on table public.audit_logs from anon, authenticated;
revoke all on table public.attendance_daily_totals from anon, authenticated;
revoke all on table public.training_absence_summary from anon, authenticated;

grant select, insert, update, delete
  on table public.app_users,
    public.app_sessions,
    public.training_courses,
    public.training_enrollments,
    public.attendance_reports,
    public.attendance_report_periods,
    public.attendance_report_revisions,
    public.audit_logs
  to service_role;

grant select
  on table public.attendance_daily_totals,
    public.training_absence_summary
  to service_role;

grant usage, select on all sequences in schema public to service_role;
grant execute on function public.set_updated_at() to service_role;

insert into public.training_courses (
  name,
  default_duration_months,
  default_absence_limit_days
)
values ('Web制作実践コース', 3, 11.0)
on conflict (name) do nothing;

commit;
