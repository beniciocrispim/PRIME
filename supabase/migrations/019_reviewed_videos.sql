begin;
-- No public media bucket. Private source remains inaccessible to other accounts.
-- Technical verification receipts are writable only by the service validator.
create table prime_private.video_validation(
 asset_id uuid primary key references public.prime_media_assets on delete cascade,
 object_id uuid not null,
 object_version text not null,
 byte_sha256 text not null check(byte_sha256 ~ '^[0-9a-f]{64}$'),
 mime text not null check(mime in ('video/mp4','video/webm')),
 size int not null check(size between 1 and 20000000),
 width int not null check(width between 1 and 4096),
 height int not null check(height between 1 and 4096),
 duration_ms int not null check(duration_ms between 1 and 60000),
 verified_at timestamptz not null default now()
);
alter table prime_private.video_validation enable row level security;
revoke all on prime_private.video_validation from public,anon,authenticated;
create table public.prime_video_reviews(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.prime_profiles on delete cascade,
 item_id uuid not null references public.prime_media_items on delete cascade,
 asset_id uuid not null references public.prime_media_assets on delete cascade,
 object_id uuid not null,
 object_version text not null,
 byte_sha256 text not null,
 caption text not null,
 layout jsonb not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected','revoked')),
 created_at timestamptz not null default now(),
 decided_at timestamptz,
 reviewer uuid references public.prime_profiles on delete set null,
 decision_reason text check(length(decision_reason)<=500)
);
create unique index video_one_active_review on public.prime_video_reviews(asset_id) where status in ('pending','approved');
create index video_review_owner on public.prime_video_reviews(owner,created_at desc);
create index video_review_queue on public.prime_video_reviews(status,created_at desc);
alter table public.prime_video_reviews enable row level security;
revoke all on public.prime_video_reviews from public,anon,authenticated;
grant select(id,owner,item_id,asset_id,caption,status,created_at,decided_at,decision_reason) on public.prime_video_reviews to authenticated;
create policy video_review_owner on public.prime_video_reviews for select to authenticated using(
 owner=auth.uid() and coalesce(auth.jwt()->>'is_anonymous','false')='false');
create function prime_private.video_staff() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(prime_private.social_eligible(auth.uid()),false) and prime_private.staff()
$$;
create policy video_review_staff on public.prime_video_reviews for select to authenticated using(prime_private.video_staff() and owner<>auth.uid() and prime_private.social_eligible(owner));

-- Confirm the asset is a single ready user video. Shared caption/layout snapshots
-- must stay exact. Storage version is mandatory; without it, fail closed.
create function prime_private.video_validate_source(asset_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('asset_id',a.id,'object_id',o.id,'object_version',to_jsonb(o)->>'version','path',o.name,'mime',a.mime,'size',a.size,'width',a.width,'height',a.height,'duration_ms',a.duration_ms,'kind',i.kind)
 from public.prime_media_assets a join public.prime_media_items i on i.id=a.item_id
 join storage.objects o on o.bucket_id='prime-private-media' and o.name=a.path
 where a.id=asset_id and a.owner=auth.uid() and i.status='ready' and a.media_kind='video'
 and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and coalesce(prime_private.social_eligible(auth.uid()),false) and nullif(to_jsonb(o)->>'version','') is not null
$$;
create function public.prime_video_validation_source(asset_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select prime_private.video_validate_source($1)$$;
create function prime_private.video_validation_record(asset_id uuid,object_id uuid,object_version text,byte_sha256 text,measured_mime text,measured_size int,measured_width int,measured_height int,measured_duration_ms int) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.prime_media_assets a join public.prime_media_items i on i.id=a.item_id
 join storage.objects o on o.bucket_id='prime-private-media' and o.name=a.path
 where a.id=video_validation_record.asset_id and a.media_kind='video' and i.status='ready'
 and o.id=video_validation_record.object_id and to_jsonb(o)->>'version'=video_validation_record.object_version and nullif(object_version,'') is not null
 and a.mime=measured_mime and a.size=measured_size and a.width=measured_width and a.height=measured_height
 and abs(a.duration_ms-measured_duration_ms)<=1000) then raise exception 'video_invalid' using errcode='22023'; end if;
 insert into prime_private.video_validation(asset_id,object_id,object_version,byte_sha256,mime,size,width,height,duration_ms)
 values(asset_id,object_id,object_version,byte_sha256,measured_mime,measured_size,measured_width,measured_height,measured_duration_ms)
 on conflict on constraint video_validation_pkey do update set object_id=excluded.object_id,object_version=excluded.object_version,byte_sha256=excluded.byte_sha256,mime=excluded.mime,size=excluded.size,width=excluded.width,height=excluded.height,duration_ms=excluded.duration_ms,verified_at=now();
end;$$;
create function public.prime_video_validation_record(asset_id uuid,object_id uuid,object_version text,byte_sha256 text,measured_mime text,measured_size int,measured_width int,measured_height int,measured_duration_ms int) returns void
language sql security invoker set search_path='' as $$select prime_private.video_validation_record($1,$2,$3,$4,$5,$6,$7,$8,$9)$$;
-- Proof that the designated moderator fetched the validated bytes via the restricted
-- playback service. This is necessary, not sufficient; the human review is explicit.
create table prime_private.video_review_access(
 review_id uuid not null references public.prime_video_reviews on delete cascade,
 reviewer uuid not null references public.prime_profiles on delete cascade,
 accessed_at timestamptz not null default now(),
 byte_sha256 text not null,
 primary key(review_id,reviewer)
);
alter table prime_private.video_review_access enable row level security;
revoke all on prime_private.video_review_access from public,anon,authenticated;
create function prime_private.video_review_access_record(review_id uuid, reviewer uuid, byte_sha256 text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.prime_video_reviews r where id=review_id and status='pending' and r.owner<>video_review_access_record.reviewer and r.byte_sha256=video_review_access_record.byte_sha256) then return; end if;
 if not exists(select 1 from public.prime_rights where owner=reviewer and moderator and social_ok) then return; end if;
 insert into prime_private.video_review_access values(review_id,reviewer,now(),byte_sha256)
 on conflict on constraint video_review_access_pkey do update set accessed_at=now(),byte_sha256=excluded.byte_sha256;
end;$$;
create function public.prime_video_review_access_record(review_id uuid, reviewer uuid, byte_sha256 text) returns void
language sql security invoker set search_path='' as $$select prime_private.video_review_access_record($1,$2,$3)$$;
-- Active status must track the exact reviewed bytes & text, live eligibility
-- and the independent reviewer's continued authority.
create function prime_private.video_snapshot_valid(r public.prime_video_reviews) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.prime_media_items i join public.prime_media_assets a on a.item_id=i.id
 join storage.objects o on o.bucket_id='prime-private-media' and o.name=a.path
 join prime_private.video_validation v on v.asset_id=a.id
 where i.id=r.item_id and a.id=r.asset_id and i.owner=r.owner and i.status='ready' and a.media_kind='video'
 and i.caption=r.caption and i.layout=r.layout
 and o.id=r.object_id and to_jsonb(o)->>'version'=r.object_version and v.object_id=r.object_id and v.object_version=r.object_version and v.byte_sha256=r.byte_sha256)
$$;
create function prime_private.video_reviewer_active(who uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select who is not null and prime_private.community_active(who) and exists(select 1 from public.prime_rights where owner=who and social_ok and moderator)
$$;
create function prime_private.video_review_request(asset_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); a record; result uuid;
begin
 if not coalesce(prime_private.social_eligible(me),false) then raise exception 'social_access' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext('video-review:'||me::text));
 select a0.id,a0.item_id,i.caption,i.layout,o.id as object_id,v.object_version,v.byte_sha256 into a
 from public.prime_media_assets a0 join public.prime_media_items i on i.id=a0.item_id
 join prime_private.video_validation v on v.asset_id=a0.id
 join storage.objects o on o.bucket_id='prime-private-media' and o.name=a0.path and o.id=v.object_id and to_jsonb(o)->>'version'=v.object_version
 where a0.id=video_review_request.asset_id and a0.owner=me and i.status='ready' and a0.media_kind='video' and i.kind in ('post','short','story')
 and (select count(*) from public.prime_media_assets ax where ax.item_id=i.id)=1;
 if not found then raise exception 'video_not_validated' using errcode='22023'; end if;
 if (select count(*) from public.prime_video_reviews r where r.owner=me and r.created_at>now()-interval '1 day')>=5 then raise exception 'prime_rate_limit';end if;
 update public.prime_video_reviews r set status='revoked',decided_at=now(),decision_reason='Conteúdo alterado' where r.asset_id=video_review_request.asset_id and status in ('pending','approved') and not prime_private.video_snapshot_valid(r);
 select r.id into result from public.prime_video_reviews r where r.asset_id=video_review_request.asset_id and status in ('pending','approved');
 if result is not null then return result; end if;
 insert into public.prime_video_reviews(owner,item_id,asset_id,caption,layout,object_id,object_version,byte_sha256)
 values(me,a.item_id,a.id,a.caption,a.layout,a.object_id,a.object_version,a.byte_sha256) returning id into result;
 return result;
end;$$;
create function prime_private.video_review_decide(review_id uuid,approved boolean,reason text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.prime_video_reviews;
begin
 if not prime_private.video_staff() or approved is null then raise exception 'social_access' using errcode='42501'; end if;
 select * into r from public.prime_video_reviews where id=review_id and status='pending' for update;
 if not found or r.owner=auth.uid() or not coalesce(prime_private.social_eligible(r.owner),false) or not prime_private.video_snapshot_valid(r) then raise exception 'video_unavailable' using errcode='42501'; end if;
 if approved and not exists(select 1 from prime_private.video_review_access a where a.review_id=video_review_decide.review_id and a.reviewer=auth.uid() and a.byte_sha256=r.byte_sha256 and a.accessed_at>now()-interval '1 hour') then raise exception 'video_review_not_viewed' using errcode='42501'; end if;
 if reason is null or length(trim(reason)) not between 4 and 500 then raise exception 'video_invalid' using errcode='22023'; end if;
 update public.prime_video_reviews set status=case when approved then 'approved' else 'rejected' end,reviewer=auth.uid(),decided_at=now(),decision_reason=trim(reason) where id=review_id;
end;$$;
create function prime_private.video_review_revoke(review_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'social_access' using errcode='42501';end if;
 update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Publicação removida' where id=review_id and owner=auth.uid() and status in ('pending','approved');
end;$$;
create function prime_private.video_viewable(r public.prime_video_reviews) returns boolean
language sql stable security definer set search_path='' as $$
 select r.status='approved' and prime_private.video_snapshot_valid(r)
 and prime_private.video_reviewer_active(r.reviewer)
 and coalesce(prime_private.social_eligible(r.owner),false)
 and (r.owner=auth.uid() or prime_private.friend(r.owner))
 and not exists(select 1 from public.prime_mutes where owner=auth.uid() and target=r.owner)
$$;
create function prime_private.video_publications() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'owner',r.owner,'asset_id',r.asset_id,'item_id',r.item_id,'caption',r.caption,'created_at',r.created_at) order by r.created_at desc,r.id),'[]'::jsonb)
 from (select * from public.prime_video_reviews r where prime_private.video_viewable(r) order by created_at desc,id limit 60) r
$$;
create function prime_private.video_playback_source(review_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('path',a.path,'object_id',r.object_id,'object_version',r.object_version,'byte_sha256',r.byte_sha256,'mime',a.mime,'size',a.size,'width',a.width,'height',a.height,'duration_ms',a.duration_ms,'kind',i.kind,'asset_id',a.id)
 from public.prime_video_reviews r join public.prime_media_assets a on a.id=r.asset_id join public.prime_media_items i on i.id=r.item_id
 where r.id=review_id and prime_private.video_snapshot_valid(r)
 and (prime_private.video_viewable(r) or (r.status='pending' and r.owner<>auth.uid() and prime_private.video_staff() and coalesce(prime_private.social_eligible(r.owner),false)))
$$;
create function prime_private.video_report(review_id uuid,reason text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.prime_video_reviews;
begin
 select * into r from public.prime_video_reviews where id=review_id for update;
 if not found or r.owner=auth.uid() or not prime_private.video_viewable(r) or reason is null or length(trim(reason)) not between 4 and 450 then raise exception 'video_unavailable' using errcode='42501'; end if;
 insert into public.prime_reports(author,target,reason) values(auth.uid(),r.owner,'Vídeo '||r.id::text||' · '||trim(reason));
 update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Suspenso por denúncia' where id=review_id;
end;$$;
create function public.prime_video_review_request(asset_id uuid) returns uuid language sql security invoker set search_path='' as $$select prime_private.video_review_request($1)$$;
create function public.prime_video_review_decide(review_id uuid,approved boolean,reason text) returns void language sql security invoker set search_path='' as $$select prime_private.video_review_decide($1,$2,$3)$$;
create function public.prime_video_review_revoke(review_id uuid) returns void language sql security invoker set search_path='' as $$select prime_private.video_review_revoke($1)$$;
create function public.prime_video_publications() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.video_publications()$$;
create function public.prime_video_playback_source(review_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.video_playback_source($1)$$;
create function public.prime_video_report(review_id uuid,reason text) returns void language sql security invoker set search_path='' as $$select prime_private.video_report($1,$2)$$;
-- Edits invalidate the previous decision, even if the user later restores the caption.
create function prime_private.video_media_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.caption is distinct from new.caption or old.layout is distinct from new.layout or old.status is distinct from new.status then
 update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Conteúdo alterado ou removido' where item_id=old.id and status in ('pending','approved');
 end if;
 return new;
end;$$;
create trigger prime_video_media_changed after update on public.prime_media_items for each row execute function prime_private.video_media_changed();
revoke all on function prime_private.video_staff(),prime_private.video_validate_source(uuid),prime_private.video_validation_record(uuid,uuid,text,text,text,int,int,int,int),prime_private.video_snapshot_valid(public.prime_video_reviews),prime_private.video_reviewer_active(uuid),prime_private.video_review_request(uuid),prime_private.video_review_decide(uuid,boolean,text),prime_private.video_review_revoke(uuid),prime_private.video_viewable(public.prime_video_reviews),prime_private.video_publications(),prime_private.video_playback_source(uuid),prime_private.video_report(uuid,text),prime_private.video_media_changed(),public.prime_video_validation_source(uuid),public.prime_video_validation_record(uuid,uuid,text,text,text,int,int,int,int),public.prime_video_review_request(uuid),public.prime_video_review_decide(uuid,boolean,text),public.prime_video_review_revoke(uuid),public.prime_video_publications(),public.prime_video_playback_source(uuid),public.prime_video_report(uuid,text) from public,anon,authenticated;
grant execute on function prime_private.video_staff(),prime_private.video_validate_source(uuid),prime_private.video_review_request(uuid),prime_private.video_review_decide(uuid,boolean,text),prime_private.video_review_revoke(uuid),prime_private.video_publications(),prime_private.video_playback_source(uuid),prime_private.video_report(uuid,text),public.prime_video_validation_source(uuid),public.prime_video_review_request(uuid),public.prime_video_review_decide(uuid,boolean,text),public.prime_video_review_revoke(uuid),public.prime_video_publications(),public.prime_video_playback_source(uuid),public.prime_video_report(uuid,text) to authenticated;
grant usage on schema prime_private to service_role;
grant execute on function prime_private.video_validation_record(uuid,uuid,text,text,text,int,int,int,int),public.prime_video_validation_record(uuid,uuid,text,text,text,int,int,int,int) to service_role;
create function prime_private.video_object_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.bucket_id='prime-private-media' then
   if tg_op='DELETE' then
     update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Arquivo alterado ou removido' where object_id=old.id and status in ('pending','approved');
   elsif to_jsonb(old)->>'version' is distinct from to_jsonb(new)->>'version' or old.name is distinct from new.name or old.bucket_id is distinct from new.bucket_id then
     update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Arquivo alterado ou removido' where object_id=old.id and status in ('pending','approved');
   end if;
 end if;
 return null;
end;$$;
create trigger prime_video_object_changed after update or delete on storage.objects for each row execute function prime_private.video_object_changed();
revoke all on function prime_private.video_object_changed() from public,anon,authenticated;
create function prime_private.video_rights_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
   update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Acesso social ou de revisão removido' where status in ('pending','approved') and (owner=old.owner or reviewer=old.owner);
 elsif (old.social_ok and not new.social_ok) or (old.moderator and not new.moderator) then
   update public.prime_video_reviews set status='revoked',decided_at=now(),decision_reason='Acesso social ou de revisão removido' where status in ('pending','approved') and ((owner=old.owner and not new.social_ok) or (reviewer=old.owner and (not new.social_ok or not new.moderator)));
 end if;
 return null;
end;$$;
create trigger prime_video_rights_changed after update or delete on public.prime_rights for each row execute function prime_private.video_rights_changed();
revoke all on function prime_private.video_rights_changed() from public,anon,authenticated;
revoke all on function prime_private.video_review_access_record(uuid,uuid,text),public.prime_video_review_access_record(uuid,uuid,text) from public,anon,authenticated;
grant execute on function prime_private.video_review_access_record(uuid,uuid,text),public.prime_video_review_access_record(uuid,uuid,text) to service_role;
commit;
