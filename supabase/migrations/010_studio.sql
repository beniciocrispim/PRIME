begin;
-- Nullable for compatibility with every existing publication and older clients.
-- Track IDs refer only to original, bundled PRIME audio. No external URL or upload.
alter table public.prime_posts add column soundtrack text
  check (soundtrack is null or soundtrack in ('pulso','foco','impulso','ritmo','respiro'));
alter table public.prime_stories add column soundtrack text
  check (soundtrack is null or soundtrack in ('pulso','foco','impulso','ritmo','respiro'));
grant insert(soundtrack) on public.prime_posts to authenticated;
grant insert(soundtrack) on public.prime_stories to authenticated;
-- SELECT and DELETE remain governed by existing audience, adult and block policies.
commit;
