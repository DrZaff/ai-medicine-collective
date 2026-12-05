-- 028: Remix (members' spin-offs of a creation) and "Suggest a change"
--
-- Run once in the Supabase SQL Editor, after 001-026 (027 is the Hospital
-- Kombat rooms, which may or may not have run; this file doesn't need it).
-- Dashboard > SQL Editor > New query > paste this whole file > Run. Running it
-- a second time does no harm.
--
-- What it does:
--   1. Creations can be open to remixing. An author ticks "Let members remix
--      this" and uploads the app's code (one web page, .html, up to 1 MB) into
--      a new PRIVATE storage bucket, creation-code. The code of a creation
--      that is open to remixing can be read by approved members only (not by
--      visitors); authors read their own; moderators read everything.
--   2. A spin-off is an ordinary creation (it goes through moderator review)
--      with remix_of set to the creation it came from, or remix_of_site set to
--      one of the Collective's own games or apps (e.g. games/antibiose.html).
--      Its credit line ("Antibiose by AI Medicine Collective") is stored when
--      it is made, so it survives if the original is removed. A published
--      spin-off's code can be read by anyone: play.html runs it, sandboxed.
--      The original never changes.
--   3. set_remix_open(): authors (and moderators) can open or close remixing,
--      and add or replace the code, on a creation that is already published.
--      Only a moderator can swap the code of a published spin-off (its code
--      is what visitors run, so changes go through a moderator).
--   4. "Suggest a change": creation_suggestions and one vote per member per
--      suggestion. A suggestion on a member's creation also lands in the
--      creator's inbox on this site (and so in their email alert). The
--      creator or a moderator marks it planned, done or declined.
--
-- The site works before and after this runs: until then it hides Remix,
-- spin-offs and suggestions.

-- ---------------------------------------------------------------- 1. columns

alter table public.projects
  add column if not exists remix_open boolean not null default false,
  add column if not exists remix_of uuid
    constraint projects_remix_of_fkey references public.projects (id) on delete set null,
  add column if not exists remix_of_site text
    constraint projects_remix_of_site_check check (remix_of_site ~ '^(games|apps)/[a-z0-9-]{2,60}\.html$'),
  add column if not exists remix_credit text
    constraint projects_remix_credit_check check (char_length(remix_credit) <= 300),
  add column if not exists code_path text
    constraint projects_code_path_check check (char_length(code_path) <= 300);

comment on column public.projects.remix_open is
  'The author lets approved members remix this creation (its code is in code_path).';
comment on column public.projects.remix_of is
  'For a spin-off: the member creation it was remixed from.';
comment on column public.projects.remix_of_site is
  'For a spin-off of one of the Collective''s own games or apps: that page''s path.';
comment on column public.projects.remix_credit is
  'For a spin-off: "<original title> by <original creator>", set by the database when the spin-off is made.';
comment on column public.projects.code_path is
  'The app''s code (one .html file) in the private creation-code bucket, inside the uploader''s own folder.';

create index if not exists projects_remix_of_idx on public.projects (remix_of) where remix_of is not null;
create index if not exists projects_remix_of_site_idx on public.projects (remix_of_site) where remix_of_site is not null;

-- Rules on the shape of a row (added once; a second run skips them)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'projects_remix_shape_check') then
    alter table public.projects
      add constraint projects_remix_shape_check check (
        -- one source at most, and only creations can be remixed
        not (remix_of is not null and remix_of_site is not null)
        and (kind = 'project' or (remix_of is null and remix_of_site is null and not remix_open and code_path is null))
        -- open to remixing means there is code to remix
        and (not remix_open or code_path is not null)
      );
  end if;
end;
$$;

-- Visitors read the remix columns with the other public columns (007);
-- members already have table-wide select.
grant select (remix_open, remix_of, remix_of_site, remix_credit, code_path) on public.projects to anon;
grant insert (remix_open, remix_of, remix_of_site, code_path) on public.projects to authenticated;
grant update (remix_open, code_path) on public.projects to authenticated;

-- Code must be a file the author uploaded into their own folder: the insert
-- and author-update policies from 025 are replaced with versions that also
-- check code_path (everything else is unchanged).
drop policy if exists "projects: members submit their own" on public.projects;
create policy "projects: members submit their own"
  on public.projects
  for insert
  to authenticated
  with check (
    public.is_member()
    and author_id = (select auth.uid())
    and (file_path is null or file_path like (select auth.uid())::text || '/%')
    and (preview_path is null or preview_path like (select auth.uid())::text || '/%')
    and (code_path is null or code_path like (select auth.uid())::text || '/%')
  );

drop policy if exists "projects: authors edit own unpublished" on public.projects;
create policy "projects: authors edit own unpublished"
  on public.projects
  for update
  to authenticated
  using (author_id = (select auth.uid()) and status in ('pending', 'rejected'))
  with check (
    author_id = (select auth.uid())
    and (file_path is null or file_path like (select auth.uid())::text || '/%')
    and (preview_path is null or preview_path like (select auth.uid())::text || '/%')
    and (code_path is null or code_path like (select auth.uid())::text || '/%')
  );

-- ---------------------------------------------------------------- 2. spin-offs

-- A spin-off may only come from a published creation that is open to
-- remixing (or from the member's own creation), and its credit line is
-- written here, never by the browser.
create or replace function public.check_remix_source()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  source record;
begin
  -- Members can't change the source later (no column grant); this runs on an
  -- update only when the original is deleted (remix_of becomes null), and the
  -- spin-off keeps its credit line.
  if tg_op = 'UPDATE' then
    new.remix_credit := old.remix_credit;
    return new;
  end if;

  if new.remix_of is not null then
    if new.remix_of = new.id then
      raise exception 'A creation can''t be a spin-off of itself';
    end if;
    select p.title, p.status, p.remix_open, p.author_id, p.kind, coalesce(a.full_name, 'a member') as author_name
      into source
      from public.projects p
      left join public.profiles a on a.id = p.author_id
     where p.id = new.remix_of;
    if not found
       or source.kind <> 'project'
       or not ((source.status = 'published' and source.remix_open) or source.author_id = new.author_id) then
      raise exception 'You can only remix a published creation that is open to remixing';
    end if;
    new.remix_credit := left(source.title || ' by ' || source.author_name, 300);
  elsif new.remix_of_site is not null then
    new.remix_credit := left(
      initcap(replace(regexp_replace(new.remix_of_site, '^(games|apps)/|\.html$', '', 'g'), '-', ' '))
      || ' by AI Medicine Collective', 300);
  else
    new.remix_credit := null;
  end if;

  -- a spin-off is run by visitors, so it must carry its code
  if new.remix_credit is not null and new.code_path is null then
    raise exception 'A spin-off needs its code';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_remix_source() from public, anon, authenticated;

drop trigger if exists projects_check_remix_source on public.projects;
create trigger projects_check_remix_source
  before insert or update of remix_of, remix_of_site on public.projects
  for each row execute function public.check_remix_source();

-- ---------------------------------------------------------------- 3. remixing a published creation

create or replace function public.set_remix_open(target uuid, open boolean, new_code_path text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  p record;
begin
  select id, author_id, kind, status, code_path, remix_credit
    into p
    from public.projects
   where id = target;
  if not found or p.kind <> 'project' then
    raise exception 'No such creation';
  end if;
  if not (public.is_moderator() or (public.is_member() and p.author_id = me)) then
    raise exception 'Only the creator or a moderator can change this';
  end if;

  if new_code_path is not null and new_code_path is distinct from p.code_path then
    if new_code_path not like me::text || '/%' then
      raise exception 'The code must be a file you uploaded';
    end if;
    -- visitors run a published spin-off's code: a moderator checks any change
    if p.remix_credit is not null and p.status = 'published' and not public.is_moderator() then
      raise exception 'To change the code of a published spin-off, share it as a new version or ask a moderator';
    end if;
  end if;

  if open and coalesce(new_code_path, p.code_path) is null then
    raise exception 'Upload the app''s code first';
  end if;

  update public.projects
     set remix_open = open,
         code_path = coalesce(new_code_path, code_path)
   where id = target;
end;
$$;

revoke execute on function public.set_remix_open(uuid, boolean, text) from public, anon;
grant execute on function public.set_remix_open(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------- 4. the private code bucket

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('creation-code', 'creation-code', false, 1048576,  -- 1 MB
        array['text/html'])
on conflict (id) do update
   set public = false,
       file_size_limit = excluded.file_size_limit,
       allowed_mime_types = excluded.allowed_mime_types;

-- Who may read one code file (SECURITY DEFINER, so it doesn't depend on what
-- the caller may read in projects)
create or replace function public.can_read_creation_code(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    ((select auth.uid()) is not null and split_part(object_name, '/', 1) = (select auth.uid())::text)
    or public.is_moderator()
    or exists (
      select 1 from public.projects p
       where p.code_path = object_name
         and p.kind = 'project'
         and p.status = 'published'
         and (p.remix_credit is not null                 -- a spin-off: anyone can run it
              or (p.remix_open and public.is_member())))  -- an original: members remix it
$$;

revoke execute on function public.can_read_creation_code(text) from public;
grant execute on function public.can_read_creation_code(text) to anon, authenticated;

drop policy if exists "creation code: members, owners and moderators read" on storage.objects;
create policy "creation code: members, owners and moderators read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'creation-code' and public.can_read_creation_code(name));

drop policy if exists "creation code: members upload into their own folder" on storage.objects;
create policy "creation code: members upload into their own folder"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'creation-code'
    and public.is_member()
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "creation code: owner or moderator deletes" on storage.objects;
create policy "creation code: owner or moderator deletes"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'creation-code'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_moderator())
  );

-- No update policy: code files are never changed in place (a new version is
-- a new file), so a published spin-off can't be swapped behind a moderator.

-- ---------------------------------------------------------------- 5. suggestions

create table if not exists public.creation_suggestions (
  id          uuid primary key default gen_random_uuid(),
  -- a member's creation, or one of the Collective's own (site_key, e.g. 'antibiose')
  project_id  uuid references public.projects (id) on delete cascade,
  site_key    text check (site_key ~ '^[a-z0-9-]{2,40}$'),
  author_id   uuid not null default auth.uid()
              constraint creation_suggestions_author_id_fkey references public.profiles (id) on delete cascade,
  body        text not null check (char_length(btrim(body)) between 5 and 1000),
  status      text not null default 'open' check (status in ('open', 'planned', 'done', 'declined')),
  created_at  timestamptz not null default now(),
  constraint creation_suggestions_one_target check ((project_id is null) <> (site_key is null))
);

comment on table public.creation_suggestions is
  'Members'' ideas for changing a creation. Readable by approved members; the creator or a moderator sets the status.';

create index if not exists creation_suggestions_project_idx on public.creation_suggestions (project_id, created_at desc);
create index if not exists creation_suggestions_site_idx on public.creation_suggestions (site_key, created_at desc);

create table if not exists public.creation_suggestion_votes (
  suggestion_id uuid not null references public.creation_suggestions (id) on delete cascade,
  voter_id      uuid not null default auth.uid()
                constraint creation_suggestion_votes_voter_id_fkey references public.profiles (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (suggestion_id, voter_id)
);

alter table public.creation_suggestions enable row level security;
alter table public.creation_suggestion_votes enable row level security;

-- Is this something members can see and suggest changes to?
create or replace function public.suggestion_target_open(target_project uuid, target_site text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_site is not null
      or exists (select 1 from public.projects p
                  where p.id = target_project and p.kind = 'project' and p.status = 'published');
$$;

revoke execute on function public.suggestion_target_open(uuid, text) from public, anon;
grant execute on function public.suggestion_target_open(uuid, text) to authenticated;

drop policy if exists "suggestions: members read" on public.creation_suggestions;
create policy "suggestions: members read"
  on public.creation_suggestions
  for select
  to authenticated
  using (public.is_moderator() or (public.is_member() and public.suggestion_target_open(project_id, site_key)));

drop policy if exists "suggestions: members suggest" on public.creation_suggestions;
create policy "suggestions: members suggest"
  on public.creation_suggestions
  for insert
  to authenticated
  with check (
    public.is_member()
    and author_id = (select auth.uid())
    and status = 'open'
    and public.suggestion_target_open(project_id, site_key)
  );

drop policy if exists "suggestions: author or moderator deletes" on public.creation_suggestions;
create policy "suggestions: author or moderator deletes"
  on public.creation_suggestions
  for delete
  to authenticated
  using (author_id = (select auth.uid()) or public.is_moderator());

drop policy if exists "suggestion votes: members read" on public.creation_suggestion_votes;
create policy "suggestion votes: members read"
  on public.creation_suggestion_votes
  for select
  to authenticated
  using (public.is_member());

drop policy if exists "suggestion votes: members vote once" on public.creation_suggestion_votes;
create policy "suggestion votes: members vote once"
  on public.creation_suggestion_votes
  for insert
  to authenticated
  with check (public.is_member() and voter_id = (select auth.uid()));

drop policy if exists "suggestion votes: take back your own" on public.creation_suggestion_votes;
create policy "suggestion votes: take back your own"
  on public.creation_suggestion_votes
  for delete
  to authenticated
  using (voter_id = (select auth.uid()));

revoke all on public.creation_suggestions from anon, authenticated;
revoke all on public.creation_suggestion_votes from anon, authenticated;
grant select, delete on public.creation_suggestions to authenticated;
grant insert (project_id, site_key, body) on public.creation_suggestions to authenticated;
grant select, delete on public.creation_suggestion_votes to authenticated;
grant insert (suggestion_id) on public.creation_suggestion_votes to authenticated;

-- The creator (of a member's creation) or a moderator marks a suggestion
create or replace function public.set_suggestion_status(target uuid, new_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
begin
  if new_status not in ('open', 'planned', 'done', 'declined') then
    raise exception 'Unknown status';
  end if;
  select cs.id, p.author_id as creator
    into s
    from public.creation_suggestions cs
    left join public.projects p on p.id = cs.project_id
   where cs.id = target;
  if not found then
    raise exception 'No such suggestion';
  end if;
  -- (a suggestion on one of the Collective's own games has no creator here:
  -- moderators only)
  if not (public.is_moderator()
          or (public.is_member() and s.creator is not null and s.creator = (select auth.uid()))) then
    raise exception 'Only the creator or a moderator can mark a suggestion';
  end if;
  update public.creation_suggestions set status = new_status where id = target;
end;
$$;

revoke execute on function public.set_suggestion_status(uuid, text) from public, anon;
grant execute on function public.set_suggestion_status(uuid, text) to authenticated;

-- A new suggestion: at most 20 a day per member, and a copy goes to the
-- creator's inbox on this site (which sends their email alert, from 011)
create or replace function public.after_creation_suggestion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
begin
  if (select count(*) from public.creation_suggestions
       where author_id = new.author_id and created_at > now() - interval '1 day') > 20 then
    raise exception 'That''s a lot of suggestions for one day. Please try again tomorrow.';
  end if;

  if new.project_id is not null then
    select id, title, author_id into p from public.projects where id = new.project_id;
    if found and p.author_id <> new.author_id then
      insert into public.project_messages (project_id, sender_id, recipient_id, body)
      values (p.id, new.author_id, p.author_id,
              left('Suggested change for "' || p.title || '": ' || btrim(new.body)
                   || E'\n\nSee every suggestion and mark this one planned, done or declined: '
                   || 'https://www.aimedicinecollective.com/hub.html?project=' || p.id::text || '#suggestions', 2000));
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.after_creation_suggestion() from public, anon, authenticated;

drop trigger if exists creation_suggestions_after_insert on public.creation_suggestions;
create trigger creation_suggestions_after_insert
  after insert on public.creation_suggestions
  for each row execute function public.after_creation_suggestion();
