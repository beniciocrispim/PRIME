import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Postgres: RLS, autenticação, privacidade, amizades, mensagens, bloqueios e exclusão', async () => {
  const db = new PGlite()
  try {
    const q = async (sql) => (await db.query(sql)).rows
    const x = (sql) => db.exec(sql)
    const ids = [1, 2, 3].map((n) => '00000000-1111-2222-3333-00000000000' + n)
    const [a, b, c] = ids
    await x(`create role anon;create role service_role bypassrls; create role authenticated; create schema auth; create table auth.users(id uuid primary key,is_anonymous boolean default false,banned_until timestamptz,deleted_at timestamptz);
create function auth.uid() returns uuid stable language sql as $$select current_setting('app.testid',true)::uuid$$;
create function auth.jwt() returns jsonb stable language sql as $$select jsonb_build_object('is_anonymous',current_setting('app.anon',true))$$;
grant usage on schema auth to authenticated;
insert into auth.users(id) values ('${a}'),('${b}'),('${c}');create publication supabase_realtime;
create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,created_at timestamptz default now());
grant usage on schema storage to authenticated;
alter table storage.objects enable row level security;
grant select,insert,delete on storage.objects to authenticated;`)
    await x(await readFile('supabase/instalar.sql', 'utf8'))
    await x('insert into prime_rights(owner,social_ok) select id,true from auth.users')
    const user = (id) => x(`reset role; set role authenticated; set app.testid='${id}';`)
    await x('set role anon')
    await assert.rejects(q('select * from prime_profiles'))
    for (let i = 0; i < 3; i++) {
      await user(ids[i])
      await q(
        `insert into prime_profiles(handle,name,listed) values ('user${i}','Teste',${i !== 2}) returning id`,
      )
    }
    await user(a)
    await q(`insert into prime_vault(payload) values ('{"a":1}') returning rev`)
    assert.equal(
      (await q("update prime_vault set payload='{}' where rev=1 returning rev"))[0].rev,
      2,
    )
    assert.equal(
      (await q("update prime_vault set payload='{}' where rev=1 returning rev")).length,
      0,
    )
    assert.equal((await q('select * from prime_profiles')).length, 2)
    await assert.rejects(q(`insert into prime_messages(recipient,body) values ('${b}','ola')`))
    await assert.rejects(q(`insert into prime_links(recipient,accepted) values ('${b}',true)`))
    await q(`insert into prime_links(recipient) values ('${b}')`)
    assert.equal((await q('update prime_links set accepted=true returning id')).length, 0)
    await assert.rejects(q("insert into prime_posts(body,soundtrack) values ('inválido','https://example.invalid/audio.mp3')"))
    const post = (await q("insert into prime_posts(body,soundtrack) values ('privado','pulso') returning id,soundtrack"))[0].id
    assert.equal((await q("select soundtrack from prime_posts where id='"+post+"'"))[0].soundtrack,'pulso')
    await user(b)
    assert.equal((await q('select * from prime_vault')).length, 0)
    assert.equal((await q('select * from prime_posts')).length, 0)
    assert.equal((await q('update prime_links set accepted=true returning id')).length, 1)
    await q(`insert into prime_messages(recipient,body) values ('${a}','ola') returning id`)
    await q(`insert into prime_likes(post_id) values ('${post}')`)
    await q(`insert into prime_comments(body,post_id) values ('curti','${post}')`)
    const story = (await q("insert into prime_stories(body,soundtrack) values('Treino','foco') returning id"))[0].id
    const event = (
      await q(
        `insert into prime_events(guest,title,starts_at) values ('${a}','Dupla',now()+interval '1 day') returning *`,
      )
    )[0]
    assert.equal(event.status, 'pending')
    await assert.rejects(q(`update prime_events set status='accepted' where id='${event.id}'`))
    const solo = (
      await q(
        "insert into prime_events(title,starts_at) values('Eu',now()+interval '2 hours') returning *",
      )
    )[0]
    assert.equal(solo.status, 'solo')
    await assert.rejects(
      q("insert into prime_events(title,starts_at) values('Passado',now()-interval '1 hour')"),
    )
    await assert.rejects(q('select * from prime_devices'))
    await assert.rejects(
      q(
        `insert into prime_alerts(actor,recipient,subject,kind) values ('${a}','${b}','${a}','invite')`,
      ),
    )
    await user(c)
    await assert.rejects(
      q(
        `insert into prime_events(guest,title,starts_at) values ('${a}','Dupla',now()+interval '1 day')`,
      ),
    )
    for (const k of ['events', 'stories', 'alerts'])
      assert.equal((await q('select * from prime_' + k)).length, 0)
    await user(a)
    assert.equal((await q('select * from prime_stories')).length, 1)
    assert.equal((await q('select * from prime_events')).length, 1)
    assert.equal((await q(`delete from prime_stories where id='${story}' returning id`)).length, 0)
    assert.equal(
      (await q(`select * from prime_alerts where kind='message' and seen=false`)).length,
      1,
    )
    assert.equal(
      (await q(`update prime_alerts set seen=true where kind='message' returning id`)).length,
      1,
    )
    await assert.rejects(q(`update prime_alerts set dispatched=true`))
    await assert.rejects(
      q(`update prime_events set place='X',status='accepted' where id='${event.id}'`),
    )
    assert.equal(
      (
        await q(`update prime_events set status='accepted' where id='${event.id}' returning status`)
      )[0].status,
      'accepted',
    )
    await user(b)
    assert.equal((await q("select * from prime_alerts where kind='accepted'")).length, 1)
    await assert.rejects(q("insert into prime_finish(event) values('" + event.id + "')"))
    await q(
      "insert into prime_vault(payload) values('" +
        JSON.stringify({
          history: [
            { id: 'concluido', name: 'Dupla', eventId: event.id, end: Date.now(), items: [] },
          ],
        }) +
        "')",
    )
    await q("insert into prime_finish(event) values('" + event.id + "')")
    await user(a)
    assert.equal((await q('select * from prime_finish')).length, 1)
    await user(c)
    assert.equal((await q('select * from prime_finish')).length, 0)
    await user(b)
    assert.equal(
      (
        await q(
          `update prime_events set starts_at=now()+interval '2 days' where id='${event.id}' returning status`,
        )
      )[0].status,
      'pending',
    )
    await user(a)
    await q(`update prime_events set status='declined' where id='${event.id}'`)
    await user(b)
    await q(`update prime_events set status='cancelled' where id='${event.id}'`)
    await user(a)
    await assert.rejects(q(`update prime_events set status='accepted' where id='${event.id}'`))
    await x('reset role')
    await q(`update prime_stories set created_at=now()-interval '25 hours' where id='${story}'`)
    await user(a)
    assert.equal((await q('select * from prime_stories')).length, 0)
    await user(b)
    await q("insert into prime_stories(body) values('Outro')")
    await user(c)
    for (const table of ['messages', 'posts', 'links', 'likes', 'comments'])
      assert.equal((await q('select * from prime_' + table)).length, 0)
    await assert.rejects(q(`insert into prime_comments(body,post_id) values ('teste','${post}')`))
    await user(a)
    assert.equal((await q('select * from prime_messages')).length, 1)
    assert.equal((await q('delete from prime_messages returning id')).length, 0)
    await q(`insert into prime_reports(target,reason) values ('${b}','teste')`)
    assert.equal((await q('select * from prime_reports')).length, 0)
    await assert.rejects(q("select prime_moderate_social(gen_random_uuid(),'approve_adult','verificado')"))
    await x('reset role')
    await x(`update prime_rights set moderator=true where owner='${c}'; update prime_rights set social_ok=false where owner='${a}'`)
    await user(a)
    await q("insert into prime_support(category,body) values ('Privacidade','Solicito verificação de maioridade para acessar a comunidade.')")
    assert.equal((await q('select social_ok from prime_rights'))[0].social_ok,false)
    await user(c)
    const accessTicket=(await q("select id from prime_support where category='Privacidade'"))[0].id
    await q(`select prime_moderate_social('${accessTicket}','approve_adult','verificação fictícia do teste')`)
    await user(a)
    assert.equal((await q('select social_ok from prime_rights'))[0].social_ok,true)
    await user(c)
    const reportID=(await q('select id from prime_reports where resolution is null'))[0].id
    await q(`select prime_moderate_social('${reportID}','suspend','violação fictícia do teste')`)
    await user(b)
    assert.equal((await q('select social_ok from prime_rights'))[0].social_ok,false)
    assert.equal((await q('select * from prime_messages')).length,0)
    await q("update prime_vault set payload='{}'")
    assert.equal((await q('select * from prime_vault')).length,1)
    await x('reset role')
    await x(`update prime_rights set social_ok=true where owner='${b}'`)
    await user(a)
    await q(`insert into prime_blocks(target) values ('${b}')`)
    await user(b)
    assert.equal((await q('select * from prime_messages')).length, 0)
    assert.equal((await q('select * from prime_links')).length, 0)
    await assert.rejects(q(`insert into prime_links(recipient) values ('${a}')`))
    assert.equal((await q('select * from prime_profiles')).length, 1)
    await x("set app.anon='true'")
    assert.equal((await q('select * from prime_profiles')).length, 0)
    await x("set app.anon='false'")
    await q('select prime_remove_account()')
    await x('reset role')
    assert.equal((await q('select * from auth.users')).length, 2)
  } finally {
    await db.close()
  }
})
