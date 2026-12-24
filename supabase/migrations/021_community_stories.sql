begin;
-- Keep existing submissions and original assets. A reviewed story expires 24h after approval.
create or replace function prime_private.community_media_viewable(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select r.status='approved'
 and r.decided_at>now()-case when exists(select 1 from public.prime_media_items i where i.id=r.item_id and i.kind='story') then interval '24 hours' else interval '14 days' end
 and prime_private.community_active(auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and prime_private.community_active(r.owner) and prime_private.community_visible(r.owner)
 and prime_private.video_reviewer_active(r.reviewer) and prime_private.community_media_derivative_valid(r)
$$;
create or replace function prime_private.community_media_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'media_kind',r.media_kind,'day',r.decided_at::date,'mine',r.owner=me) order by r.decided_at::date desc,r.id)
 from(select r.* from public.prime_community_media_submissions r join public.prime_media_items i on i.id=r.item_id
 where i.kind<>'story' and prime_private.community_media_viewable(r) order by r.decided_at::date desc,r.id limit 40)r),'[]'::jsonb);
end;$$;
create function prime_private.community_story_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'media_kind',r.media_kind,'day',r.decided_at::date,'mine',r.owner=me) order by r.decided_at::date desc,r.id)
 from(select r.* from public.prime_community_media_submissions r join public.prime_media_items i on i.id=r.item_id
 where i.kind='story' and prime_private.community_media_viewable(r) order by r.decided_at::date desc,r.id limit 40)r),'[]'::jsonb);
end;$$;
create function public.prime_community_story_feed() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_story_feed()$$;
revoke all on function prime_private.community_story_feed(),public.prime_community_story_feed() from public,anon,authenticated;
grant execute on function prime_private.community_story_feed(),public.prime_community_story_feed() to authenticated;
commit;
