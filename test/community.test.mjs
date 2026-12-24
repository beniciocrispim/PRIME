import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'

test('Comunidade protegida: duas contas sem social_ok compartilham conquistas sem revelar identidades', async()=>{
 const db=new PGlite()
 try{
  const q=async sql=>(await db.query(sql)).rows
  const x=sql=>db.exec(sql)
  const [a,b,c]=[1,2,3].map(n=>'10000000-1111-2222-3333-00000000000'+n)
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
  await x(await readFile('supabase/instalar.sql','utf8'))
  const user=id=>x(`reset role;set role authenticated;set app.testid='${id}';set app.anon='false';`)
  const list=async()=>(await q('select prime_community_feed() as feed'))[0].feed
  await x('set role anon')
  await assert.rejects(q('select prime_community_feed()'))
  for(const [i,id] of [a,b,c].entries()){
   await user(id)
   await q(`insert into prime_profiles(handle,name) values('private${i}','Nome privado ${i}')`)
  }
  await user(a)
  assert.deepEqual((await list()).posts,[])
  await assert.rejects(q("select prime_community_publish('telefone 123456')"))
  await assert.rejects(q("select prime_community_publish(null)"))
  await q("select prime_community_publish('workout')")
  await assert.rejects(q("select prime_community_publish('first')"))
  let mine=await list()
  assert.equal(mine.published,true)
  const post=mine.posts[0].id
  assert.equal(mine.posts[0].mine,true)
  assert.deepEqual(Object.keys(mine.posts[0]).sort(),['day','id','kind','mine','supported','supports'])
  assert.ok(!JSON.stringify(mine).includes(a))
  assert.ok(!JSON.stringify(mine).includes('Nome privado'))
  await assert.rejects(q('select * from prime_private.community_posts'))
  await assert.rejects(q('select * from prime_private.community_support'))
  await assert.rejects(q(`select prime_private.community_active('${b}')`))
  await assert.rejects(q(`select prime_community_react('${post}',true)`))
  const cards=async(kind,room)=>(await q(`select prime_community_cards('${kind}','${room}') as data`))[0].data
  const activity=async()=>(await q('select prime_community_activity() as data'))[0].data
  await q("select prime_community_card_publish('story','','first','violet','star')")
  await assert.rejects(q("select prime_community_card_publish('story','','workout','lime','bolt')"))
  await assert.rejects(q("select prime_community_card_publish('story','','meu telefone','lime','bolt')"))
  const story=(await cards('story','')).cards[0]
  assert.equal(story.mine,true)
  assert.deepEqual(Object.keys(story).sort(),['day','id','mine','phrase','sticker','theme'])
  await q("select prime_community_card_publish('room','training','trained','','')")
  await assert.rejects(q("select prime_community_card_publish('room','training','trained','','')"))
  await assert.rejects(q("select prime_community_card_publish('room','training','mensagem privada','','')"))
  const message=(await cards('room','training')).cards[0]
  await assert.rejects(q('select * from prime_private.community_cards'))
  await user(b)
  assert.equal((await cards('story','')).cards[0].mine,false)
  assert.equal((await cards('room','training')).cards[0].phrase,'trained')
  assert.ok(!JSON.stringify(await cards('room','training')).includes(a))
  await q("select prime_community_card_publish('room','training','encourage','','')")
  assert.equal((await cards('room','training')).cards.length,2)
  await q(`select prime_community_card_dismiss('${story.id}')`)
  assert.equal((await cards('story','')).cards.length,0)
  await user(c)
  assert.equal((await cards('story','')).cards.length,1)
  await x("set app.anon='true'")
  await assert.rejects(cards('story',''))
  await user(a)
  await q(`select prime_community_card_dismiss('${message.id}')`)
  assert.equal((await cards('room','training')).cards.length,1)
  await x("reset role;update prime_private.community_cards set created_at=now()-interval '25 hours' where kind='story'")
  await user(c)
  assert.equal((await cards('story','')).cards.length,0)
  await user(b)
  let others=await list()
  assert.equal(others.posts[0].id,post)
  assert.equal(others.posts[0].mine,false)
  assert.equal(others.published,false)
  assert.equal((await q('select * from prime_profiles')).length,1)
  await assert.rejects(q(`insert into prime_messages(recipient,body) values('${a}','oi')`))
  await assert.rejects(q("insert into prime_posts(body) values('texto livre')"))
  await q(`select prime_community_react('${post}',true)`)
  await q(`select prime_community_react('${post}',true)`)
  assert.equal((await list()).posts[0].supports,1)
  await q(`select prime_community_remove('${post}')`)
  assert.equal((await list()).posts.length,1)
  await user(a)
  assert.equal((await list()).posts[0].supports,1)
  const notices=await activity();assert.equal(notices[0].unread,true);assert.ok(!JSON.stringify(notices).includes(b))
  await q('select prime_community_activity_seen()');assert.equal((await activity())[0].unread,false)
  await user(b)
  await q(`select prime_community_react('${post}',false)`)
  assert.equal((await list()).posts[0].supports,0)
  await q(`select prime_community_react('${post}',true)`)
  await q(`select prime_community_hide('${post}')`)
  assert.equal((await list()).posts.length,0)
  await assert.rejects(q(`select prime_community_react('${post}',true)`))
  await user(c)
  assert.equal((await list()).posts[0].supports,0)
  await x("set app.anon='true'")
  await assert.rejects(list())
  await user(c)
  await x(`reset role;update auth.users set banned_until=now()+interval '1 day' where id='${c}'`)
  await user(c)
  await assert.rejects(list())
  await x(`reset role;set app.testid='${a}';update auth.users set banned_until=null where id='${c}';insert into prime_blocks(owner,target) values('${a}','${c}')`)
  await user(c)
  assert.equal((await list()).posts.length,0)
  await assert.rejects(q(`select prime_community_react('${post}',true)`))
  await x(`reset role;set app.testid='${c}';delete from prime_blocks where owner='${a}';insert into prime_reports(author,target,reason,resolution) values('${c}','${a}','Teste local','Acesso social suspenso. teste')`)
  await user(c)
  assert.equal((await list()).posts.length,0)
  await user(a)
  await assert.rejects(list())
  await x('reset role;delete from prime_reports')
  await user(a)
  await q(`select prime_community_remove('${post}')`)
  assert.equal((await list()).posts.length,0)
  await q("select prime_community_publish('rest')")
  await x('reset role;update prime_private.community_posts set day=current_date-14')
  await user(c)
  assert.equal((await list()).posts.length,0)
  await user(a)
  await q("select prime_community_publish('mobility')")
  const live=(await list()).posts[0].id
  await user(c)
  await q(`select prime_community_react('${live}',true)`)
  await user(a)
  await q('select prime_remove_account()')
  await x('reset role')
  assert.equal((await q('select * from prime_private.community_posts')).length,0)
  assert.equal((await q('select * from prime_private.community_support')).length,0)
  assert.equal((await q('select * from prime_private.community_hidden')).length,0)
  assert.equal((await q(`select * from prime_private.community_cards where owner='${a}'`)).length,0)
  assert.equal((await q('select * from auth.users')).length,2)
 }finally{await db.close()}
})
