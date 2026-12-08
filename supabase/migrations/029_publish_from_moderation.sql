-- 029: publish blog drafts and Instagram posts from the Moderation page.
--
-- The page (moderate.html, publish.js) shows each open blog draft, its
-- Instagram slides and caption, read from GitHub's public API. Admins press
-- PUBLISH, which calls publish_blog_draft(date); that starts the GitHub
-- workflow publish-blog-draft.yml, which merges the draft. The merge posts the
-- Instagram carousel by itself. repost_instagram(date) starts
-- instagram-publish.yml again for a post whose carousel did not go up (Meta
-- sometimes refuses for a while); it never posts the same carousel twice.
--
-- Both use the GitHub token already in Vault as github_actions_token
-- (migration 018: it can start workflows in this repository, nothing more).
-- Every press is recorded in site_publish_log, readable by admins.
--
-- Run once in the Supabase SQL Editor. Needs 018 (pg_net and the Vault token).

create table public.site_publish_log (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('blog', 'instagram')),
  target date not null,
  requested_by uuid references public.profiles(id) on delete set null,
  requested_at timestamptz not null default now()
);

alter table public.site_publish_log enable row level security;

create policy "Admins read the publish log"
  on public.site_publish_log for select
  to authenticated
  using (public.is_admin());

grant select on public.site_publish_log to authenticated;

-- Shared by both functions: admin check, limits, the token, the log
create function public.start_publish_workflow(p_kind text, p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text;
  who text;
  workflow text;
  inputs jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admins can publish from the Moderation page';
  end if;
  if p_kind not in ('blog', 'instagram') then
    raise exception 'Unknown kind';
  end if;
  if p_date is null or p_date < current_date - 60 or p_date > current_date + 7 then
    raise exception 'That date is out of range';
  end if;

  -- A second press while the first is still running does nothing useful
  if exists (select 1 from public.site_publish_log l
              where l.kind = p_kind and l.target = p_date
                and l.requested_at > now() - interval '3 minutes') then
    raise exception 'Already started a moment ago; give it a few minutes';
  end if;
  if (select count(*) from public.site_publish_log l
       where l.requested_at > now() - interval '1 hour') >= 20 then
    raise exception 'Too many requests this hour; try again later';
  end if;

  select s.decrypted_secret into token
    from vault.decrypted_secrets s
   where s.name = 'github_actions_token'
   limit 1;
  if token is null then
    raise exception 'Publishing from the site is not set up (no github_actions_token in Vault). Merge the pull request on GitHub instead.';
  end if;

  -- Shown in the commit message; the workflow cleans it again
  select left(regexp_replace(coalesce(p.full_name, ''), '[^A-Za-z .''-]', '', 'g'), 80)
    into who
    from public.profiles p
   where p.id = auth.uid();

  if p_kind = 'blog' then
    workflow := 'publish-blog-draft.yml';
    inputs := jsonb_build_object('date', to_char(p_date, 'YYYY-MM-DD'), 'requested_by', coalesce(who, ''));
  else
    workflow := 'instagram-publish.yml';
    inputs := jsonb_build_object('date', to_char(p_date, 'YYYY-MM-DD'));
  end if;

  perform net.http_post(
    url := 'https://api.github.com/repos/DrZaff/ai-medicine-collective/actions/workflows/' || workflow || '/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'amc-moderation',
      'Content-Type', 'application/json'),
    body := jsonb_build_object('ref', 'main', 'inputs', inputs)
  );

  insert into public.site_publish_log (kind, target, requested_by)
  values (p_kind, p_date, auth.uid());
end;
$$;

revoke execute on function public.start_publish_workflow(text, date) from public, anon, authenticated;

create function public.publish_blog_draft(p_date date)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.start_publish_workflow('blog', p_date);
$$;

create function public.repost_instagram(p_date date)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.start_publish_workflow('instagram', p_date);
$$;

revoke execute on function public.publish_blog_draft(date) from public, anon;
revoke execute on function public.repost_instagram(date) from public, anon;
grant execute on function public.publish_blog_draft(date) to authenticated;
grant execute on function public.repost_instagram(date) to authenticated;
