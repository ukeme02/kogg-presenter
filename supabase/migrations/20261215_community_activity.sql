-- Community activity is independent of private submissions. No public actor lists.
begin;
create table if not exists community_private.pack_likes (
  ref text not null,
  member uuid not null references auth.users(id) on delete cascade,
  primary key (ref, member)
);
create table if not exists community_private.pack_downloads (
  ref text not null,
  event_id uuid not null,
  primary key (ref, event_id)
);
alter table community_private.pack_likes enable row level security;
alter table community_private.pack_downloads enable row level security;
revoke all on community_private.pack_likes, community_private.pack_downloads from public, anon, authenticated;

-- A batch read, or exactly one idempotent action followed by its updated totals.
create or replace function public.community_activity(
  refs text[], liked boolean default null, download_id uuid default null
) returns table (pack_ref text, likes bigint, downloads bigint, mine boolean)
language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  target text := refs[1];
  visible text[];
begin
  if coalesce(cardinality(refs),0) not between 1 and 32 or array_ndims(refs) <> 1
      or array_lower(refs,1) <> 1 or (liked is not null and download_id is not null)
      or ((liked is not null or download_id is not null) and cardinality(refs) <> 1) then
    raise exception 'Invalid activity request' using errcode = '22023';
  end if;
  -- Six distributed starter decks and currently published catalog entries only.
  select array_agg(distinct key) into visible
  from unnest(refs) as requested(key)
  where key ~ '^template:6f676700-2026-4000-8000-00000000000[1-6]$'
    or exists (select 1 from public.community_catalog c where c.kind || ':' || c.id::text = key);
  if liked is not null or download_id is not null then
    if visible is null then raise exception 'Unknown pack' using errcode = '22023'; end if;
    if liked is not null then
      if viewer is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'Sign in to like' using errcode = '42501'; end if;
      if liked then
        insert into community_private.pack_likes values(target,viewer) on conflict do nothing;
      else
        delete from community_private.pack_likes where ref=target and member=viewer;
      end if;
    else
      insert into community_private.pack_downloads values(target,download_id) on conflict do nothing;
    end if;
  end if;
  return query select key,
    (select count(*) from community_private.pack_likes where ref=key),
    (select count(*) from community_private.pack_downloads where ref=key),
    exists(select 1 from community_private.pack_likes where ref=key and member=viewer)
  from unnest(visible) as chosen(key);
end;
$$;
revoke all on function public.community_activity(text[],boolean,uuid) from public;
grant execute on function public.community_activity(text[],boolean,uuid) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
