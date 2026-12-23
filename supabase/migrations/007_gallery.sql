begin;
-- Objetos de progresso só podem ser lidos pelo próprio titular.
-- A restrição de caminho em posts e stories impede anexar uma foto privada.
create policy prime_progress_upload on storage.objects for insert to authenticated with check(
 bucket_id='prime-media' and split_part(name,'/',1)=auth.uid()::text and name ~ '^[a-f0-9-]+/progress-[a-f0-9-]+\.jpg$'
 and coalesce(auth.jwt()->>'is_anonymous','false')='false');
create or replace function prime_private.orphans() returns table(path text) language sql stable security definer set search_path='' as $$
 select o.name from storage.objects o where o.bucket_id='prime-media' and o.created_at<now()-interval '1 hour'
 and o.name ~ '^[a-f0-9-]+/(story|post)-[a-f0-9-]+\.jpg$'
 and not exists(select from public.prime_posts p where p.media=o.name)
 and not exists(select from public.prime_stories s where s.media=o.name and s.created_at>now()-interval '24 hours')
 order by o.created_at limit 200
$$;
-- Um convite de grupo não pode revelar uma relação entre terceiros.
create policy only_active_members on public.prime_members as restrictive for select to authenticated using(owner=auth.uid() or (prime_private.allowed(owner) and prime_private.in_room(room,true)));
create index prime_room_author on public.prime_rooms(author,created_at);
create index prime_story_viewer on public.prime_stories(viewer);
create index prime_mute_target on public.prime_mutes(target);
create index prime_event_unit on public.prime_events(gym_id);
create index prime_program_owner on public.prime_programs(owner);
create index prime_finish_owner on public.prime_finish(owner);
commit;
