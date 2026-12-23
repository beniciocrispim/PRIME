begin;
-- Decisions are restricted to the responsible moderator. Training stays available.
create function prime_private.moderate_social(ticket_id uuid, decision text, explanation text) returns void
language plpgsql security definer set search_path='' as $$
declare subject uuid;
begin
 if auth.uid() is null or not prime_private.staff() or coalesce(auth.jwt()->>'is_anonymous','false')='true' then
   raise exception 'unauthorized' using errcode='42501';
 end if;
 if explanation is null or length(trim(explanation)) not between 4 and 220 then raise exception 'invalid_reason'; end if;
 if decision='approve_adult' then
   select author into subject from public.prime_support
   where id=ticket_id and category='Privacidade' and answer is null and body='Solicito verificação de maioridade para acessar a comunidade.' for update;
   if subject is null or subject=auth.uid() then raise exception 'invalid_ticket'; end if;
   -- A moderator must have confirmed adulthood outside the application.
   insert into public.prime_rights(owner,social_ok) values(subject,true)
   on conflict(owner) do update set social_ok=true;
   update public.prime_support set answer='Acesso social aprovado após verificação. '||trim(explanation) where id=ticket_id;
 elsif decision='suspend' then
   select target into subject from public.prime_reports where id=ticket_id and resolution is null for update;
   if subject is null or subject=auth.uid() or exists(select from public.prime_rights where owner=subject and moderator) then raise exception 'invalid_ticket'; end if;
   insert into public.prime_rights(owner,social_ok) values(subject,false)
   on conflict(owner) do update set social_ok=false;
   update public.prime_reports set resolution=left('Acesso social suspenso. '||trim(explanation),220) where id=ticket_id;
 else raise exception 'invalid_decision';
 end if;
end;$$;
revoke all on function prime_private.moderate_social(uuid,text,text) from public,anon;
grant execute on function prime_private.moderate_social(uuid,text,text) to authenticated;
create function public.prime_moderate_social(ticket_id uuid, decision text, explanation text) returns void
language sql security invoker set search_path='' as $$select prime_private.moderate_social($1,$2,$3)$$;
revoke all on function public.prime_moderate_social(uuid,text,text) from public,anon;
grant execute on function public.prime_moderate_social(uuid,text,text) to authenticated;
commit;
