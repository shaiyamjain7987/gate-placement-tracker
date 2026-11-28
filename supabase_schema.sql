-- =========================================================================
-- GATE & Placement Prep Tracker - Complete Supabase PostgreSQL Schema
-- =========================================================================
-- How to apply:
-- 1. Open your Supabase Dashboard: https://supabase.com/dashboard/project/_/sql
-- 2. Click "New Query", paste this entire script, and click "RUN".
-- =========================================================================

-- 1. User Profiles Table (Linked to Supabase Auth)
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text,
  full_name text,
  avatar_url text,
  provider text default 'supabase',
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row Level Security (RLS) on Profiles
alter table public.profiles enable row level security;

create policy "Users can view their own profile" 
  on public.profiles for select 
  using (auth.uid() = id);

create policy "Users can update their own profile" 
  on public.profiles for update 
  using (auth.uid() = id);

-- Trigger to automatically create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, provider)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', null),
    coalesce(new.raw_app_meta_data->>'provider', 'email')
  );
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Subjects Table (GATE, Placement, Core CS, Aptitude)
create table if not exists public.subjects (
  id text not null,
  user_id uuid references auth.users on delete cascade not null,
  name text not null,
  category text not null,
  color text not null,
  description text default '',
  target_daily_hours numeric not null default 1.5,
  syllabus text[] default array[]::text[],
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (user_id, id)
);

alter table public.subjects enable row level security;
create policy "Users manage own subjects" on public.subjects
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 3. Study Logs Table (Daily 0.5h - 3.0h ratings and LeetCode matrix data)
create table if not exists public.study_logs (
  id text not null,
  user_id uuid references auth.users on delete cascade not null,
  subject_id text not null,
  date text not null, -- YYYY-MM-DD
  hours numeric not null default 1.0,
  notes text default '',
  topics_covered text[] default array[]::text[],
  timestamp bigint not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (user_id, id)
);

alter table public.study_logs enable row level security;
create policy "Users manage own study logs" on public.study_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists idx_study_logs_user_date on public.study_logs (user_id, date);

-- 4. Supplements Catalog Table (B12, D3, Calcium, Magnesium, Zinc, Iron, etc.)
create table if not exists public.supplements (
  id text not null,
  user_id uuid references auth.users on delete cascade not null,
  name text not null,
  dosage text not null,
  timing text not null,
  icon text not null,
  description text default '',
  category text not null,
  primary key (user_id, id)
);

alter table public.supplements enable row level security;
create policy "Users manage own supplements" on public.supplements
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 5. Daily Supplement Logs Table (Checklist, Water Glasses, Sleep Hours)
create table if not exists public.daily_supplement_logs (
  user_id uuid references auth.users on delete cascade not null,
  date text not null, -- YYYY-MM-DD
  taken_supplement_ids text[] default array[]::text[],
  water_glasses integer default 0,
  sleep_hours numeric default 7.0,
  energy_level integer default 3,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (user_id, date)
);

alter table public.daily_supplement_logs enable row level security;
create policy "Users manage own supplement logs" on public.daily_supplement_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 6. Prep Notes & Mistake Logs Table
create table if not exists public.notes (
  id text not null,
  user_id uuid references auth.users on delete cascade not null,
  subject_id text not null,
  title text not null,
  content text default '',
  category text not null,
  tags text[] default array[]::text[],
  updated_at text not null,
  primary key (user_id, id)
);

alter table public.notes enable row level security;
create policy "Users manage own notes" on public.notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 7. Study Reminders Table
create table if not exists public.reminders (
  id text not null,
  user_id uuid references auth.users on delete cascade not null,
  time text not null,
  label text not null,
  enabled boolean default true,
  days integer[] default array[1,2,3,4,5]::integer[],
  primary key (user_id, id)
);

alter table public.reminders enable row level security;
create policy "Users manage own reminders" on public.reminders
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 8. Life & Polymath Fields Table (Neuroscience, Geopolitics, Psychology, etc.)
create table if not exists public.life_fields (
  id text not null,
  user_id uuid references auth.users on delete cascade not null,
  name text not null,
  category text not null,
  icon text not null,
  color text not null,
  description text default '',
  core_topics text[] default array[]::text[],
  recommended_resources text[] default array[]::text[],
  target_weekly_minutes integer default 90,
  created_at text not null,
  primary key (user_id, id)
);

alter table public.life_fields enable row level security;
create policy "Users manage own life fields" on public.life_fields
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 9. Life Field Reading & Practice Logs Table
create table if not exists public.field_logs (
  id text not null,
  user_id uuid references auth.users on delete cascade not null,
  field_id text not null,
  date text not null,
  minutes integer not null default 30,
  notes text default '',
  resource_used text default '',
  timestamp bigint not null,
  primary key (user_id, id)
);

alter table public.field_logs enable row level security;
create policy "Users manage own field logs" on public.field_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists idx_field_logs_user_date on public.field_logs (user_id, date);

-- 10. API Access Grants (Ensures anon and authenticated roles can query tables subject to RLS)
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on all tables in schema public to postgres, anon, authenticated, service_role;
grant all on all routines in schema public to postgres, anon, authenticated, service_role;
grant all on all sequences in schema public to postgres, anon, authenticated, service_role;

alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on routines to postgres, anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to postgres, anon, authenticated, service_role;
