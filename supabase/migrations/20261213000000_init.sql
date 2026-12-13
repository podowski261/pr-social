-- PR.SOCIAL Desk: schema + RLS (olona tsirairay no mahita ny data-ny ihany)

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_enc text,                       -- API key PR.SOCIAL voarindra (AES-256-GCM) avy amin'ny server
  updated_at timestamptz not null default now()
);

create table if not exists public.active_tasks (
  user_id uuid not null references auth.users(id) on delete cascade,
  account text not null,
  order_id bigint not null,
  url text not null,
  service_id int not null,
  platform text not null default '',
  action text not null default '',
  reward numeric,
  retry_after int not null default 15,
  taken_at timestamptz not null default now(),
  primary key (user_id, account)
);

create table if not exists public.task_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  service_id int,
  platform text,
  action text,
  account text,
  order_id bigint,
  status text not null,
  reward numeric not null default 0
);
create index if not exists task_history_user_time on public.task_history (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.active_tasks enable row level security;
alter table public.task_history enable row level security;

create policy "own profile" on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own active tasks" on public.active_tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own history select" on public.task_history for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own history insert" on public.task_history for insert to authenticated
  with check (user_id = (select auth.uid()));
