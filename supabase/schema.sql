-- SMART MANZIL — Supabase schema (run in Supabase SQL Editor)
-- Tables for the Parking Management System described in SMART_MANZIL_project_SE.docx

create table if not exists public.profiles (
  id uuid primary key,
  full_name text not null,
  email text unique not null,
  role text not null default 'driver' check (role in ('admin','driver','security')),
  phone text,
  created_at timestamptz default now()
);

create table if not exists public.vehicles (
  id bigint generated always as identity primary key,
  user_email text not null,
  plate text unique not null,
  model text,
  color text,
  created_at timestamptz default now()
);

create table if not exists public.zones (
  id bigint generated always as identity primary key,
  name text unique not null,
  location text,
  hourly_rate int not null default 50,
  created_at timestamptz default now()
);

create table if not exists public.slots (
  id bigint generated always as identity primary key,
  zone_id bigint references public.zones(id) on delete cascade,
  code text unique not null,
  status text not null default 'available' check (status in ('available','reserved','occupied')),
  created_at timestamptz default now()
);

create table if not exists public.bookings (
  id bigint generated always as identity primary key,
  user_email text not null,
  vehicle_plate text not null,
  slot_code text not null,
  zone_name text,
  date date not null,
  start_time time not null,
  hours int not null default 1,
  amount int not null default 0,
  payment_method text default 'cash' check (payment_method in ('cash','card','online')),
  payment_status text default 'paid',
  status text not null default 'active' check (status in ('active','cancelled','completed')),
  created_at timestamptz default now()
);

create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_email text,
  message text not null,
  created_at timestamptz default now()
);

create table if not exists public.gate_logs (
  id bigint generated always as identity primary key,
  vehicle_plate text not null,
  booking_id bigint,
  action text not null check (action in ('entry','exit')),
  verified_by text,
  created_at timestamptz default now()
);

create table if not exists public.complaints (
  id bigint generated always as identity primary key,
  user_email text not null,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  reply text,
  created_at timestamptz default now()
);

-- Demo seed data
insert into public.zones (name, location, hourly_rate) values
  ('Zone A','Main Gate — COMSATS Sahiwal',50),
  ('Zone B','Library Block',40),
  ('Zone C','Hostel & Sports Complex',30)
on conflict (name) do nothing;

insert into public.slots (zone_id, code, status)
select z.id, z.name || '-' || lpad(s::text,2,'0'),
  case when s in (3,7) then 'reserved' when s in (5) then 'occupied' else 'available' end
from public.zones z, generate_series(1,12) s
on conflict (code) do nothing;

-- Grants so the website's public anon key can read/write (demo setup)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;

-- NOTE: For a university demo, RLS can stay disabled OR enable RLS and add
-- permissive policies for the anon role. For production, enable RLS and
-- write per-role policies (admin / security / driver) as per FR-3 / NFR-3.
