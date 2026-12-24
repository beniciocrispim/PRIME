begin;
-- Hashtag normalization runs in the database so older captions participate immediately.
-- The index contains only tags from existing RLS-protected posts, never private media,
-- chat messages, anonymous community cards or profile identifiers.
create function prime_private.post_hashtags(caption text) returns text[]
language sql immutable strict parallel safe security invoker set search_path='' as $$
 select coalesce(array_agg(distinct tag order by tag),array[]::text[]) from (
  select regexp_replace(pg_catalog.normalize(lower(m[1]), 'NFD'), '[̀-ͯ]', '', 'g') as tag
  from regexp_matches(pg_catalog.normalize(caption,'NFC'),'(?<![[:alnum:]_])#([[:alnum:]_]{1,48})(?![[:alnum:]_])','g') m
 ) t where tag<>''
$$;
revoke all on function prime_private.post_hashtags(text) from public,anon,authenticated;
grant execute on function prime_private.post_hashtags(text) to authenticated;
create index prime_posts_hashtag_idx on public.prime_posts using gin (prime_private.post_hashtags(body));
create index prime_posts_order_idx on public.prime_posts(created_at desc,id desc);
-- SECURITY INVOKER: the caller's existing read_feed and blocked/eligibility policy
-- is evaluated on each row, including subsequent pages. No global count or suggestions
-- from hidden posts, no anonymous access, no query pattern interpretation.
create function public.prime_hashtag_search(term text,before_time timestamptz default null,before_id uuid default null,excluded text[] default array[]::text[])
returns setof public.prime_posts language sql stable security invoker set search_path='' as $$
 select p.* from public.prime_posts p
 where prime_private.social_eligible(auth.uid())
   and term is not null and length(term) between 1 and 48
   and term ~ '^[[:alnum:]_]+$'
   and prime_private.post_hashtags(p.body) @> array[regexp_replace(pg_catalog.normalize(lower(term),'NFD'),'[̀-ͯ]','','g')]
   and not (prime_private.post_hashtags(p.body) && coalesce(excluded,array[]::text[]))
   and ((before_time is null and before_id is null) or (before_time is not null and before_id is not null and (p.created_at,p.id)<(before_time,before_id)))
 order by p.created_at desc,p.id desc limit 25
$$;
revoke all on function public.prime_hashtag_search(text,timestamptz,uuid,text[]) from public,anon,authenticated;
grant execute on function public.prime_hashtag_search(text,timestamptz,uuid,text[]) to authenticated;
commit;
