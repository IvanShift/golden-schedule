create extension if not exists pgcrypto;

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  student text not null,
  subject text not null check (subject in ('english', 'physics')),
  lesson_date date not null,
  lesson_time time not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null default '',
  subject text not null check (subject in ('english', 'physics')),
  price_per_lesson integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.students
add column if not exists price_per_lesson integer not null default 0;

create unique index if not exists students_subject_name_unique
on public.students (subject, first_name, last_name);

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  access_level text not null check (access_level in ('editor', 'readonly')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.current_user_access_level()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (
      select user_roles.access_level
      from public.user_roles
      where user_roles.user_id = auth.uid()
      limit 1
    ),
    case
      when lower(auth.jwt() ->> 'email') in (
        'valiera.kuliesh.2001@yandex.ru',
        'nata_williams@mail.ru'
      ) then 'readonly'
      else 'editor'
    end
  );
$$;

insert into public.students (first_name, last_name, subject)
values
  ('Ярослав', '', 'english'),
  ('Маша', '', 'english'),
  ('Даша', '', 'english'),
  ('Артём', '', 'physics'),
  ('Катя', '1', 'physics'),
  ('Катя', '2', 'physics'),
  ('Миша', '', 'physics'),
  ('Соня', '', 'physics')
on conflict (subject, first_name, last_name) do nothing;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists lessons_set_updated_at on public.lessons;
drop trigger if exists students_set_updated_at on public.students;
drop trigger if exists user_roles_set_updated_at on public.user_roles;

create trigger lessons_set_updated_at
before update on public.lessons
for each row
execute function public.set_updated_at();

create trigger students_set_updated_at
before update on public.students
for each row
execute function public.set_updated_at();

create trigger user_roles_set_updated_at
before update on public.user_roles
for each row
execute function public.set_updated_at();

alter table public.lessons enable row level security;
alter table public.students enable row level security;
alter table public.user_roles enable row level security;

drop policy if exists "Public can read lessons" on public.lessons;
drop policy if exists "Public can create lessons" on public.lessons;
drop policy if exists "Public can update lessons" on public.lessons;
drop policy if exists "Public can delete lessons" on public.lessons;
drop policy if exists "Authenticated can read lessons" on public.lessons;
drop policy if exists "Authenticated can create lessons" on public.lessons;
drop policy if exists "Authenticated can update lessons" on public.lessons;
drop policy if exists "Authenticated can delete lessons" on public.lessons;
drop policy if exists "Authenticated editors can create lessons" on public.lessons;
drop policy if exists "Authenticated editors can update lessons" on public.lessons;
drop policy if exists "Authenticated editors can delete lessons" on public.lessons;
drop policy if exists "Public can read students" on public.students;
drop policy if exists "Public can create students" on public.students;
drop policy if exists "Public can update students" on public.students;
drop policy if exists "Public can delete students" on public.students;
drop policy if exists "Authenticated can read students" on public.students;
drop policy if exists "Authenticated can create students" on public.students;
drop policy if exists "Authenticated can update students" on public.students;
drop policy if exists "Authenticated can delete students" on public.students;
drop policy if exists "Authenticated editors can create students" on public.students;
drop policy if exists "Authenticated editors can update students" on public.students;
drop policy if exists "Authenticated editors can delete students" on public.students;
drop policy if exists "Authenticated can read own role" on public.user_roles;

create policy "Authenticated can read own role"
on public.user_roles
for select
to authenticated
using (user_id = auth.uid());

create policy "Authenticated can read lessons"
on public.lessons
for select
to authenticated
using (true);

create policy "Authenticated editors can create lessons"
on public.lessons
for insert
to authenticated
with check (public.current_user_access_level() = 'editor');

create policy "Authenticated editors can update lessons"
on public.lessons
for update
to authenticated
using (public.current_user_access_level() = 'editor')
with check (public.current_user_access_level() = 'editor');

create policy "Authenticated editors can delete lessons"
on public.lessons
for delete
to authenticated
using (public.current_user_access_level() = 'editor');

create policy "Authenticated can read students"
on public.students
for select
to authenticated
using (true);

create policy "Authenticated editors can create students"
on public.students
for insert
to authenticated
with check (public.current_user_access_level() = 'editor');

create policy "Authenticated editors can update students"
on public.students
for update
to authenticated
using (public.current_user_access_level() = 'editor')
with check (public.current_user_access_level() = 'editor');

create policy "Authenticated editors can delete students"
on public.students
for delete
to authenticated
using (public.current_user_access_level() = 'editor');

revoke select, insert, update, delete on public.lessons from anon;
revoke select, insert, update, delete on public.students from anon;
revoke select, insert, update, delete on public.user_roles from anon;
revoke execute on function public.current_user_access_level() from public;
revoke execute on function public.current_user_access_level() from anon;
revoke usage on schema public from anon;

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.lessons to authenticated;
grant select, insert, update, delete on public.students to authenticated;
grant select on public.user_roles to authenticated;
grant execute on function public.current_user_access_level() to authenticated;

insert into public.user_roles (user_id, email, access_level)
select auth_users.id, auth_users.email, 'readonly'
from auth.users as auth_users
where lower(auth_users.email) in (
  'valiera.kuliesh.2001@yandex.ru',
  'nata_williams@mail.ru'
)
on conflict (user_id) do update
set
  email = excluded.email,
  access_level = excluded.access_level;
