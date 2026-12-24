import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'

test('Diário: RLS separa A, B, C, bloqueio, expiração, cota e exclusão', async () => {
  const db = new PGlite()
  try {
    const q = async (sql) => (await db.query(sql)).rows
    const x = (sql) => db.exec(sql)
    const [a, b, c] = [1, 2, 3].map((n) => '10000000-1111-2222-3333-00000000000' + n)
    await x(`create role anon;create role service_role bypassrls;create role authenticated;
  create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default false,banned_until timestamptz,deleted_at timestamptz);
  create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('app.testid',true),'')::uuid$$;
  create function auth.jwt() returns jsonb stable language sql as $$select jsonb_build_object('is_anonymous',current_setting('app.anon',true))$$;
  grant usage on schema auth to authenticated;
  insert into auth.users(id) values ('${a}'),('${b}'),('${c}');
  create publication supabase_realtime;
  create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
  create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,created_at timestamptz default now());
  grant usage on schema storage to authenticated;alter table storage.objects enable row level security;
  grant select,insert,delete on storage.objects to authenticated;`)
    await x(await readFile('supabase/instalar.sql', 'utf8'))
    const user = (id) =>
      x(`reset role;set role authenticated;set app.testid='${id}';set app.anon='false';`)
    for (const [i, id] of [a, b, c].entries()) {
      await user(id)
      await q("insert into prime_profiles(handle,name) values('journal" + i + "','QA')")
    }
    const media = (kind = 'post', share = 'private', state = 'ready', time = 'now()', bytes = 10) =>
      q(
        "insert into prime_journal(id,owner,kind,audience,state,digest,created_at,bytes) values(gen_random_uuid(),'" +
          a +
          "','" +
          kind +
          "','" +
          share +
          "','" +
          state +
          "',repeat('0',64)," +
          time +
          ',' +
          bytes +
          ') returning id',
      )
    const count = async () => (await q('select id from prime_journal')).length
    await assert.rejects(media())
    await x('reset role')
    await media()
    await media('post', 'private', 'pending')
    await media('story', 'private', 'ready', "now()-interval '25 hours'")
    await assert.rejects(media('post', 'friends'))
    await user(a)
    assert.equal(await count(), 1)
    await assert.rejects(q('select digest from prime_journal'))
    await assert.rejects(q("update prime_journal set audience='friends'"))
    await assert.rejects(
      q("insert into storage.objects(bucket_id,name) values ('prime-journal','fake')"),
    )
    await user(b)
    assert.equal(await count(), 0)
    await x(
      "reset role; insert into prime_rights(owner,social_ok,moderator) values ('" +
        a +
        "',true,false),('" +
        b +
        "',true,true)",
    )
    await x(
      "insert into prime_links(sender,recipient,accepted) values ('" + a + "','" + b + "',true)",
    )
    await media('short', 'friends')
    await user(c)
    assert.equal(await count(), 0)
    await user(b)
    assert.equal(await count(), 1)
    await q("insert into prime_blocks(target) values('" + a + "')")
    assert.equal(await count(), 0)
    await user(a)
    assert.equal(await count(), 2)
    await x("set app.anon='true'")
    assert.equal(await count(), 0)
    await x('reset role;set role anon')
    await assert.rejects(count())
    await x('reset role')
    for (let i = 0; i < 2; i++) await media('post', 'private', 'ready', 'now()', 16777216)
    await assert.rejects(media('post', 'private', 'ready', 'now()', 16777216), /journal_limit/)
    await x("delete from prime_profiles where id='" + a + "'")
    assert.equal(await count(), 0)
    assert.equal((await q('select id from prime_journal_cleanup')).length, 6)
  } finally {
    await db.close()
  }
})
