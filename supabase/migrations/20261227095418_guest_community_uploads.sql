-- Guest receipts can be matched against the approved catalog. They never grant read access.
create table community_private.guest_intake (
  created_at timestamptz not null default now(),
  source bytea not null,
  payload_hash bytea not null
);
alter table community_private.guest_intake enable row level security;
revoke all on community_private.guest_intake from public, anon, authenticated;

-- This private writer fixes the owner, review state and columns. No table grants for guests.
create function community_private.enqueue_guest(category text, submission jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  content jsonb := submission->'pack';
  headers jsonb := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  network_key bytea;
  fingerprint bytea;
  receipt uuid;
begin
  if auth.uid() is not null or category is null or category not in ('hymns','bible')
    or jsonb_typeof(content) is distinct from 'object'
    or octet_length(submission::text)>8510000
    or coalesce(length(btrim(submission->>'description')),0) not between 1 and 600
    or (category='bible' and (submission->'permission_confirmed' is distinct from 'true'::jsonb
        or coalesce(length(btrim(content->>'translation')),0) not between 1 and 120
        or jsonb_typeof(content->'books') is distinct from 'array'
        or exists(select 1 from jsonb_array_elements(content->'books') book
          where jsonb_typeof(book->'chapters') is distinct from 'array' or nullif(btrim(book->>'name'),'') is null))) then
    raise exception 'Invalid guest submission' using errcode='22023';
  end if;
  -- Short-lived, day-specific throttling keys. Never store raw network addresses.
  network_key := sha256(convert_to(current_date::text||':'||coalesce(headers->>'cf-connecting-ip',headers->>'x-real-ip','unknown'),'UTF8'));
  fingerprint := sha256(convert_to(content::text,'UTF8'));
  perform pg_advisory_xact_lock(20261227,188);
  delete from community_private.guest_intake where created_at < now()-interval '1 day';
  if exists(select 1 from community_private.guest_intake where payload_hash=fingerprint) then
    raise exception 'This pack has already been submitted today' using errcode='P0001';
  end if;
  if (select count(*) from community_private.guest_intake where source=network_key and created_at>now()-interval '1 hour')>=6
     or (select count(*) from community_private.guest_intake)>=80
     or (select count(*) from public.community_packs where submitted_by is null and status='pending')
        +(select count(*) from public.community_resources where submitted_by is null and status='pending')>=120 then
    raise exception 'Guest upload limit reached' using errcode='P0001';
  end if;
  if category='hymns' then
    insert into public.community_packs(submitted_by,pack,language,description,rights_basis,status)
      values(null,content,submission->>'language',submission->>'description',submission->>'rights_basis','pending')
      returning id into receipt;
  else
    insert into public.community_resources(submitted_by,kind,title,contributor,language,description,permission,
      permission_confirmed,rights_basis,source_url,pack,status)
    values(null,'bible',submission->>'title',submission->>'contributor',submission->>'language',
      submission->>'description',submission->>'permission',true,submission->>'rights_basis',
      submission->>'source_url',content,'pending') returning id into receipt;
  end if;
  insert into community_private.guest_intake(source,payload_hash) values(network_key,fingerprint);
  return receipt;
end;
$$;
revoke all on function community_private.enqueue_guest(text,jsonb) from public, anon, authenticated;
grant execute on function community_private.enqueue_guest(text,jsonb) to anon;

-- Parse at definition time so the caller does not need usage on the private schema.
create function public.submit_guest_pack(category text, submission jsonb)
returns uuid language sql volatile security invoker set search_path = ''
return community_private.enqueue_guest(category,submission);
revoke all on function public.submit_guest_pack(text,jsonb) from public, anon, authenticated;
grant execute on function public.submit_guest_pack(text,jsonb) to anon;
