begin;
create function prime_private.normal(s text) returns text immutable language sql set search_path='' as $$
 select regexp_replace(translate(lower(s),'áàãâäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc'),'[^a-z0-9]','','g')
$$;
create table public.prime_cities(id uuid primary key default gen_random_uuid(),city text not null check(length(trim(city)) between 2 and 55),uf text not null check(uf ~ '^[A-Z]{2}$'));
create unique index prime_city_key on public.prime_cities(prime_private.normal(city),uf);
create table public.prime_gyms(id uuid primary key default gen_random_uuid(), city_id uuid not null references public.prime_cities, brand text not null check(length(trim(brand)) between 2 and 60),unit text not null check(length(trim(unit)) between 1 and 60),equipment text[] not null default '{}',verified boolean not null default false);
create unique index prime_gym_key on public.prime_gyms(city_id,prime_private.normal(brand),prime_private.normal(unit));
create table public.prime_managers(owner uuid references auth.users on delete cascade,gym uuid references public.prime_gyms,primary key(owner,gym));
create table public.prime_rooms(id uuid primary key default gen_random_uuid(),author uuid default auth.uid() references public.prime_profiles on delete cascade,gym uuid unique references public.prime_gyms,title text not null check(length(trim(title)) between 2 and 70),goal int not null default 3 check(goal between 1 and 7),created_at timestamptz default now(),check((author is null)<>(gym is null)));
create table public.prime_members(room uuid references public.prime_rooms on delete cascade,owner uuid default auth.uid() references public.prime_profiles on delete cascade,accepted boolean not null default false,primary key(room,owner));
create index prime_members_owner on public.prime_members(owner);
create table public.prime_board(id uuid primary key default gen_random_uuid(),author uuid not null default auth.uid() references public.prime_profiles on delete cascade,room uuid not null references public.prime_rooms on delete cascade,body text not null check(length(trim(body)) between 1 and 800),plan jsonb check(plan is null or (jsonb_typeof(plan)='object' and octet_length(plan::text)<=35000)), created_at timestamptz default now());
create index prime_board_at on public.prime_board(room,created_at);
create index prime_board_author on public.prime_board(author,created_at);
create table public.prime_finish(event uuid references public.prime_events on delete cascade,owner uuid default auth.uid() references public.prime_profiles on delete cascade, primary key(event,owner));
create table public.prime_content(slug text primary key,kind text not null check(kind in ('tip','plan','exercise')),body jsonb not null,reviewed_on date,reviewer text,check(reviewed_on is null or length(trim(reviewer))>1 and reviewer is not null));
create table public.prime_programs(id uuid primary key default gen_random_uuid(),owner uuid default auth.uid() references auth.users on delete cascade,draft jsonb not null check(octet_length(draft::text)<50000));
create table public.prime_planning(id uuid primary key default gen_random_uuid(),owner uuid default auth.uid() references auth.users on delete cascade,week date not null,plan jsonb not null check(octet_length(plan::text)<100000),unique(owner,week));
do $$declare t text;begin
 foreach t in array array['cities','gyms','managers','rooms','members','board','finish','content','programs','planning'] loop
 t:='prime_'||t;
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy registered_only on public.%I as restrictive for all to authenticated using ((select auth.uid()) is not null and coalesce((select auth.jwt()->>''is_anonymous''),''false'')=''false'')',t);
 end loop;
 foreach t in array array['prime_rooms','prime_board'] loop
 execute format('create trigger prime_limit before insert on public.%I for each row execute function prime_private.limit_write()',t);
 end loop;
end$$;
create function prime_private.in_room(r uuid,accepted_only boolean) returns boolean language sql stable security definer set search_path='' as $$
 select prime_private.adult() and exists(select from public.prime_rooms a left join public.prime_members m on m.room=a.id and m.owner=auth.uid() where a.id=r and (a.author=auth.uid() or ((a.gym is not null or prime_private.friend(a.author)) and m.owner is not null and (m.accepted or not accepted_only))))
$$;
create function prime_private.owner_room(r uuid) returns boolean language sql stable security definer set search_path='' as $$
 select prime_private.adult() and exists(select from public.prime_rooms a where a.id=r and (a.author=auth.uid() or exists(select from public.prime_managers m where m.gym=a.gym and m.owner=auth.uid())))
$$;
create policy catalog on public.prime_cities for select to authenticated using(true);
create policy units on public.prime_gyms for select to authenticated using(verified or prime_private.staff());
create policy admin_gym on public.prime_managers for select to authenticated using(owner=auth.uid());
create policy catalog_room on public.prime_rooms for select to authenticated using(prime_private.adult() and (author=auth.uid() or gym is not null or prime_private.in_room(id,false)));
grant insert(title,goal),update(goal),delete on public.prime_rooms to authenticated;
create policy add_group on public.prime_rooms for insert to authenticated with check(prime_private.adult() and author=auth.uid() and gym is null);
create policy challenges on public.prime_rooms for update to authenticated using(prime_private.owner_room(id));
create policy remove_group on public.prime_rooms for delete to authenticated using(author=auth.uid());
grant insert(room,owner,accepted),update(accepted),delete on public.prime_members to authenticated;
create policy room_invites on public.prime_members for select to authenticated using(owner=auth.uid() or (prime_private.in_room(room,true) and accepted and prime_private.allowed(owner)) or prime_private.owner_room(room));
create policy enroll on public.prime_members for insert to authenticated with check(
 prime_private.adult() and exists(select from public.prime_rooms r where r.id=room and (
 (r.author=auth.uid() and prime_private.friend(owner) and not accepted)
 or (r.gym is not null and owner=auth.uid() and accepted))));
create policy accept_room on public.prime_members for update to authenticated using(owner=auth.uid() and prime_private.in_room(room,false) and not accepted) with check(owner=auth.uid() and accepted);
create policy leave_room on public.prime_members for delete to authenticated using(owner=auth.uid() or prime_private.owner_room(room));
grant insert(room,body,plan),delete on public.prime_board to authenticated;
create policy board_read on public.prime_board for select to authenticated using(prime_private.in_room(room,true) and prime_private.allowed(author) and not exists(select from public.prime_mutes where target=prime_board.author));
create policy board_write on public.prime_board for insert to authenticated with check(author=auth.uid() and prime_private.in_room(room,true));
create policy board_delete on public.prime_board for delete to authenticated using(author=auth.uid() or prime_private.owner_room(room) or prime_private.staff());
create policy room_profiles on public.prime_profiles for select to authenticated using(prime_private.allowed(id) and exists(select from public.prime_members m where m.owner=prime_profiles.id and m.accepted and prime_private.in_room(m.room,true)));
grant insert(event),delete on public.prime_finish to authenticated;
create policy finish_add on public.prime_finish for insert to authenticated with check(owner=auth.uid() and exists(select from public.prime_events e where e.id=event and e.status='accepted') and exists(select from public.prime_sessions s where s.owner=auth.uid() and s.ended is not null and s.event_id=event::text));
create policy finish_read on public.prime_finish for select to authenticated using(exists(select from public.prime_events e where e.id=event and e.status='accepted'));
create policy finish_delete on public.prime_finish for delete to authenticated using(owner=auth.uid());
create policy published on public.prime_content for select to authenticated using(reviewed_on is not null);
grant insert(draft),update(draft),delete on public.prime_programs to authenticated;
grant insert(week,plan),update(plan),delete on public.prime_planning to authenticated;
create policy pro on public.prime_programs for all to authenticated using(owner=auth.uid() and exists(select from public.prime_rights where owner=auth.uid() and professional));
create policy premium on public.prime_planning for all to authenticated using(owner=auth.uid() and exists(select from public.prime_rights where owner=auth.uid() and plus_until>now()));
create function prime_private.manage(ticket uuid,answer_text text,brand_name text,unit_name text,city_name text,state_code text,unit_id uuid,gear text[]) returns void language plpgsql security definer set search_path='' as $$
declare cid uuid; uid uuid;
begin
 if not prime_private.staff() or not exists(select from public.prime_support where id=ticket and category in ('Academia','Equipamento','Correção') and answer is null) then raise exception 'unauthorized'; end if;
 insert into public.prime_cities(city,uf) values(trim(city_name),upper(trim(state_code))) on conflict do nothing;
 select id into cid from public.prime_cities where prime_private.normal(city)=prime_private.normal(city_name) and uf=upper(trim(state_code));
 if unit_id is null then
 insert into public.prime_gyms(city_id,brand,unit,verified,equipment) values(cid,trim(brand_name),trim(unit_name),true,gear) returning id into uid;
 insert into public.prime_rooms(gym,author,title) values(uid,null,left(brand_name||' · '||unit_name,70));
 else
 update public.prime_gyms set city_id=cid,brand=trim(brand_name),unit=trim(unit_name),equipment=gear where id=unit_id;
 if not found then raise exception 'unit';end if;
 update public.prime_rooms set title=left(brand_name||' · '||unit_name,70) where gym=unit_id;
 end if;
 update public.prime_support set answer=answer_text where id=ticket;
end;$$;
create function public.prime_review_gym(ticket uuid,answer_text text,brand_name text,unit_name text,city_name text,state_code text,unit_id uuid,gear text[]) returns void language sql security invoker set search_path='' as $$select prime_private.manage($1,$2,$3,$4,$5,$6,$7,$8)$$;
create function prime_private.metrics(g uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; n int;
begin
 if g is null then
 if not prime_private.staff() then raise exception 'unauthorized'; end if;
 with totals as (select a.id,a.created_at,min(to_timestamp(s.ended/1000.0)) first_at,max(to_timestamp(s.ended/1000.0)) last_at from public.prime_profiles a left join public.prime_sessions s on s.owner=a.id group by a.id)
 select jsonb_build_object('Perfis',count(*),'Ativação em 24 h',count(*) filter(where first_at<=created_at+interval '1 day'),'Primeiro treino',count(first_at),'Retorno em outro dia',count(*) filter(where last_at::date>first_at::date),'Retorno após 7 dias',count(*) filter(where last_at>=first_at+interval '7 days'),'Convites aceitos', (select count(*) from public.prime_events where status='accepted')) into result from totals;
 else
 if not exists(select from public.prime_managers where gym=g and owner=auth.uid()) then raise exception 'unauthorized';end if;
 select count(*) into n from public.prime_members m join public.prime_rooms r on m.room=r.id where r.gym=g and m.accepted;
 if n<10 then return jsonb_build_object('Amostra insuficiente','Mínimo de 10 participantes');end if;
 select jsonb_build_object('Participantes',n,'Autores ativos em 30 dias',count(distinct b.author),'Publicações em 30 dias',count(*)) into result from public.prime_board b join public.prime_rooms r on r.id=b.room where r.gym=g and b.created_at>=now()-interval '30 days';
 end if;
 return result;
end;$$;
create function public.prime_metrics(g uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.metrics(g)$$;
revoke execute on all functions in schema prime_private from public,anon;
revoke execute on function public.prime_review_gym(uuid,text,text,text,text,text,uuid,text[]), public.prime_metrics(uuid) from public,anon;
grant execute on function public.prime_review_gym(uuid,text,text,text,text,text,uuid,text[]),public.prime_metrics(uuid),prime_private.manage(uuid,text,text,text,text,text,uuid,text[]),prime_private.metrics(uuid),prime_private.in_room(uuid,boolean),prime_private.owner_room(uuid),prime_private.normal(text) to authenticated;
commit;
