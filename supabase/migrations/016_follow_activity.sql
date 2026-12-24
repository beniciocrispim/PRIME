begin;
-- Directional activity is tied to the current visible follow relation, never to
-- a viewer-supplied profile or unverified age/visibility assertion.
alter table public.prime_alerts drop constraint prime_alerts_kind_check;
alter table public.prime_alerts add constraint prime_alerts_kind_check
 check(kind in ('message','invite','friend','like','comment','meeting','accepted','declined','cancelled','follow','follow_request','follow_accepted'));

drop policy alerts_read on public.prime_alerts;
create policy alerts_read on public.prime_alerts for select to authenticated using(
 recipient=(select auth.uid()) and prime_private.allowed(actor) and (
   kind in ('invite','like','comment')
   or (kind in ('message','friend','meeting','accepted','declined','cancelled') and prime_private.friend(actor))
   or (kind in ('follow','follow_request','follow_accepted') and prime_private.social_eligible(actor)
       and exists(select 1 from public.prime_follows f where
         (kind='follow_accepted' and f.follower=recipient and f.followed=actor and f.accepted)
         or (kind='follow' and f.follower=actor and f.followed=recipient and f.accepted)
         or (kind='follow_request' and f.follower=actor and f.followed=recipient and not f.accepted)))
 ));

create function prime_private.follow_activity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
   delete from public.prime_alerts a where
    (a.actor=old.follower and a.recipient=old.followed and a.kind in ('follow','follow_request')) or
    (a.actor=old.followed and a.recipient=old.follower and a.kind='follow_accepted');
   return old;
 end if;
 if tg_op='INSERT' then
   insert into public.prime_alerts(actor,recipient,kind,subject)
   values(new.follower,new.followed,case when new.accepted then 'follow' else 'follow_request' end,new.followed);
 elsif new.accepted and not old.accepted then
   delete from public.prime_alerts a where a.actor=new.follower and a.recipient=new.followed and a.kind='follow_request';
   insert into public.prime_alerts(actor,recipient,kind,subject)
   values(new.followed,new.follower,'follow_accepted',new.follower);
 end if;
 return new;
end;$$;
create trigger prime_follow_activity after insert or update or delete on public.prime_follows for each row execute function prime_private.follow_activity();
revoke all on function prime_private.follow_activity() from public,anon,authenticated;
commit;
