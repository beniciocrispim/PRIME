begin;
-- Conquistas coletivas não identificáveis. Independente da permissão social adulta.
-- Dados pessoais, texto livre, mídia, horários e vínculos não fazem parte desta API.
create table prime_private.community_posts (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.prime_profiles(id) on delete cascade,
  day date not null default current_date,
  kind text not null check (kind in ('workout','first','return','rest','mobility')),
  unique(owner,day)
);
create index community_posts_day on prime_private.community_posts(day desc,id);
create table prime_private.community_support (
  post_id uuid not null references prime_private.community_posts(id) on delete cascade,
  owner uuid not null references public.prime_profiles(id) on delete cascade,
  primary key(post_id,owner)
);
create index community_support_owner on prime_private.community_support(owner);
create table prime_private.community_hidden (
  post_id uuid not null references prime_private.community_posts(id) on delete cascade,
  owner uuid not null references public.prime_profiles(id) on delete cascade,
  primary key(post_id,owner)
);
create index community_hidden_owner on prime_private.community_hidden(owner);
alter table prime_private.community_posts enable row level security;
alter table prime_private.community_support enable row level security;
alter table prime_private.community_hidden enable row level security;
revoke all on prime_private.community_posts,prime_private.community_support,prime_private.community_hidden from public,anon,authenticated;

-- Auxiliar interna: sem conta anônima, banida, apagada ou com suspensão vigente.
create function prime_private.community_active(member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from auth.users u join public.prime_profiles p on p.id=u.id
 where u.id=member and not coalesce(u.is_anonymous,false)
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()))
 and not (exists(select from public.prime_reports r where r.target=member and r.resolution like 'Acesso social suspenso. %')
 and not exists(select from public.prime_rights r where r.owner=member and r.social_ok));
$$;
revoke all on function prime_private.community_active(uuid) from public,anon,authenticated;
-- Respeita bloqueios existentes sem aproveitar o gate exclusivo da rede adulta.
create function prime_private.community_visible(member uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not exists(select from public.prime_blocks b
 where (b.owner=auth.uid() and b.target=member) or (b.target=auth.uid() and b.owner=member))
 and not exists(select from public.prime_mutes m where m.owner=auth.uid() and m.target=member)
$$;
revoke all on function prime_private.community_visible(uuid) from public,anon,authenticated;
create function prime_private.community_require() returns uuid
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true'
 or not prime_private.community_active(auth.uid()) then
   raise exception 'community_access' using errcode='42501';
 end if;
 return auth.uid();
end;$$;
revoke all on function prime_private.community_require() from public,anon,authenticated;

-- Apenas a projeção mínima sai do banco: nem owner, nem perfil, nem horário.
create function prime_private.community_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 return jsonb_build_object(
 'today',current_date,
 'published',exists(select from prime_private.community_posts p where p.owner=me and p.day=current_date),
 'posts',coalesce((
 select jsonb_agg(jsonb_build_object('id',p.id,'kind',p.kind,'day',p.day,'mine',p.owner=me,
 'supported',exists(select from prime_private.community_support s where s.post_id=p.id and s.owner=me),
 'supports',(select count(*) from prime_private.community_support s where s.post_id=p.id and prime_private.community_active(s.owner) and prime_private.community_visible(s.owner)))
 order by p.day desc,p.id)
 from (select p.* from prime_private.community_posts p
 where p.day between current_date-13 and current_date
 and prime_private.community_active(p.owner) and prime_private.community_visible(p.owner)
 and not exists(select from prime_private.community_hidden h where h.post_id=p.id and h.owner=me)
 order by (p.owner=me) desc,p.day desc,p.id limit 60) p
 ),'[]'::jsonb));
end;$$;

create function prime_private.community_publish(milestone text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if milestone is null or milestone not in ('workout','first','return','rest','mobility') then
   raise exception 'community_invalid' using errcode='22023';
 end if;
 insert into prime_private.community_posts(owner,kind) values(me,milestone);
end;$$;

create function prime_private.community_react(post uuid, enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if enabled is null or not exists(select from prime_private.community_posts p
 where p.id=post and p.owner<>me and p.day between current_date-13 and current_date
 and prime_private.community_active(p.owner) and prime_private.community_visible(p.owner)
 and not exists(select from prime_private.community_hidden h where h.post_id=post and h.owner=me)) then
   raise exception 'community_unavailable' using errcode='42501';
 end if;
 if enabled then
   insert into prime_private.community_support(post_id,owner) values(post,me) on conflict do nothing;
 else
   delete from prime_private.community_support where post_id=post and owner=me;
 end if;
end;$$;

create function prime_private.community_remove(post uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 delete from prime_private.community_posts where id=post and owner=me;
end;$$;

create function prime_private.community_hide(post uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 if exists(select from prime_private.community_posts p where p.id=post and p.owner<>me
 and p.day between current_date-13 and current_date and prime_private.community_active(p.owner)
 and prime_private.community_visible(p.owner)) then
   delete from prime_private.community_support where post_id=post and owner=me;
   insert into prime_private.community_hidden(post_id,owner) values(post,me) on conflict do nothing;
 end if;
end;$$;

-- RPCs públicas são invocadoras; o código privilegiado fica no schema privado.
create function public.prime_community_feed() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_feed()$$;
create function public.prime_community_publish(milestone text) returns void language sql security invoker set search_path='' as $$select prime_private.community_publish($1)$$;
create function public.prime_community_react(post uuid,enabled boolean) returns void language sql security invoker set search_path='' as $$select prime_private.community_react($1,$2)$$;
create function public.prime_community_remove(post uuid) returns void language sql security invoker set search_path='' as $$select prime_private.community_remove($1)$$;
create function public.prime_community_hide(post uuid) returns void language sql security invoker set search_path='' as $$select prime_private.community_hide($1)$$;
revoke all on function prime_private.community_feed(),prime_private.community_publish(text),prime_private.community_react(uuid,boolean),prime_private.community_remove(uuid),prime_private.community_hide(uuid),
 public.prime_community_feed(),public.prime_community_publish(text),public.prime_community_react(uuid,boolean),public.prime_community_remove(uuid),public.prime_community_hide(uuid) from public,anon,authenticated;
grant execute on function prime_private.community_feed(),prime_private.community_publish(text),prime_private.community_react(uuid,boolean),prime_private.community_remove(uuid),prime_private.community_hide(uuid),
 public.prime_community_feed(),public.prime_community_publish(text),public.prime_community_react(uuid,boolean),public.prime_community_remove(uuid),public.prime_community_hide(uuid) to authenticated;
commit;
