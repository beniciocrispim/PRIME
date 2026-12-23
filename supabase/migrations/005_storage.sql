-- Requer Storage do Supabase.
begin;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('prime-media','prime-media',false,196608,array['image/jpeg']);
alter table public.prime_posts add constraint prime_media_post check(media is null or (split_part(media,'/',1)=author::text and media ~ '^[a-f0-9-]+/post-[a-f0-9-]+\.jpg$'));
alter table public.prime_stories add constraint prime_media_story check(media is null or (split_part(media,'/',1)=author::text and media ~ '^[a-f0-9-]+/story-[a-f0-9-]+\.jpg$'));
create unique index prime_post_file on public.prime_posts(media);
create unique index prime_story_file on public.prime_stories(media);
create policy prime_files_add on storage.objects for insert to authenticated with check(
 bucket_id='prime-media' and split_part(name,'/',1)=(select auth.uid())::text and name ~ '^[a-f0-9-]+/(post|story)-[a-f0-9-]+\.jpg$' and prime_private.adult() and coalesce(auth.jwt()->>'is_anonymous','false')='false');
create policy prime_files_read on storage.objects for select to authenticated using(
 bucket_id='prime-media' and coalesce(auth.jwt()->>'is_anonymous','false')='false' and
 (split_part(name,'/',1)=(select auth.uid())::text or exists(select from public.prime_posts p where p.media=storage.objects.name) or exists(select from public.prime_stories s where s.media=storage.objects.name)));
create policy prime_files_delete on storage.objects for delete to authenticated using(bucket_id='prime-media' and split_part(name,'/',1)=(select auth.uid())::text and coalesce(auth.jwt()->>'is_anonymous','false')='false');
commit;
