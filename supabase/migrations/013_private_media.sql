-- Media foundation: private, account-scoped; no public exposure or changed social rights.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('prime-private-media','prime-private-media',false,20000000,array['image/jpeg','video/mp4','video/webm'])
on conflict (id) do nothing;
create table public.prime_media_items (
 id uuid primary key,
 owner uuid not null references public.prime_profiles(id) on delete cascade,
 kind text not null check(kind in ('post','story','short','progress')),
 audience text not null default 'private' check(audience='private'),
 caption text not null default '' check(char_length(caption)<=1000),
 layout jsonb not null default '{}'::jsonb check(jsonb_typeof(layout)='object' and octet_length(layout::text)<=16000),
 status text not null default 'draft' check(status in ('draft','ready','deleting')),
 created_at timestamptz not null default now(),
 ready_at timestamptz,
 unique(owner,id)
);
create table public.prime_media_assets (
 id uuid primary key,
 item_id uuid not null,
 owner uuid not null,
 path text not null unique,
 media_kind text not null check(media_kind in ('photo','video')),
 mime text not null check(mime in ('image/jpeg','video/mp4','video/webm')),
 size int not null check(size between 1 and 20000000),
 width int not null check(width between 1 and 4096),
 height int not null check(height between 1 and 4096),
 duration_ms int not null default 0,
 position int not null check(position between 0 and 9),
 foreign key(owner,item_id) references public.prime_media_items(owner,id) on delete cascade,
 unique(item_id,position),
 check(path=owner::text||'/'||id::text||case mime when 'image/jpeg' then '.jpg' when 'video/mp4' then '.mp4' else '.webm' end),
 check((media_kind='photo' and mime='image/jpeg' and duration_ms=0 and size<=3000000) or
       (media_kind='video' and mime in ('video/mp4','video/webm') and duration_ms between 1 and 60000))
);
create index prime_media_items_owner on public.prime_media_items(owner,created_at desc,id);
create index prime_media_assets_item on public.prime_media_assets(item_id);
alter table public.prime_media_items enable row level security;
alter table public.prime_media_assets enable row level security;
grant select on public.prime_media_items,public.prime_media_assets to authenticated;
create policy prime_private_items_read on public.prime_media_items for select to authenticated using(owner=(select auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false');
create policy prime_private_assets_read on public.prime_media_assets for select to authenticated using(owner=(select auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false');
create policy prime_private_media_upload on storage.objects for insert to authenticated with check(
 bucket_id='prime-private-media' and coalesce(auth.jwt()->>'is_anonymous','false')='false' and
 exists(select 1 from public.prime_media_assets a join public.prime_media_items i on i.id=a.item_id
 where a.owner=(select auth.uid()) and a.path=storage.objects.name and i.status='draft')
);
create policy prime_private_media_read on storage.objects for select to authenticated using(
 bucket_id='prime-private-media' and split_part(name,'/',1)=(select auth.uid())::text and coalesce(auth.jwt()->>'is_anonymous','false')='false'
);
create policy prime_private_media_delete on storage.objects for delete to authenticated using(
 bucket_id='prime-private-media' and split_part(name,'/',1)=(select auth.uid())::text and coalesce(auth.jwt()->>'is_anonymous','false')='false'
);
-- Reserve one logical item atomically. The server serializes quotas per account. The client
-- may not update owner, audience, MIME, sizes, or status directly.
create function prime_private.media_reserve(item uuid, kind text, caption text, layout jsonb, files jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); n int; part jsonb; aid uuid; mime text; p int:=0; existing int; total bigint; expected bigint;
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'media_access' using errcode='42501'; end if;
 if not exists(select 1 from public.prime_profiles where id=me) then raise exception 'media_access' using errcode='42501'; end if;
 if item is null or kind is null or kind not in ('post','story','short','progress') or caption is null or char_length(caption)>1000
 or layout is null or jsonb_typeof(layout)<>'object' or octet_length(layout::text)>16000
 or files is null or jsonb_typeof(files)<>'array' then raise exception 'media_invalid' using errcode='22023'; end if;
 n:=jsonb_array_length(files);
 if n<1 or n>10 or (kind in ('story','short','progress') and n<>1) then raise exception 'media_invalid' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtext('prime-media:'||me::text));
 if exists(select 1 from public.prime_media_items where id=item) then
   if not exists(select 1 from public.prime_media_items where id=item and owner=me and prime_media_items.kind=media_reserve.kind and status in ('draft','ready'))
   then raise exception 'media_conflict' using errcode='23505'; end if;
   -- Repeated reservation is idempotent only with identical asset IDs/order/type/size.
   if (select count(*) from public.prime_media_assets where item_id=item)<>n then raise exception 'media_conflict' using errcode='23505'; end if;
   for part in select value from jsonb_array_elements(files) loop
     if not exists(select 1 from public.prime_media_assets a where a.item_id=item and a.owner=me and a.position=p and a.id=(part->>'id')::uuid
      and a.mime=part->>'mime' and a.size=(part->>'size')::int and a.width=(part->>'width')::int and a.height=(part->>'height')::int and a.duration_ms=(part->>'duration_ms')::int)
     then raise exception 'media_conflict' using errcode='23505'; end if; p:=p+1;
   end loop;
   return;
 end if;
 -- Only one incomplete reservation per owner prevents accumulating unverified
 -- objects while retries are in progress. Charge full object limit if a commit
 -- has not yet reconciled metadata.
 if exists(select 1 from public.prime_media_items where owner=me and status<>'ready') then
   raise exception 'media_pending' using errcode='22023';
 end if;
 select count(*),coalesce(sum(greatest(a.size,coalesce((to_jsonb(o)->'metadata'->>'size')::bigint,0))),0)
 into existing,total from public.prime_media_assets a left join storage.objects o
 on o.bucket_id='prime-private-media' and o.name=a.path where a.owner=me;
 select coalesce(sum((value->>'size')::bigint),0) into expected from jsonb_array_elements(files);
 -- Storage enforces 20 MB per object; reservation is charged at that ceiling
 -- until the server reconciles upload metadata. Reserve at most ten new
 -- objects at a time, and never exceed 200 MB actual+worst-case.
 if existing+n>40 or total+expected>100000000 or total+n*20000000>200000000 then
   raise exception 'media_quota' using errcode='22023';
 end if;
 insert into public.prime_media_items(id,owner,kind,caption,layout) values(item,me,kind,caption,layout);
 for part in select value from jsonb_array_elements(files) loop
    aid:=(part->>'id')::uuid; mime:=part->>'mime';
    if mime not in ('image/jpeg','video/mp4','video/webm') or (kind='short' and mime='image/jpeg') or (kind='story' and (part->>'duration_ms')::int>30000) then
       raise exception 'media_invalid' using errcode='22023'; end if;
    insert into public.prime_media_assets(id,item_id,owner,path,media_kind,mime,size,width,height,duration_ms,position)
    values(aid,item,me,me::text||'/'||aid::text||case mime when 'image/jpeg' then '.jpg' when 'video/mp4' then '.mp4' else '.webm' end,
       case when mime='image/jpeg' then 'photo' else 'video' end,mime,(part->>'size')::int,(part->>'width')::int,(part->>'height')::int,(part->>'duration_ms')::int,p);
    p:=p+1;
 end loop;
end;$$;
create function prime_private.media_commit(item uuid) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'media_access' using errcode='42501'; end if;
 if not exists(select 1 from public.prime_media_items where id=item and owner=me and status in ('draft','ready')) then raise exception 'media_access' using errcode='42501'; end if;
 if not exists(select 1 from public.prime_media_assets where item_id=item and owner=me) or exists(
  select 1 from public.prime_media_assets a where a.item_id=item and a.owner=me and not exists(
  select 1 from storage.objects o where o.bucket_id='prime-private-media' and o.name=a.path
  and to_jsonb(o)->'metadata'->>'size'=a.size::text and to_jsonb(o)->'metadata'->>'mimetype'=a.mime))
 then raise exception 'media_incomplete' using errcode='22023'; end if;
 if (select coalesce(sum(a.size),0) from public.prime_media_assets a join public.prime_media_items i on i.id=a.item_id where a.owner=me and (i.status='ready' or i.id=item))>100000000 then raise exception 'media_quota' using errcode='22023'; end if;
 update public.prime_media_items set status='ready',ready_at=coalesce(ready_at,now()) where id=item and owner=me;
end;$$;
create function prime_private.media_edit(item uuid, new_caption text, new_layout jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'media_access' using errcode='42501'; end if;
 update public.prime_media_items set caption=new_caption,layout=new_layout where id=item and owner=auth.uid() and status='ready';
 if not found then raise exception 'media_access' using errcode='42501'; end if;
end;$$;
create function prime_private.media_begin_delete(item uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'media_access' using errcode='42501'; end if;
 update public.prime_media_items set status='deleting' where id=item and owner=auth.uid();
 if not found then raise exception 'media_access' using errcode='42501'; end if;
end;$$;
create function prime_private.media_remove(item uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'media_access' using errcode='42501'; end if;
 if exists(select 1 from public.prime_media_assets a join storage.objects o on o.name=a.path and o.bucket_id='prime-private-media' where a.owner=auth.uid() and a.item_id=item) then raise exception 'media_incomplete' using errcode='22023'; end if;
 delete from public.prime_media_items where id=item and owner=auth.uid() and status='deleting';
end;$$;
create function public.prime_media_reserve(item uuid, kind text, caption text, layout jsonb, files jsonb) returns void language sql security invoker set search_path='' as $$select prime_private.media_reserve($1,$2,$3,$4,$5)$$;
create function public.prime_media_commit(item uuid) returns void language sql security invoker set search_path='' as $$select prime_private.media_commit($1)$$;
create function public.prime_media_edit(item uuid,new_caption text,new_layout jsonb) returns void language sql security invoker set search_path='' as $$select prime_private.media_edit($1,$2,$3)$$;
create function public.prime_media_begin_delete(item uuid) returns void language sql security invoker set search_path='' as $$select prime_private.media_begin_delete($1)$$;
create function public.prime_media_remove(item uuid) returns void language sql security invoker set search_path='' as $$select prime_private.media_remove($1)$$;
revoke all on function prime_private.media_reserve(uuid,text,text,jsonb,jsonb),prime_private.media_commit(uuid),prime_private.media_edit(uuid,text,jsonb),prime_private.media_begin_delete(uuid),prime_private.media_remove(uuid),
public.prime_media_reserve(uuid,text,text,jsonb,jsonb),public.prime_media_commit(uuid),public.prime_media_edit(uuid,text,jsonb),public.prime_media_begin_delete(uuid),public.prime_media_remove(uuid) from public,anon;
grant execute on function prime_private.media_reserve(uuid,text,text,jsonb,jsonb),prime_private.media_commit(uuid),prime_private.media_edit(uuid,text,jsonb),prime_private.media_begin_delete(uuid),prime_private.media_remove(uuid),
public.prime_media_reserve(uuid,text,text,jsonb,jsonb),public.prime_media_commit(uuid),public.prime_media_edit(uuid,text,jsonb),public.prime_media_begin_delete(uuid),public.prime_media_remove(uuid) to authenticated;
commit;
