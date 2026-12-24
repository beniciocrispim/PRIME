begin;
-- Only already connected and currently age-assured peers may search one another.
-- A separate explicit opt-in is required before revealing the user's handle.
create table prime_private.teen_search_opt_in(
 owner uuid primary key references public.prime_profiles on delete cascade,
 enabled_at timestamptz not null default now()
);
alter table prime_private.teen_search_opt_in enable row level security;
revoke all on prime_private.teen_search_opt_in from public,anon,authenticated;
create function prime_private.teen_search_visibility(enabled boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or enabled is null then raise exception 'teen_access' using errcode='42501';end if;
 if enabled then
  if not prime_private.teen_active(me) then raise exception 'teen_access' using errcode='42501';end if;
  insert into prime_private.teen_search_opt_in(owner) values(me) on conflict do nothing;
 else delete from prime_private.teen_search_opt_in where owner=me;end if;
 return enabled;
end;$$;
create function prime_private.teen_search_status() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(prime_private.teen_active(auth.uid()),false) and coalesce(auth.jwt()->>'is_anonymous','false')='false' and exists(select from prime_private.teen_search_opt_in where owner=auth.uid())
$$;
create function prime_private.teen_people_search(term text) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('handle',p.handle) order by p.handle),'[]'::jsonb)
 from (select p.handle from public.prime_profiles p join prime_private.teen_search_opt_in o on o.owner=p.id
 where prime_private.teen_search_status() and p.id<>auth.uid() and prime_private.teen_circle_linked(auth.uid(),p.id)
 and prime_private.community_visible(p.id) and length(ltrim(trim(coalesce(term,'')),'@')) between 2 and 25
 and ltrim(lower(trim(term)),'@') ~ '^[a-z0-9_]+$'
 and strpos(p.handle,ltrim(lower(trim(term)),'@'))>0 order by p.handle limit 20)p
$$;
create function public.prime_teen_search_visibility(enabled boolean) returns boolean language sql security invoker set search_path='' as $$select prime_private.teen_search_visibility($1)$$;
create function public.prime_teen_search_status() returns boolean language sql stable security invoker set search_path='' as $$select prime_private.teen_search_status()$$;
create function public.prime_teen_people_search(term text) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.teen_people_search($1)$$;
revoke all on function prime_private.teen_search_visibility(boolean),prime_private.teen_search_status(),prime_private.teen_people_search(text),public.prime_teen_search_visibility(boolean),public.prime_teen_search_status(),public.prime_teen_people_search(text) from public,anon,authenticated;
grant execute on function prime_private.teen_search_visibility(boolean),prime_private.teen_search_status(),prime_private.teen_people_search(text),public.prime_teen_search_visibility(boolean),public.prime_teen_search_status(),public.prime_teen_people_search(text) to authenticated;
-- Do not silently restore previous visibility when proof is withdrawn or renewed after expiration.
create function prime_private.teen_search_rights_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or old.valid_until<=now() or new.valid_until<=now() then delete from prime_private.teen_search_opt_in where owner=old.owner;end if;
 return null;
end;$$;
create trigger teen_search_rights_changed after update or delete on prime_private.teen_age_receipts for each row execute function prime_private.teen_search_rights_changed();
revoke all on function prime_private.teen_search_rights_changed() from public,anon,authenticated;
commit;
