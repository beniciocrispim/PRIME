begin;
-- One optional, neutral topic per daily preset. No identifiers, free text, media,
-- exact publish times, topic popularity counts or new permission grants.
alter table prime_private.community_posts
 add column topic text check(topic in ('treino','peito','costas','pernas','ombros','cardio','mobilidade','recuperacao','habitos'));
create index community_topics_day on prime_private.community_posts(topic,day desc,id);
create function prime_private.community_topic_feed(selected_topic text default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if selected_topic is not null and selected_topic not in ('treino','peito','costas','pernas','ombros','cardio','mobilidade','recuperacao','habitos') then
   raise exception 'community_invalid' using errcode='22023';
 end if;
 return jsonb_build_object(
 'today',current_date,
 'published',exists(select from prime_private.community_posts p where p.owner=me and p.day=current_date),
 'posts',coalesce((
 select jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,'topic',p.topic,'day',p.day,'mine',p.owner=me,
 'supported',exists(select from prime_private.community_support s where s.post_id=p.id and s.owner=me),
 'supports',(select count(*) from prime_private.community_support s where s.post_id=p.id and prime_private.community_active(s.owner) and prime_private.community_visible(s.owner)))
 order by p.day desc,p.id)
 from (select p.* from prime_private.community_posts p
 where p.day between current_date-13 and current_date
 and (selected_topic is null or p.topic=selected_topic)
 and prime_private.community_active(p.owner) and prime_private.community_visible(p.owner)
 and not exists(select from prime_private.community_hidden h where h.post_id=p.id and h.owner=me)
 order by (p.owner=me) desc,p.day desc,p.id limit 60) p
 ),'[]'::jsonb));
end;$$;
create function prime_private.community_publish_topic(milestone text,selected_topic text default null) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if milestone is null or milestone not in ('workout','first','return','rest','mobility') or
 (selected_topic is not null and selected_topic not in ('treino','peito','costas','pernas','ombros','cardio','mobilidade','recuperacao','habitos')) then
   raise exception 'community_invalid' using errcode='22023';
 end if;
 insert into prime_private.community_posts(owner,kind,topic) values(me,milestone,selected_topic);
end;$$;
create function public.prime_community_topic_feed(selected_topic text default null) returns jsonb
language sql stable security invoker set search_path='' as $$select prime_private.community_topic_feed($1)$$;
create function public.prime_community_publish_topic(milestone text,selected_topic text default null) returns void
language sql security invoker set search_path='' as $$select prime_private.community_publish_topic($1,$2)$$;
revoke all on function prime_private.community_topic_feed(text),prime_private.community_publish_topic(text,text),public.prime_community_topic_feed(text),public.prime_community_publish_topic(text,text) from public,anon,authenticated;
grant execute on function prime_private.community_topic_feed(text),prime_private.community_publish_topic(text,text),public.prime_community_topic_feed(text),public.prime_community_publish_topic(text,text) to authenticated;
commit;
