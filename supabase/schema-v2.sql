-- SMART MANZIL — Schema v2 (ADDITIVE ONLY — run in Supabase SQL Editor after schema.sql)
-- Does NOT drop or delete any existing table or data. Safe to run more than once.

-- 1) profiles: widen roles to (user, admin, security, super_admin) + activation flag
alter table public.profiles add column if not exists is_active boolean not null default true;
alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role = 'user' where role = 'driver';
alter table public.profiles add constraint profiles_role_check
  check (role in ('user','admin','security','super_admin'));

-- 2) slots: maintenance status, vehicle type, fee, description
alter table public.slots add column if not exists vehicle_type text not null default 'car';
alter table public.slots add column if not exists fee int;
alter table public.slots add column if not exists description text;
alter table public.slots drop constraint if exists slots_status_check;
alter table public.slots add constraint slots_status_check
  check (status in ('available','reserved','occupied','maintenance'));

-- 3) bookings: booking code, end time, cancellation time, transaction id
alter table public.bookings add column if not exists booking_code text;
alter table public.bookings add column if not exists end_time time;
alter table public.bookings add column if not exists cancelled_at timestamptz;
alter table public.bookings add column if not exists transaction_id text;
create unique index if not exists idx_bookings_code on public.bookings(booking_code) where booking_code is not null;
create index if not exists idx_bookings_slot_date on public.bookings(slot_code, date, status);
create index if not exists idx_bookings_user on public.bookings(user_email);

-- 4) notifications: title, type, read flag
alter table public.notifications add column if not exists title text;
alter table public.notifications add column if not exists type text not null default 'general';
alter table public.notifications add column if not exists is_read boolean not null default false;
create index if not exists idx_notifications_user on public.notifications(user_email, is_read);

-- 5) complaints: category + rejected status
alter table public.complaints add column if not exists category text not null default 'general';
alter table public.complaints drop constraint if exists complaints_status_check;
alter table public.complaints add constraint complaints_status_check
  check (status in ('open','in_progress','resolved','rejected'));

-- 6) NEW: payments (one booking can have multiple payment records)
create table if not exists public.payments (
  id bigint generated always as identity primary key,
  booking_id bigint references public.bookings(id) on delete set null,
  user_email text not null,
  amount int not null default 0,
  method text not null default 'cash' check (method in ('cash','card','online')),
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded')),
  transaction_id text unique not null,
  created_at timestamptz default now()
);
create index if not exists idx_payments_user on public.payments(user_email);
create index if not exists idx_payments_booking on public.payments(booking_id);

-- 7) NEW: complaint_responses
create table if not exists public.complaint_responses (
  id bigint generated always as identity primary key,
  complaint_id bigint not null references public.complaints(id) on delete cascade,
  responder_email text,
  message text not null,
  created_at timestamptz default now()
);

-- 8) NEW: entry_exit_records (gate_logs remains as legacy fallback)
create table if not exists public.entry_exit_records (
  id bigint generated always as identity primary key,
  booking_id bigint references public.bookings(id) on delete set null,
  vehicle_plate text not null,
  action text not null check (action in ('entry','exit')),
  verified_by text,
  created_at timestamptz default now()
);
create index if not exists idx_eer_plate on public.entry_exit_records(vehicle_plate);

-- 9) NEW: activity_logs
create table if not exists public.activity_logs (
  id bigint generated always as identity primary key,
  user_email text,
  action text not null,
  details text,
  created_at timestamptz default now()
);

-- 10) NEW: reports (saved report snapshots) + system_settings
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  title text not null,
  data jsonb not null default '{}'::jsonb,
  generated_by text,
  created_at timestamptz default now()
);
create table if not exists public.system_settings (
  key text primary key,
  value text,
  updated_at timestamptz default now()
);

-- 11) Grants (same demo model as schema.sql: anon/authenticated full access; tighten with RLS in production)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;

-- 12) Realtime: enable for slots/bookings (ignore error if already added)
-- Run manually if needed: alter publication supabase_realtime add table public.slots, public.bookings;
