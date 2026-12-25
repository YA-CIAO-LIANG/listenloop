-- A photo of the learner's own as the page background (D309). Additive.
--
-- The browser shrinks the photo to a JPEG and uploads it straight to
-- this private bucket with a signed upload URL the server makes after
-- checking the account may add one; it's read only through signed URLs
-- the server makes for its owner. Files are named <user id>/<uuid>.jpg.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wallpapers', 'wallpapers', false, 3145728, array['image/jpeg']);

-- Each photo the account keeps, for good (D309).
create table public.photo_backgrounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  path text not null unique check (
    path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
  ),
  -- How strongly the page's ground washes over it (lib/photo-background.ts).
  scrim_light numeric(3, 2) not null check (scrim_light between 0.5 and 1),
  scrim_dark numeric(3, 2) not null check (scrim_dark between 0.5 and 1),
  created_at timestamptz not null default now(),
  constraint photo_backgrounds_owner check (starts_with(path, user_id::text || '/'))
);
create index photo_backgrounds_user on public.photo_backgrounds (user_id);

-- One row per photo the account may add: a purchase (written by the
-- payment webhook once payments open) or a gift from an admin.
create table public.photo_background_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('purchase', 'gift')),
  payment_id text,
  created_at timestamptz not null default now()
);
create index photo_background_credits_user on public.photo_background_credits (user_id);

alter table public.photo_backgrounds enable row level security;
alter table public.photo_background_credits enable row level security;

-- Owners read their own; every write goes through the server (service role).
create policy "Own photo backgrounds" on public.photo_backgrounds
for select to authenticated
using ((select auth.uid()) = user_id);
create policy "Own photo background credits" on public.photo_background_credits
for select to authenticated
using ((select auth.uid()) = user_id);

revoke insert, update, delete on public.photo_backgrounds from anon, authenticated;
revoke insert, update, delete on public.photo_background_credits from anon, authenticated;
revoke select on public.photo_backgrounds from anon;
revoke select on public.photo_background_credits from anon;

-- Rollback: (deletes every photo background; empty the bucket first)
--   drop table public.photo_background_credits;
--   drop table public.photo_backgrounds;
--   delete from storage.buckets where id = 'wallpapers';
