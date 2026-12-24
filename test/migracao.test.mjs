import { presets, cleanPlan } from '../src/core.js'
import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
test('v1 para v2 com dados, treino ativo, RLS e exclusão isolada', async () => {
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
    const user = (id) => x(`reset role; set role authenticated; set app.testid='${id}';`)
    await x(await readFile('supabase/migrations/001_base.sql', 'utf8'))
    const oldUser = (i) => ({
      history: [
        {
          id: 'old' + i,
          start: 20,
          end: 80,
          name: 'Minha ficha',
          items: [{ name: 'Elevação lateral', sets: [{ done: true, weight: 10 + i, reps: 8 }] }],
        },
      ],
      goal: 4,
      active: {
        id: 'ongoing' + i,
        start: 12345,
        items: [
          {
            name: 'Supino reto',
            sets: [
              { done: true, weight: 22 + i, reps: 12 },
              { done: false, min: 6, reps: 6 },
            ],
          },
        ],
        i: 0,
        j: 1,
      },
    })
    for (const [i, u] of ids.entries()) {
      await user(u)
      await q(
        "insert into prime_profiles(handle,name,photo,listed) values('teste" +
          i +
          "','Pessoa','data:image/jpeg;base64,AA==',true)",
      )
      await q("insert into prime_vault(payload) values('" + JSON.stringify(oldUser(i)) + "')")
    }
    await user(a)
    await q("insert into prime_links(recipient) values('" + b + "')")
    await user(b)
    await q('update prime_links set accepted=true')
    await q("insert into prime_messages(recipient,body) values('" + a + "','Treinar?')")
    await x('reset role')
    await x(await readFile('supabase/atualizar-v1.sql', 'utf8'))
    assert.equal(
      (
        await q(
          "select count(*)::int n from pg_class where relname like 'prime_%' and relkind='r' and not relrowsecurity",
        )
      )[0].n,
      0,
    )
    await user(c)
    assert.equal((await q('select * from prime_profiles')).length, 1)
    await assert.rejects(q("update prime_profiles set gym='Teste'"))
    await assert.rejects(q("insert into prime_rights(owner,social_ok) values('" + c + "',true)"))
    await assert.rejects(q("insert into prime_links(recipient) values('" + a + "')"))
    await x('reset role;insert into prime_rights(owner,social_ok) select id,true from auth.users')
    for (const [i, u] of ids.entries()) {
      await user(u)
      const [v] = await q('select payload,rev from prime_vault')
      assert.deepEqual(v.payload, oldUser(i))
      assert.equal(v.rev, 1)
      assert.equal((await q('select * from prime_sessions')).length, 2)
      assert.equal((await q('select * from prime_sets')).length, 3)
      assert.equal((await q('select * from prime_sets where not done'))[0].quantity, null)
      assert.equal((await q('select * from prime_messages')).length, i === 2 ? 0 : 1)
      assert.equal(
        (await q('select photo from prime_profiles where id=auth.uid()'))[0].photo,
        'data:image/jpeg;base64,AA==',
      )
    }
    await user(a)
    await q('update prime_messages set read_at=now()')
    for (const p of presets) {
      const valid = await db.query('select prime_private.check_plan($1::jsonb) as ok', [
        JSON.stringify(cleanPlan(p)),
      ])
      assert.equal(valid.rows[0].ok, true)
    }
    await db.query('insert into prime_messages(recipient,body,shared) values($1,$2,$3::jsonb)', [
      b,
      'Ficha',
      JSON.stringify(cleanPlan(presets[0])),
    ])
    assert.equal((await q('select count(*)::int n from prime_messages'))[0].n, 2)
    await assert.rejects(q('select * from prime_orphans()'))
    await assert.rejects(q("insert into prime_programs(draft) values('{}')"))
    assert.equal((await q('select * from prime_plus_report()')).length, 0)
    await assert.rejects(q('insert into prime_managers(owner,gym) values(auth.uid(),auth.uid())'))
    await assert.rejects(q("insert into prime_content(slug,kind,body) values('x','tip','{}')"))
    await assert.rejects(
      q("insert into prime_gyms(brand,unit,verified) values('Teste','Unidade',true)"),
    )
    await assert.rejects(q("insert into prime_cities(city,uf) values('Teste','SP')"))
    const privateKey = a + '/progress-aa12.jpg'
    await q(
      "insert into storage.objects(bucket_id,name) values('prime-media','" + privateKey + "')",
    )
    await assert.rejects(
      q("insert into prime_posts(body,media) values('Foto','" + privateKey + "')"),
    )
    await assert.rejects(
      q(
        "insert into prime_messages(recipient,body,shared) values('" +
          b +
          "','Inválido','{\"items\":[],\"history\":[]}')",
      ),
    )
    const media = a + '/post-abcd.jpg'
    await q("insert into storage.objects(bucket_id,name) values('prime-media','" + media + "')")
    await q("insert into prime_posts(body,media) values('Foto','" + media + "')")
    const room = (await q("insert into prime_rooms(title) values('Grupo') returning id"))[0].id
    await q("insert into prime_members(room,owner) values('" + room + "','" + b + "')")
    await q("insert into prime_board(room,body) values('" + room + "','Teste')")
    await q("insert into prime_stories(viewer,body) values('" + b + "','Só para B')")
    await user(c)
    for (const t of [
      'prime_rooms',
      'prime_members',
      'prime_board',
      'prime_stories',
      'storage.objects',
    ])
      assert.equal((await q('select * from ' + t)).length, 0)
    await assert.rejects(
      q("insert into storage.objects(bucket_id,name) values('prime-media','" + media + "')"),
    )
    await assert.rejects(q("insert into prime_members(room,accepted) values('" + room + "',true)"))
    await assert.rejects(q('select prime_metrics()'))
    await assert.rejects(q("insert into prime_planning(week,plan) values(current_date,'{}')"))
    await user(b)
    assert.ok(
      (await q('select read_at,delivered_at from prime_messages where read_at is not null'))[0]
        .read_at,
    )
    await assert.rejects(
      q('update prime_messages set read_at=now() where sender=auth.uid() returning body').then(
        (r) => {
          if (!r.length) throw new Error('denied')
        },
      ),
    )
    assert.equal((await q('select * from storage.objects')).length, 1)
    assert.equal((await q('delete from storage.objects returning id')).length, 0)
    assert.equal((await q('select * from prime_board')).length, 0)
    await q('update prime_members set accepted=true')
    assert.equal((await q('select * from prime_board')).length, 1)
    await q("insert into prime_mutes(target)values('" + a + "')")
    assert.equal((await q('select * from storage.objects')).length, 0)
    assert.equal((await q('select * from prime_stories')).length, 0)
    const ticket = (
      await q("insert into prime_support(category,body) values('Academia','Exemplo') returning id")
    )[0].id
    await x("reset role;update prime_rights set moderator=true where owner='" + c + "'")
    await user(c)
    await q(
      "select prime_review_gym('" +
        ticket +
        "','Aprovada','Academia','Centro','São Paulo','sp',null,array['Leg press'])",
    )
    assert.equal((await q('select * from prime_gyms')).length, 1)
    assert.equal((await q('select prime_metrics() as stats'))[0].stats.Perfis, 3)
    assert.equal((await q('select distinct owner from prime_sets'))[0].owner, c)
    await user(b)
    await q('select prime_remove_account()')
    await user(a)
    assert.deepEqual((await q('select payload from prime_vault'))[0].payload, oldUser(0))
    assert.equal((await q('select * from prime_links')).length, 0)
    assert.equal((await q('select * from prime_profiles where id=auth.uid()')).length, 1)
    assert.equal((await q('select * from prime_sets')).length, 3)
  } finally {
    await db.close()
  }
})
