-- Draftroom schema. Run once in the Supabase SQL editor.

-- Public profile for each auth user, so people can be found by email when sharing.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text not null
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'Untitled document' check (char_length(title) between 1 and 120),
  content text not null default '' check (char_length(content) <= 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.document_shares (
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (document_id, user_id)
);

create index if not exists documents_owner_idx on public.documents (owner_id);
create index if not exists shares_user_idx on public.document_shares (user_id);

-- Create a profile automatically when a user signs up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helpers run as definer so policies on the two tables don't recurse into each other.
create or replace function public.is_doc_owner(doc uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from documents where id = doc and owner_id = auth.uid());
$$;

create or replace function public.has_doc_access(doc uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from documents where id = doc and owner_id = auth.uid())
      or exists (select 1 from document_shares where document_id = doc and user_id = auth.uid());
$$;

alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_shares enable row level security;

-- Profiles: any signed-in user can look people up (internal tool).
drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select to authenticated using (true);

-- Documents: owner has full control (owner_id is checked directly so a just-inserted
-- row is readable in the same statement); shared users can read and edit.
drop policy if exists "docs select" on public.documents;
create policy "docs select" on public.documents for select to authenticated
  using (owner_id = auth.uid() or public.has_doc_access(id));
drop policy if exists "docs insert" on public.documents;
create policy "docs insert" on public.documents for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "docs update" on public.documents;
create policy "docs update" on public.documents for update to authenticated
  using (owner_id = auth.uid() or public.has_doc_access(id))
  with check (owner_id = auth.uid() or public.has_doc_access(id));
drop policy if exists "docs delete" on public.documents;
create policy "docs delete" on public.documents for delete to authenticated using (owner_id = auth.uid());

-- Shares: only the owner manages them; the shared user can see their own row.
drop policy if exists "shares select" on public.document_shares;
create policy "shares select" on public.document_shares for select to authenticated
  using (user_id = auth.uid() or public.is_doc_owner(document_id));
drop policy if exists "shares insert" on public.document_shares;
create policy "shares insert" on public.document_shares for insert to authenticated
  with check (public.is_doc_owner(document_id) and user_id <> auth.uid());
drop policy if exists "shares delete" on public.document_shares;
create policy "shares delete" on public.document_shares for delete to authenticated
  using (public.is_doc_owner(document_id));

-- Non-owners must not be able to hand the document to someone else.
create or replace function public.protect_owner() returns trigger
language plpgsql as $$
begin
  if new.owner_id <> old.owner_id then
    raise exception 'owner cannot be changed';
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists documents_protect_owner on public.documents;
create trigger documents_protect_owner before update on public.documents
  for each row execute function public.protect_owner();

-- ============================================================================
-- Roles, email invites and access requests
-- ============================================================================

-- Each share is either view-only or editable.
alter table public.document_shares add column if not exists role text not null default 'editor'
  check (role in ('viewer', 'editor'));

create or replace function public.can_edit_doc(doc uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from documents where id = doc and owner_id = auth.uid())
      or exists (select 1 from document_shares where document_id = doc and user_id = auth.uid() and role = 'editor');
$$;

-- Viewers can read but not update.
drop policy if exists "docs update" on public.documents;
create policy "docs update" on public.documents for update to authenticated
  using (owner_id = auth.uid() or public.can_edit_doc(id))
  with check (owner_id = auth.uid() or public.can_edit_doc(id));

-- Owners can change a person's role.
drop policy if exists "shares update" on public.document_shares;
create policy "shares update" on public.document_shares for update to authenticated
  using (public.is_doc_owner(document_id)) with check (public.is_doc_owner(document_id));

-- Invites for people who don't have an account yet. The token goes in the email link.
create table if not exists public.document_invites (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  email text not null check (email = lower(email)),
  role text not null default 'editor' check (role in ('viewer', 'editor')),
  token uuid not null unique default gen_random_uuid(),
  invited_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (document_id, email)
);
alter table public.document_invites enable row level security;

-- Owners see and manage their documents' invites. Accepting runs on the server
-- with the service role after checking the signed-in email matches.
drop policy if exists "invites owner all" on public.document_invites;
create policy "invites owner all" on public.document_invites for all to authenticated
  using (public.is_doc_owner(document_id))
  with check (public.is_doc_owner(document_id) and invited_by = auth.uid());

-- Requests for (edit) access, from viewers or from people with no access.
create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  message text check (char_length(message) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists access_requests_one_pending
  on public.access_requests (document_id, requester_id) where status = 'pending';
alter table public.access_requests enable row level security;

drop policy if exists "requests select" on public.access_requests;
create policy "requests select" on public.access_requests for select to authenticated
  using (requester_id = auth.uid() or public.is_doc_owner(document_id));
drop policy if exists "requests insert" on public.access_requests;
create policy "requests insert" on public.access_requests for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending' and not public.is_doc_owner(document_id));
drop policy if exists "requests owner update" on public.access_requests;
create policy "requests owner update" on public.access_requests for update to authenticated
  using (public.is_doc_owner(document_id)) with check (public.is_doc_owner(document_id));

-- ============================================================================
-- Download tracking: a document is a "draft" until downloaded, and again after
-- any edit made since the last download.
-- ============================================================================
alter table public.documents add column if not exists downloaded_at timestamptz;

-- Only real edits (title or content) count as "edited"; recording a download doesn't.
create or replace function public.protect_owner() returns trigger
language plpgsql as $$
begin
  if new.owner_id <> old.owner_id then
    raise exception 'owner cannot be changed';
  end if;
  if new.title is distinct from old.title or new.content is distinct from old.content then
    new.updated_at := now();
  end if;
  return new;
end $$;
