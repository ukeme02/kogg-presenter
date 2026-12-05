-- Reviewed, text-only song packs. Existing operator libraries are independent.
create table public.community_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  can_review boolean not null default false
);

create table public.community_packs (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid default auth.uid() references auth.users (id) on delete set null,
  pack jsonb not null,
  title text generated always as (pack ->> 'name') stored,
  contributor text generated always as (pack ->> 'contributor') stored,
  song_count integer generated always as (
    case when jsonb_typeof(pack -> 'songs') = 'array' then jsonb_array_length(pack -> 'songs') end
  ) stored,
  language text not null check (length(btrim(language)) between 1 and 80),
  rights_basis text not null check (rights_basis in ('public-domain', 'original', 'permission')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint community_pack_review_time check ((status = 'pending') = (reviewed_at is null)),
  constraint community_pack_format check (
    octet_length(pack::text) <= 1000000
    and jsonb_typeof(pack) = 'object'
    and pack @> '{"format":"kogg-song-pack","version":1,"permissionConfirmed":true}'
    and coalesce(jsonb_typeof(pack -> 'name') = 'string' and length(btrim(pack ->> 'name')) between 1 and 200, false)
    and coalesce(jsonb_typeof(pack -> 'contributor') = 'string' and length(btrim(pack ->> 'contributor')) between 1 and 200, false)
    and coalesce(jsonb_typeof(pack -> 'permission') = 'string' and length(btrim(pack ->> 'permission')) between 1 and 2000, false)
    and coalesce(jsonb_array_length(case when jsonb_typeof(pack -> 'songs') = 'array' then pack -> 'songs' end) between 1 and 200, false)
    and not jsonb_path_exists(pack, '$.songs[*] ? (@.type() != "object" || !exists(@.title ? (@.type() == "string")) || !exists(@.lyrics ? (@.type() == "string")))')
  )
);
create index community_packs_catalog_idx on public.community_packs (status, created_at desc, id desc);
create index community_packs_submitter_idx on public.community_packs (submitted_by, created_at desc);

alter table public.community_members enable row level security;
alter table public.community_packs enable row level security;
revoke all on public.community_members, public.community_packs from public, anon, authenticated;
grant select (user_id, can_review) on public.community_members to authenticated;
grant select (id, title, contributor, song_count, language, rights_basis, status, created_at, pack)
  on public.community_packs to anon, authenticated;
grant insert (pack, language, rights_basis), update (status, reviewed_at)
  on public.community_packs to authenticated;

create policy "Accounts read their own community membership"
  on public.community_members for select to authenticated using ((select auth.uid()) = user_id);

create policy "Anyone reads approved community packs"
  on public.community_packs for select to anon, authenticated using (status = 'approved');

create policy "Contributors read their submissions and reviewers read the queue"
  on public.community_packs for select to authenticated using (
    (select auth.uid()) = submitted_by or
    (select exists(select 1 from public.community_members where user_id = (select auth.uid()) and can_review))
  );

create policy "Invited contributors submit pending packs"
  on public.community_packs for insert to authenticated with check (
    (select auth.uid()) = submitted_by and status = 'pending' and
    (select exists(select 1 from public.community_members where user_id = (select auth.uid())))
  );

create policy "Reviewers approve or decline packs"
  on public.community_packs for update to authenticated using (
    (select exists(select 1 from public.community_members where user_id = (select auth.uid()) and can_review))
  ) with check (
    status in ('approved', 'declined') and
    (select exists(select 1 from public.community_members where user_id = (select auth.uid()) and can_review))
  );

-- Published starter pack uses traditional texts already bundled with Presenter.
insert into public.community_packs (submitted_by, language, rights_basis, status, reviewed_at, pack)
values (null, 'English', 'public-domain', 'approved', now(), $pack$
{
  "format": "kogg-song-pack",
  "version": 1,
  "name": "Traditional Hymns Starter Pack",
  "contributor": "KOGG MEDIA AFRICA LABS",
  "permission": "Traditional public-domain English hymn texts. The authors of the original hymns are credited with each song.",
  "permissionConfirmed": true,
  "songs": [
    {
      "title": "Amazing Grace",
      "author": "John Newton · 1779",
      "lyrics": "[Verse 1]\nAmazing grace! how sweet the sound\nThat saved a wretch like me!\nI once was lost, but now am found;\nWas blind, but now I see.\n\n[Verse 2]\n'Twas grace that taught my heart to fear,\nAnd grace my fears relieved;\nHow precious did that grace appear\nThe hour I first believed!\n\n[Verse 3]\nThrough many dangers, toils and snares,\nI have already come;\n'Tis grace hath brought me safe thus far,\nAnd grace will lead me home.\n\n[Verse 4]\nWhen we've been there ten thousand years,\nBright shining as the sun,\nWe've no less days to sing God's praise\nThan when we'd first begun.",
      "source": {"url":"https://hymnary.org/text/amazing_grace_how_sweet_the_sound","credits":"John Newton’s original hymn with a traditional closing stanza. Text from the KOGG-Presenter traditional collection."},
      "linesPerSlide": 4
    },
    {
      "title": "Holy, Holy, Holy! Lord God Almighty!",
      "author": "Reginald Heber · 1826",
      "lyrics": "[Verse 1]\nHoly, holy, holy! Lord God Almighty!\nEarly in the morning our song shall rise to Thee;\nHoly, holy, holy! Merciful and mighty!\nGod in Three Persons, blessed Trinity!\n\n[Verse 2]\nHoly, holy, holy! All the saints adore Thee,\nCasting down their golden crowns around the glassy sea;\nCherubim and seraphim falling down before Thee,\nWho wert, and art, and evermore shalt be.\n\n[Verse 3]\nHoly, holy, holy! though the darkness hide Thee,\nThough the eye of sinful man Thy glory may not see;\nOnly Thou art holy; there is none beside Thee,\nPerfect in power, in love and purity.",
      "source": {"url":"https://hymnary.org/text/holy_holy_holy_lord_god_almighty_early","credits":"Reginald Heber. Text from the KOGG-Presenter traditional collection."},
      "linesPerSlide": 4
    }
  ]
}
$pack$::jsonb);
