begin;
-- Stories visuais e salas temáticas. Sem texto livre, identidade, contato ou mídia pessoal.
create table prime_private.community_cards (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.prime_profiles(id) on delete cascade,
 kind text not null check(kind in ('story','room')),
 channel text not null,
 phrase text not null,
 theme text not null default '',
 sticker text not null default '',
 day date not null default current_date,
 created_at timestamptz not null default now(),
 check((kind='story' and channel='' and phrase in ('workout','first','return','rest','mobility')
        and theme in ('lime','violet','sunset','ocean') and sticker in ('bolt','star','heart','leaf','check'))
       or (kind='room' and theme='' and sticker='' and (
        (channel='training' and phrase in ('trained','learning','encourage','technique'))
        or (channel='habits' and phrase in ('started','routine','smallsteps','back'))
        or (channel='recovery' and phrase in ('rest','mobility','sleep','balance')))))
);
create unique index community_story_once on prime_private.community_cards(owner,day) where kind='story';
create unique index community_room_once on prime_private.community_cards(owner,channel,phrase,day) where kind='room';
create index community_cards_feed on prime_private.community_cards(kind,channel,day desc,id);
create table prime_private.community_card_hidden (
 card uuid not null references prime_private.community_cards(id) on delete cascade,
 owner uuid not null references public.prime_profiles(id) on delete cascade,
 primary key(card,owner)
);
create index community_card_hidden_owner on prime_private.community_card_hidden(owner);
alter table prime_private.community_cards enable row level security;
alter table prime_private.community_card_hidden enable row level security;
revoke all on prime_private.community_cards,prime_private.community_card_hidden from public,anon,authenticated;
alter table prime_private.community_posts add column support_seen integer not null default 0 check(support_seen>=0);

create function prime_private.community_cards_list(card_kind text,room text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if card_kind is null or room is null or not ((card_kind='story' and room='') or (card_kind='room' and room in ('training','habits','recovery'))) then
   raise exception 'community_invalid' using errcode='22023';
 end if;
 return jsonb_build_object('today',current_date,
 'published',exists(select from prime_private.community_cards c where c.owner=me and c.kind='story' and c.day=current_date),
 'sent',coalesce((select jsonb_agg(c.phrase) from prime_private.community_cards c where c.owner=me and c.kind=card_kind and c.channel=room and c.day=current_date),'[]'::jsonb),
 'cards',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'phrase',c.phrase,'theme',c.theme,'sticker',c.sticker,'day',c.day,'mine',c.owner=me) order by c.day desc,c.id)
 from (select c.* from prime_private.community_cards c
 where c.kind=card_kind and c.channel=room
 and ((card_kind='story' and c.created_at>now()-interval '24 hours') or (card_kind='room' and c.day>=current_date-2))
 and prime_private.community_active(c.owner) and prime_private.community_visible(c.owner)
 and not exists(select from prime_private.community_card_hidden h where h.card=c.id and h.owner=me)
 order by (c.owner=me) desc,c.day desc,c.id limit 60) c),'[]'::jsonb));
end;$$;

create function prime_private.community_card_publish(card_kind text,room text,preset text,card_theme text,card_sticker text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 -- A constraint da tabela valida toda combinação, em vez de confiar no cliente.
 insert into prime_private.community_cards(owner,kind,channel,phrase,theme,sticker)
 values(me,card_kind,room,preset,card_theme,card_sticker);
end;$$;

create function prime_private.community_card_dismiss(card_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if exists(select from prime_private.community_cards c where c.id=card_id and c.owner=me) then
   delete from prime_private.community_cards c where c.id=card_id and c.owner=me;
 elsif exists(select from prime_private.community_cards c where c.id=card_id and c.created_at>now()-interval '3 days'
   and prime_private.community_active(c.owner) and prime_private.community_visible(c.owner)) then
   insert into prime_private.community_card_hidden(card,owner) values(card_id,me) on conflict do nothing;
 end if;
end;$$;

create function prime_private.community_activity() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,'day',p.day,'supports',p.n,'unread',p.n>p.support_seen) order by p.day desc)
 from (select p.id,p.kind,p.day,p.support_seen,(select count(*) from prime_private.community_support s
 where s.post_id=p.id and prime_private.community_active(s.owner) and prime_private.community_visible(s.owner)) n
 from prime_private.community_posts p where p.owner=me and p.day>=current_date-13) p where p.n>0),'[]'::jsonb);
end;$$;
create function prime_private.community_activity_seen() returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 update prime_private.community_posts p set support_seen=(select count(*)::int from prime_private.community_support s
 where s.post_id=p.id and prime_private.community_active(s.owner) and prime_private.community_visible(s.owner))
 where p.owner=me and p.day>=current_date-13;
end;$$;

create function public.prime_community_cards(card_kind text,room text) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_cards_list($1,$2)$$;
create function public.prime_community_card_publish(card_kind text,room text,preset text,card_theme text,card_sticker text) returns void language sql security invoker set search_path='' as $$select prime_private.community_card_publish($1,$2,$3,$4,$5)$$;
create function public.prime_community_card_dismiss(card_id uuid) returns void language sql security invoker set search_path='' as $$select prime_private.community_card_dismiss($1)$$;
create function public.prime_community_activity() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_activity()$$;
create function public.prime_community_activity_seen() returns void language sql security invoker set search_path='' as $$select prime_private.community_activity_seen()$$;
revoke all on function prime_private.community_cards_list(text,text),prime_private.community_card_publish(text,text,text,text,text),prime_private.community_card_dismiss(uuid),prime_private.community_activity(),prime_private.community_activity_seen(),
 public.prime_community_cards(text,text),public.prime_community_card_publish(text,text,text,text,text),public.prime_community_card_dismiss(uuid),public.prime_community_activity(),public.prime_community_activity_seen() from public,anon,authenticated;
grant execute on function prime_private.community_cards_list(text,text),prime_private.community_card_publish(text,text,text,text,text),prime_private.community_card_dismiss(uuid),prime_private.community_activity(),prime_private.community_activity_seen(),
 public.prime_community_cards(text,text),public.prime_community_card_publish(text,text,text,text,text),public.prime_community_card_dismiss(uuid),public.prime_community_activity(),public.prime_community_activity_seen() to authenticated;
commit;
