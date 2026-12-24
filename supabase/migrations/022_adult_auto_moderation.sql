begin;
-- Trusted server receipts for optional verified-adult photo moderation.
-- General content-safety alone is not a privacy/identity clearance.
create table prime_private.community_media_auto_receipts(
 submission_id uuid primary key references public.prime_community_media_submissions on delete cascade,
 owner uuid not null references public.prime_profiles on delete cascade,
 byte_sha256 text not null check(byte_sha256 ~ '^[0-9a-f]{64}$'),
 provider text not null check(provider='openai'),
 model text not null check(model='omni-moderation-latest'),
 policy_version text not null check(policy_version='prime-jpeg-safety-v1'),
 safety_clear boolean not null,
 privacy_provider text check(privacy_provider='prime-privacy-vision-v1'),
 privacy_confirmed boolean not null default false,
 approved boolean not null default false,
 reason text not null check(length(reason) between 4 and 500),
 checked_at timestamptz not null default now(),
 check(not approved or (safety_clear and privacy_confirmed and privacy_provider is not null))
);
alter table prime_private.community_media_auto_receipts enable row level security;
revoke all on prime_private.community_media_auto_receipts from public,anon,authenticated;
create table prime_private.community_media_auto_consent(
 submission_id uuid primary key references public.prime_community_media_submissions on delete cascade,
 owner uuid not null references public.prime_profiles on delete cascade,
 byte_sha256 text not null,
 consented_at timestamptz not null default now()
);
alter table prime_private.community_media_auto_consent enable row level security;
revoke all on prime_private.community_media_auto_consent from public,anon,authenticated;

-- The owner must be a currently verified adult and affirmatively opt in to the
-- server/provider analysis; consent binds the exact sanitized derivative hash.
create function prime_private.community_media_auto_source(submission_id uuid,consent boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.prime_community_media_submissions;
begin
 if consent is not true or not coalesce(prime_private.social_eligible(auth.uid()),false) then raise exception 'social_access' using errcode='42501';end if;
 select * into r from public.prime_community_media_submissions where id=submission_id and owner=auth.uid() and status='pending' for update;
 if not found or not prime_private.community_media_derivative_valid(r) then return null;end if;
 insert into prime_private.community_media_auto_consent values(r.id,r.owner,r.byte_sha256,now())
 on conflict on constraint community_media_auto_consent_pkey do update set byte_sha256=excluded.byte_sha256,consented_at=now();
 return jsonb_build_object('path',r.derivative_path,'object_id',r.derivative_object_id,'object_version',r.derivative_object_version,
 'byte_sha256',r.byte_sha256,'mime',r.measured_mime,'size',r.measured_size,'width',r.measured_width,'height',r.measured_height);
end;$$;
create function prime_private.community_media_auto_decide(submission_id uuid,byte_sha256 text,provider text,model text,policy_version text,approved boolean,reason text,privacy_provider text default null,privacy_confirmed boolean default false) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.prime_community_media_submissions; clear boolean;
begin
 if provider is distinct from 'openai' or model is distinct from 'omni-moderation-latest' or policy_version is distinct from 'prime-jpeg-safety-v1'
 or approved is null or reason is null or length(trim(reason)) not between 4 and 500 then raise exception 'community_invalid' using errcode='22023';end if;
 select * into r from public.prime_community_media_submissions where id=submission_id and status='pending' for update;
 if not found or r.byte_sha256 is distinct from community_media_auto_decide.byte_sha256 or not prime_private.community_media_derivative_valid(r)
 or not prime_private.community_active(r.owner) or not exists(select 1 from public.prime_rights where owner=r.owner and social_ok)
 or not exists(select 1 from prime_private.community_media_auto_consent c where c.submission_id=r.id and c.owner=r.owner and c.byte_sha256=r.byte_sha256 and c.consented_at>now()-interval '30 minutes') then return false;end if;
 clear:=approved and privacy_confirmed is true and privacy_provider is not distinct from 'prime-privacy-vision-v1';
 insert into prime_private.community_media_auto_receipts values(r.id,r.owner,r.byte_sha256,provider,model,policy_version,approved,
 case when privacy_provider='prime-privacy-vision-v1' then privacy_provider else null end,coalesce(privacy_confirmed,false),clear,trim(reason),now())
 on conflict on constraint community_media_auto_receipts_pkey do update set safety_clear=excluded.safety_clear,privacy_provider=excluded.privacy_provider,
 privacy_confirmed=excluded.privacy_confirmed,approved=excluded.approved,reason=excluded.reason,checked_at=now();
 if clear then
  update public.prime_community_media_submissions set status='approved',reviewer=null,decided_at=now(),decision_reason='Verificação automática de conteúdo e privacidade' where id=r.id;
 end if;
 return clear;
end;$$;
-- Keep independent human approval behavior and story TTL unchanged; only permit
-- automated grants backed by both receipts and a currently verified adult owner.
create or replace function prime_private.community_media_viewable(r public.prime_community_media_submissions) returns boolean
language sql stable security definer set search_path='' as $$
 select r.status='approved'
 and r.decided_at>now()-case when exists(select 1 from public.prime_media_items i where i.id=r.item_id and i.kind='story') then interval '24 hours' else interval '14 days' end
 and prime_private.community_active(auth.uid()) and coalesce(auth.jwt()->>'is_anonymous','false')='false'
 and prime_private.community_active(r.owner) and prime_private.community_visible(r.owner)
 and (prime_private.video_reviewer_active(r.reviewer) or (r.reviewer is null
 and coalesce(prime_private.social_eligible(r.owner),false)
 and exists(select 1 from public.prime_rights where owner=r.owner and social_ok)
 and exists(select 1 from prime_private.community_media_auto_receipts a where a.submission_id=r.id and a.owner=r.owner and a.byte_sha256=r.byte_sha256 and a.approved)))
 and prime_private.community_media_derivative_valid(r)
$$;
create function prime_private.community_media_auto_rights_changed() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' or (old.social_ok and not new.social_ok) then
 update public.prime_community_media_submissions r set status='revoked',decided_at=now(),decision_reason='Acesso social de publicação automática removido'
 where r.owner=old.owner and r.status='approved' and exists(select 1 from prime_private.community_media_auto_receipts a where a.submission_id=r.id and a.approved);
 end if;return null;
end;$$;
create trigger community_media_auto_rights_changed after update or delete on public.prime_rights for each row execute function prime_private.community_media_auto_rights_changed();
create function public.prime_community_media_auto_source(submission_id uuid,consent boolean) returns jsonb language sql security invoker set search_path='' as $$select prime_private.community_media_auto_source($1,$2)$$;
create function public.prime_community_media_auto_decide(submission_id uuid,byte_sha256 text,provider text,model text,policy_version text,approved boolean,reason text,privacy_provider text default null,privacy_confirmed boolean default false) returns boolean language sql security invoker set search_path='' as $$select prime_private.community_media_auto_decide($1,$2,$3,$4,$5,$6,$7,$8,$9)$$;
revoke all on function prime_private.community_media_auto_source(uuid,boolean),public.prime_community_media_auto_source(uuid,boolean),prime_private.community_media_auto_decide(uuid,text,text,text,text,boolean,text,text,boolean),public.prime_community_media_auto_decide(uuid,text,text,text,text,boolean,text,text,boolean),prime_private.community_media_auto_rights_changed() from public,anon,authenticated;
grant execute on function prime_private.community_media_auto_source(uuid,boolean),public.prime_community_media_auto_source(uuid,boolean) to authenticated;
grant execute on function prime_private.community_media_auto_decide(uuid,text,text,text,text,boolean,text,text,boolean),public.prime_community_media_auto_decide(uuid,text,text,text,text,boolean,text,text,boolean) to service_role;
-- Service-only orphan cleanup plan (no deletion performed here). Derivative
-- keys are unavailable through public APIs, and valid approved/pending files
-- are excluded. The cleanup worker must recheck before removal.
create function prime_private.community_media_cleanup_candidates() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('path',q.name,'object_id',q.id,'object_version',q.version)),'[]'::jsonb)
 from(select o.name,o.id,to_jsonb(o)->>'version' as version from storage.objects o
 where o.bucket_id='prime-community-reviewed' and o.name~'^[0-9a-f-]{36}\.jpg$' and o.created_at<now()-interval '1 hour'
 and not exists(select 1 from public.prime_community_media_submissions r where r.id::text||'.jpg'=o.name
 and (r.status in ('preparing','pending','approved') or r.decided_at>now()-interval '1 hour'))
 order by o.created_at,o.id limit 100)q
$$;
create function public.prime_community_media_cleanup_candidates() returns jsonb language sql stable security invoker set search_path='' as $$select prime_private.community_media_cleanup_candidates()$$;
revoke all on function prime_private.community_media_cleanup_candidates(),public.prime_community_media_cleanup_candidates() from public,anon,authenticated;
grant execute on function prime_private.community_media_cleanup_candidates(),public.prime_community_media_cleanup_candidates() to service_role;
commit;
