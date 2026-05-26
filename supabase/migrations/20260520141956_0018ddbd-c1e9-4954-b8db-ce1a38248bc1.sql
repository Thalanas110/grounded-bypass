
-- Profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student',
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create policy "Profiles viewable by authenticated" on public.profiles
  for select to authenticated using (true);
create policy "Users insert own profile" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
create policy "Users update own profile" on public.profiles
  for update to authenticated using (auth.uid() = id);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Messages (shared 1-to-1 chat between authenticated users in this private hub)
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '5 hours'),
  deleted_at timestamptz
);
create index idx_messages_created on public.messages(created_at desc);
alter table public.messages enable row level security;

create policy "Authenticated view non-expired messages" on public.messages
  for select to authenticated
  using (deleted_at is null and expires_at > now());
create policy "Users insert own messages" on public.messages
  for insert to authenticated with check (auth.uid() = sender_id);
create policy "Users soft-delete own messages" on public.messages
  for update to authenticated using (auth.uid() = sender_id);
create policy "Users delete own messages" on public.messages
  for delete to authenticated using (auth.uid() = sender_id);

alter publication supabase_realtime add table public.messages;
alter table public.messages replica identity full;

-- Study notes (shared)
create table public.study_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled',
  content text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_notes_updated on public.study_notes(updated_at desc);
alter table public.study_notes enable row level security;

create policy "Authenticated view all notes" on public.study_notes
  for select to authenticated using (true);
create policy "Authenticated create notes" on public.study_notes
  for insert to authenticated with check (auth.uid() = owner_id);
create policy "Owner updates notes" on public.study_notes
  for update to authenticated using (auth.uid() = owner_id);
create policy "Owner deletes notes" on public.study_notes
  for delete to authenticated using (auth.uid() = owner_id);

alter publication supabase_realtime add table public.study_notes;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger study_notes_touch before update on public.study_notes
  for each row execute function public.touch_updated_at();
