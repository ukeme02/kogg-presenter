alter table public.community_packs
  add column description text not null default '' check (char_length(description) <= 600);
grant select (description), insert (description) on public.community_packs to authenticated;
grant select (description) on public.community_packs to anon;

drop policy "Invited contributors submit pending packs" on public.community_packs;
create policy "Signed-in contributors submit hymns for review"
  on public.community_packs for insert to authenticated with check (
    (select auth.uid()) = submitted_by and status = 'pending'
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean),false)
  );

create table public.community_resources (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('bible','template')),
  submitted_by uuid default auth.uid() references auth.users(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  contributor text not null check (char_length(btrim(contributor)) between 1 and 200),
  language text not null check (char_length(btrim(language)) between 1 and 80),
  description text not null check (char_length(btrim(description)) between 1 and 600),
  permission text not null check (char_length(btrim(permission)) between 1 and 2000),
  permission_confirmed boolean not null check (permission_confirmed),
  rights_basis text not null check (rights_basis in ('public-domain','original','permission')),
  source_url text check (source_url is null or (source_url ~ '^https://' and length(source_url) <= 1000)),
  pack jsonb,
  builtin_file text,
  item_count integer generated always as (
    case when builtin_file = 'data/web.json' then 66
      when kind = 'bible' and jsonb_typeof(pack -> 'books') = 'array' then jsonb_array_length(pack -> 'books')
      when kind = 'template' and jsonb_typeof(pack #> '{deck,items}') = 'array' then jsonb_array_length(pack #> '{deck,items}')
    end
  ) stored,
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check ((status = 'pending') = (reviewed_at is null)),
  check (
    case when builtin_file is not null then kind = 'bible' and builtin_file = 'data/web.json' and pack is null and submitted_by is null
      when pack is null or jsonb_typeof(pack) <> 'object' then false
      when kind = 'bible' then coalesce(item_count = 66 and octet_length(pack::text) <= 8500000, false)
      when kind = 'template' then coalesce(item_count between 1 and 100 and octet_length(pack::text) <= 180000
        and pack @> '{"format":"kogg-slide-template","version":1}', false)
      else false end
  )
);
create index community_resources_catalog_idx on public.community_resources (status, created_at desc, id desc);
create index community_resources_owner_idx on public.community_resources (submitted_by, status, created_at desc);

alter table public.community_resources enable row level security;
revoke all on public.community_resources from public, anon, authenticated;
grant select (id, kind, title, contributor, language, description, permission, rights_basis, source_url, pack,
  builtin_file, item_count, status, created_at) on public.community_resources to anon, authenticated;
grant insert (kind, title, contributor, language, description, permission, permission_confirmed, rights_basis,
  source_url, pack), update (status, reviewed_at) on public.community_resources to authenticated;

create policy "Anyone reads approved resources"
  on public.community_resources for select to anon, authenticated using (status = 'approved');
create policy "Contributors and reviewers read resources awaiting review"
  on public.community_resources for select to authenticated using (
    submitted_by = (select auth.uid()) or
    (select exists(select 1 from public.community_members where user_id = (select auth.uid()) and can_review))
  );
create policy "Signed-in contributors submit resources for review"
  on public.community_resources for insert to authenticated with check (
    submitted_by = (select auth.uid()) and status = 'pending' and builtin_file is null
      and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean),false)
  );
create policy "Reviewers approve or decline resources"
  on public.community_resources for update to authenticated using (
    (select exists(select 1 from public.community_members where user_id = (select auth.uid()) and can_review))
  ) with check (
    status in ('approved','declined') and
    (select exists(select 1 from public.community_members where user_id = (select auth.uid()) and can_review))
  );

create view public.community_catalog with (security_invoker=true) as
select id, 'hymns'::text as kind, title, contributor, language, description, song_count as item_count, rights_basis,
  created_at, concat_ws(' ',title,contributor,language,description) as search_text
from public.community_packs where status='approved'
union all
select id, kind, title, contributor, language, description, item_count, rights_basis,
  created_at, concat_ws(' ',title,contributor,language,description)
from public.community_resources where status='approved';
revoke all on public.community_catalog from public, anon, authenticated;
grant select on public.community_catalog to anon, authenticated;

create schema if not exists community_private;
revoke all on schema community_private from public, anon, authenticated;

create function community_private.check_pending_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.submitted_by is null or new.status <> 'pending' then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.submitted_by::text,20261205));
  if (select count(*) from public.community_packs where submitted_by=new.submitted_by and status='pending')
    + (select count(*) from public.community_resources where submitted_by=new.submitted_by and status='pending') >= 8 then
    raise exception 'You already have eight packs waiting for review.';
  end if;
  return new;
end;
$$;
revoke all on function community_private.check_pending_limit() from public, anon, authenticated;
create trigger public_hymn_submission_limit before insert on public.community_packs
  for each row execute function community_private.check_pending_limit();
create trigger public_resource_submission_limit before insert on public.community_resources
  for each row execute function community_private.check_pending_limit();

-- The barrier applies the current account filter before any client filters.
-- This view exposes submission metadata without disclosing another user's account ID.
create view public.community_inbox with (security_barrier=true) as
with records as (
  select id, 'hymns'::text as kind, title, contributor, language, description, song_count as item_count,
    rights_basis, created_at, status, submitted_by from public.community_packs
  union all
  select id, kind, title, contributor, language, description, item_count,
    rights_basis, created_at, status, submitted_by from public.community_resources
), viewer as (
  select auth.uid() as account, exists(
    select 1 from public.community_members where user_id=auth.uid() and can_review
  ) as reviewer
)
select id, kind, title, contributor, language, description, item_count, rights_basis, created_at, status, 'mine'::text as scope
from records, viewer where viewer.account is not null and submitted_by=viewer.account
union all
select id, kind, title, contributor, language, description, item_count, rights_basis, created_at, status, 'review'::text as scope
from records, viewer where viewer.reviewer and status='pending';
revoke all on public.community_inbox from public, anon, authenticated;
grant select on public.community_inbox to authenticated;

update public.community_packs set description='Two traditional hymns with ready-to-use stanzas and writer credits.'
where submitted_by is null and title='Traditional Hymns Starter Pack';

insert into public.community_resources
  (kind, submitted_by, title, contributor, language, description, permission, permission_confirmed, rights_basis, source_url,
   builtin_file, status, reviewed_at)
values ('bible',null,'World English Bible','eBible.org','English',
  'A 66-book English Bible for offline reading and presentation. The preview includes verse-numbering notes.',
  'The text of the World English Bible is dedicated to the public domain by the translation project. “World English Bible” identifies the edition.',
  true,'public-domain','https://ebible.org/engwebp/copyright.htm','data/web.json','approved',now());

insert into public.community_resources
  (kind, submitted_by, title, contributor, language, description, permission, permission_confirmed, rights_basis, pack, status, reviewed_at)
values ('template',null,'Sunday Service Starter','KOGG MEDIA AFRICA LABS','English',
  'Five editable service slides with a shared design for a Sunday gathering.',
  'KOGG MEDIA AFRICA LABS permits copying, editing, and sharing this starter template.',true,'permission',
  '{"format":"kogg-slide-template","version":1,"name":"Sunday Service Starter","deck":{"uniform":true,"shared":{"background":"blue","textColor":"#ffffff","fontSize":16,"dim":0},"items":[{"title":"Welcome to Church"},{"title":"Praise and Worship"},{"title":"Scripture Reading"},{"title":"Announcements"},{"title":"Closing Prayer"}]}}',
  'approved',now());
