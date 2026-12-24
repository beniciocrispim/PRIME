begin;
-- Anonymous community media is independent of identified adult network rights.
-- Only a sanitized derivative produced by a trusted server can be reviewed or published.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('prime-community-reviewed','prime-community-reviewed',false,3000000,array['image/jpeg'])
on conflict(id) do nothing;
-- No client Storage policies are added for this bucket. All access is via a
-- service-authenticated proxy rechecking the caller's permission and byte hash.
create table public.prime_community_media_submissions(
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.prime_profiles on delete cascade,
 item_id uuid not null references public.prime_media_items on delete cascade,
 asset_id uuid not null references public.prime_media_assets on delete cascade,
 media_kind text not null check(media_kind in ('photo','video')),
 source_object_id uuid not null,
 source_object_version text not null,
 derivative_path text,
 derivative_object_id uuid,
 derivative_object_version text,
 byte_sha256 text check(byte_sha256 ~ '^[0-9a-f]{64}$'),
 measured_mime text check(measured_mime='image/jpeg'),
 measured_size int check(measured_size between 1 and 3000000),
 measured_width int check(measured_width between 1 and 4096),
 measured_height int check(measured_height between 1 and 4096),
 status text not null default 'preparing' check(status in ('preparing','pending','approved','rejected','revoked')),
 created_at timestamptz not null default now(),
 decided_at timestamptz,
 reviewer uuid references public.prime_profiles on delete set null,
 decision_reason text check(length(decision_reason)<=500),
 check(derivative_path is null or derivative_path=id::text||'.jpg'),
 check(status not in ('pending','approved') or
 (media_kind='photo' and derivative_path is not null and derivative_object_id is not null and derivative_object_version is not null and byte_sha256 is not null and measured_size is not null and measured_width is not null and measured_height is not null and measured_mime='image/jpeg'))
);
alter table public.prime_community_media_submissions enable row level security;
revoke all on public.prime_community_media_submissions from public,anon,authenticated;
grant select(id,owner,item_id,asset_id,media_kind,status,created_at,decided_at,decision_reason) on public.prime_community_media_submissions to authenticated;
create unique index community_media_one_active on public.prime_community_media_submissions(asset_id) where status in ('preparing','pending','approved');
create index community_media_owner on public.prime_community_media_submissions(owner,created_at desc);
create index community_media_queue on public.prime_community_media_submissions(status,created_at desc);
create policy community_media_owner_read on public.prime_community_media_submissions for select to authenticated using(owner=auth.uid() and coalesce(auth.jwt()->>'is_anonymous','false')='false');
-- Reviewers see explicit prepared submissions only, never raw private media or
-- preparation queue owned by unverified accounts. UI must not display owner identity.
create policy community_media_staff_read on public.prime_community_media_submissions for select to authenticated using(
 prime_private.video_staff() and owner<>auth.uid() and status in ('pending','approved','rejected','revoked'));
create table prime_private.community_media_access(
 submission_id uuid not null references public.prime_community_media_submissions on delete cascade,
 reviewer uuid not null references public.prime_profiles on delete cascade,
 byte_sha256 text not null,
 accessed_at timestamptz not null default now(),
 primary key(submission_id,reviewer)
);
alter table prime_private.community_media_access enable row level security;
revoke all on prime_private.community_media_access from public,anon,authenticated;
create table prime_private.community_media_reports(
 submission_id uuid not null references public.prime_community_media_submissions on delete cascade,
 reporter uuid not null references public.prime_profiles on delete cascade,
 reason text not null check(length(reason) between 4 and 450),
 created_at timestamptz not null default now(),
 primary key(submission_id,reporter)
);
alter table prime_private.community_media_reports enable row level security;
revoke all on prime_private.community_media_reports from public,anon,authenticated;
create function prime_private.community_media_source_valid(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.prime_media_items i join public.prime_media_assets a on a.item_id=i.id
 join storage.objects o on o.bucket_id='prime-private-media' and o.name=a.path
 where i.id=r.item_id and a.id=r.asset_id and i.owner=r.owner and i.status='ready'
 and o.id=r.source_object_id and to_jsonb(o)->>'version'=r.source_object_version)
$$;
create function prime_private.community_media_derivative_valid(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select r.media_kind='photo' and prime_private.community_media_source_valid(r) and exists(
 select 1 from storage.objects o where o.bucket_id='prime-community-reviewed' and o.name=r.derivative_path
 and o.id=r.derivative_object_id and to_jsonb(o)->>'version'=r.derivative_object_version
 and r.derivative_path=r.id::text||'.jpg' and r.byte_sha256 is not null)
$$;
create function prime_private.community_media_request(asset_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require(); src record; result uuid;
begin
 perform pg_advisory_xact_lock(hashtext('community-media:'||me::text));
 select a.id,a.item_id,a.media_kind,o.id as object_id,to_jsonb(o)->>'version' as object_version into src
 from public.prime_media_assets a join public.prime_media_items i on i.id=a.item_id join storage.objects o on o.bucket_id='prime-private-media' and o.name=a.path
 where a.id=community_media_request.asset_id and a.owner=me and i.status='ready' and i.kind in ('post','story','short') and nullif(to_jsonb(o)->>'version','') is not null
 and (select count(*) from public.prime_media_assets ax where ax.item_id=i.id)=1;
 if not found then raise exception 'community_media_unavailable' using errcode='42501';end if;
 update public.prime_community_media_submissions r set status='revoked',decided_at=now(),decision_reason='Arquivo alterado ou removido'
 where r.asset_id=community_media_request.asset_id and status in ('preparing','pending','approved') and not prime_private.community_media_source_valid(r);
 select r.id into result from public.prime_community_media_submissions r where r.asset_id=community_media_request.asset_id and status in ('preparing','pending','approved');
 if result is not null then return result;end if;
 if (select count(*) from public.prime_community_media_submissions r where r.owner=me and r.created_at>now()-interval '1 day')>=3 then raise exception 'prime_rate_limit';end if;
 insert into public.prime_community_media_submissions(owner,item_id,asset_id,media_kind,source_object_id,source_object_version)
 values(me,src.item_id,src.id,src.media_kind,src.object_id,src.object_version) returning id into result;
 return result;
end;$$;
create function prime_private.community_media_source(submission_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('path',a.path,'asset_id',a.id,'object_id',r.source_object_id,'object_version',r.source_object_version,'mime',a.mime,'size',a.size,'width',a.width,'height',a.height,'media_kind',a.media_kind)
 from public.prime_community_media_submissions r join public.prime_media_assets a on a.id=r.asset_id
 where r.id=submission_id and r.owner=auth.uid() and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and prime_private.community_active(auth.uid()) and r.status='preparing'
 and r.media_kind='photo' and prime_private.community_media_source_valid(r)
$$;
create function prime_private.community_media_derivative_record(submission_id uuid,source_object_id uuid,source_object_version text,derivative_path text,derivative_object_id uuid,derivative_object_version text,byte_sha256 text,measured_mime text,measured_size int,measured_width int,measured_height int) returns void
language plpgsql security definer set search_path='' as $$
declare r public.prime_community_media_submissions;
begin
 select * into r from public.prime_community_media_submissions where id=submission_id and status='preparing' for update;
 if not found or r.media_kind<>'photo' or not prime_private.community_active(r.owner) or not prime_private.community_media_source_valid(r)
 or r.source_object_id<>community_media_derivative_record.source_object_id or r.source_object_version<>community_media_derivative_record.source_object_version
 or derivative_path is distinct from r.id::text||'.jpg' or nullif(derivative_object_version,'') is null or not exists(
 select 1 from storage.objects o where o.bucket_id='prime-community-reviewed' and o.name=derivative_path and o.id=derivative_object_id
 and to_jsonb(o)->>'version'=derivative_object_version) then raise exception 'community_media_unavailable' using errcode='42501';end if;
 update public.prime_community_media_submissions set status='pending',
 derivative_path=community_media_derivative_record.derivative_path,derivative_object_id=community_media_derivative_record.derivative_object_id,
 derivative_object_version=community_media_derivative_record.derivative_object_version,byte_sha256=community_media_derivative_record.byte_sha256,
 measured_mime=community_media_derivative_record.measured_mime,measured_size=community_media_derivative_record.measured_size,
 measured_width=community_media_derivative_record.measured_width,measured_height=community_media_derivative_record.measured_height where id=r.id;
end;$$;
create function prime_private.community_media_access_record(submission_id uuid,reviewer uuid,byte_sha256 text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.prime_community_media_submissions r where id=submission_id and status='pending'
 and owner<>community_media_access_record.reviewer and r.byte_sha256=community_media_access_record.byte_sha256
 and prime_private.community_media_derivative_valid(r)) or not prime_private.video_reviewer_active(reviewer) then return;end if;
 insert into prime_private.community_media_access values(submission_id,reviewer,byte_sha256,now())
 on conflict on constraint community_media_access_pkey do update set accessed_at=now(),byte_sha256=excluded.byte_sha256;
end;$$;
create function prime_private.community_media_decide(submission_id uuid,approved boolean,reason text,privacy_confirmed boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare r public.prime_community_media_submissions;
begin
 if not prime_private.video_staff() or approved is null then raise exception 'social_access' using errcode='42501';end if;
 select * into r from public.prime_community_media_submissions where id=submission_id and status='pending' for update;
 if not found or r.owner=auth.uid() or not prime_private.community_active(r.owner)
 or not prime_private.community_visible(r.owner) or not prime_private.community_media_derivative_valid(r) then raise exception 'community_media_unavailable' using errcode='42501';end if;
 if approved and privacy_confirmed is not true then raise exception 'community_media_privacy_confirmation_required' using errcode='42501';end if;
 if approved and not exists(select 1 from prime_private.community_media_access a where a.submission_id=community_media_decide.submission_id and a.reviewer=auth.uid() and a.byte_sha256=r.byte_sha256 and a.accessed_at>now()-interval '1 hour') then raise exception 'community_media_not_viewed' using errcode='42501';end if;
 if reason is null or length(trim(reason)) not between 4 and 500 then raise exception 'community_invalid' using errcode='22023';end if;
 update public.prime_community_media_submissions set status=case when approved then 'approved' else 'rejected' end,reviewer=auth.uid(),decided_at=now(),decision_reason=trim(reason) where id=r.id;
end;$$;
create function prime_private.community_media_viewable(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select r.status='approved' and r.decided_at>now()-interval '14 days'
 and prime_private.community_active(auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and prime_private.community_active(r.owner) and prime_private.community_visible(r.owner)
 and prime_private.video_reviewer_active(r.reviewer) and prime_private.community_media_derivative_valid(r)
$$;
create function prime_private.community_media_feed() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=prime_private.community_require();
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'media_kind',r.media_kind,'day',r.decided_at::date,'mine',r.owner=me) order by r.decided_at::date desc,r.id)
 from(select * from public.prime_community_media_submissions r where prime_private.community_media_viewable(r) order by decided_at::date desc,id limit 40)r),'[]'::jsonb);
end;$$;
create function prime_private.community_media_playback_source(submission_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('path',r.derivative_path,'object_id',r.derivative_object_id,'object_version',r.derivative_object_version,
 'byte_sha256',r.byte_sha256,'mime',r.measured_mime,'size',r.measured_size,'width',r.measured_width,'height',r.measured_height)
 from public.prime_community_media_submissions r where r.id=submission_id and prime_private.community_media_derivative_valid(r)
 and (prime_private.community_media_viewable(r) or (r.status='pending' and r.owner<>auth.uid() and prime_private.video_staff() and prime_private.community_active(r.owner) and prime_private.community_visible(r.owner)))
$$;
create function prime_private.community_media_revoke(submission_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'social_access' using errcode='42501';end if;
 update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Publicação removida' where id=submission_id and owner=auth.uid() and status in ('preparing','pending','approved');
end;$$;
create function prime_private.community_media_report(submission_id uuid,reason text) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=prime_private.community_require(); r public.prime_community_media_submissions;
begin
 select * into r from public.prime_community_media_submissions where id=submission_id for update;
 if not found or r.owner=me or not prime_private.community_media_viewable(r) or reason is null or length(trim(reason)) not between 4 and 450 then raise exception 'community_media_unavailable' using errcode='42501';end if;
 insert into prime_private.community_media_reports values(r.id,me,trim(reason),now()) on conflict do nothing;
 update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Suspenso por denúncia' where id=r.id;
end;$$;
-- Keep source and derivative grants revoked after replacement, deletion or edit,
-- not just hidden until the user restores previous metadata.
create function prime_private.community_media_item_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status is distinct from new.status or old.caption is distinct from new.caption or old.layout is distinct from new.layout then
 update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Arquivo alterado ou removido' where item_id=old.id and status in ('preparing','pending','approved');
 end if;return new;
end;$$;
create trigger community_media_item_changed after update on public.prime_media_items for each row execute function prime_private.community_media_item_changed();
create function prime_private.community_media_object_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.bucket_id in ('prime-private-media','prime-community-reviewed') then
  if tg_op='DELETE' or to_jsonb(old)->>'version' is distinct from to_jsonb(new)->>'version' or old.name is distinct from new.name or old.bucket_id is distinct from new.bucket_id then
   update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Arquivo alterado ou removido' where (source_object_id=old.id or derivative_object_id=old.id) and status in ('preparing','pending','approved');
  end if;
 end if;return null;
end;$$;
create trigger community_media_object_changed after update or delete on storage.objects for each row execute function prime_private.community_media_object_changed();
create function prime_private.community_media_reviewer_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or (old.social_ok and not new.social_ok) or (old.moderator and not new.moderator) then
 update public.prime_community_media_submissions set status='revoked',decided_at=now(),decision_reason='Acesso de revisão removido' where reviewer=old.owner and status='approved';
 end if;return null;
end;$$;
create trigger community_media_reviewer_changed after update or delete on public.prime_rights for each row execute function prime_private.community_media_reviewer_changed();
create function prime_private.community_media_derivative_source(submission_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('path',o.name,'object_id',o.id,'object_version',to_jsonb(o)->>'version','mime',to_jsonb(o)->'metadata'->>'mimetype','size',(to_jsonb(o)->'metadata'->>'size')::bigint)
 from public.prime_community_media_submissions r join storage.objects o on o.bucket_id='prime-community-reviewed' and o.name=r.id::text||'.jpg'
 where r.id=submission_id and r.media_kind='photo' and r.status='preparing' and prime_private.community_media_source_valid(r)
 and nullif(to_jsonb(o)->>'version','') is not null
$$;
create function public.prime_community_media_derivative_source(submission_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_media_derivative_source($1)$$;
create function public.prime_community_media_request(asset_id uuid) returns uuid language sql security invoker set search_path='' as $$select prime_private.community_media_request($1)$$;
create function public.prime_community_media_source(submission_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_media_source($1)$$;
create function public.prime_community_media_derivative_record(submission_id uuid,source_object_id uuid,source_object_version text,derivative_path text,derivative_object_id uuid,derivative_object_version text,byte_sha256 text,measured_mime text,measured_size int,measured_width int,measured_height int) returns void language sql security invoker set search_path='' as $$select prime_private.community_media_derivative_record($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)$$;
create function public.prime_community_media_access_record(submission_id uuid,reviewer uuid,byte_sha256 text) returns void language sql security invoker set search_path='' as $$select prime_private.community_media_access_record($1,$2,$3)$$;
create function public.prime_community_media_decide(submission_id uuid,approved boolean,reason text,privacy_confirmed boolean default false) returns void language sql security invoker set search_path='' as $$select prime_private.community_media_decide($1,$2,$3,$4)$$;
create function public.prime_community_media_feed() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_media_feed()$$;
create function public.prime_community_media_playback_source(submission_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_media_playback_source($1)$$;
create function public.prime_community_media_revoke(submission_id uuid) returns void language sql security invoker set search_path='' as $$select prime_private.community_media_revoke($1)$$;
create function public.prime_community_media_report(submission_id uuid,reason text) returns void language sql security invoker set search_path='' as $$select prime_private.community_media_report($1,$2)$$;
-- Limit function ACL precisely; service only for preparation and review proof.
do $$declare f record;begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='prime_private' and p.proname like 'community_media_%') or (n.nspname='public' and p.proname like 'prime_community_media_%') loop
  execute format('revoke all on function %s from public,anon,authenticated',f.signature);
 end loop;
end;$$;
grant execute on function prime_private.community_media_request(uuid),prime_private.community_media_source(uuid),prime_private.community_media_decide(uuid,boolean,text,boolean),prime_private.community_media_feed(),prime_private.community_media_playback_source(uuid),prime_private.community_media_revoke(uuid),prime_private.community_media_report(uuid,text),public.prime_community_media_request(uuid),public.prime_community_media_source(uuid),public.prime_community_media_decide(uuid,boolean,text,boolean),public.prime_community_media_feed(),public.prime_community_media_playback_source(uuid),public.prime_community_media_revoke(uuid),public.prime_community_media_report(uuid,text) to authenticated;
grant execute on function prime_private.community_media_derivative_source(uuid),public.prime_community_media_derivative_source(uuid),prime_private.community_media_derivative_record(uuid,uuid,text,text,uuid,text,text,text,int,int,int),prime_private.community_media_access_record(uuid,uuid,text),public.prime_community_media_derivative_record(uuid,uuid,text,text,uuid,text,text,text,int,int,int),public.prime_community_media_access_record(uuid,uuid,text) to service_role;
commit;
