import { PGlite } from '@electric-sql/pglite'
import { readFile,readdir } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Preset community topics are optional, filtered without identity data, and old API compatible',async()=>{
 const db=new PGlite()
 try{
 const q=async sql=>(await db.query(sql)).rows,x=sql=>db.exec(sql)
 const [a,b,c]=[1,2,3].map(n=>'10000000-1111-2222-3333-10000000000'+n)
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
 const user=id=>x(`reset role;set role authenticated;set app.testid='${id}';set app.anon='false';`)
 const files=(await readdir('supabase/migrations')).filter(f=>/^0(0[1-9]|1[0-7])_/.test(f)).sort()
 for(const file of files.filter(f=>!f.startsWith('017_')))await x(await readFile('supabase/migrations/'+file,'utf8'))
 for(const [i,id] of [a,b,c].entries()){
  await user(id);await q(`insert into prime_profiles(handle,name) values('topic${i}','Identidade ${i}')`)
 }
 await user(a);await q("select prime_community_publish('workout')")
 await x('reset role');await x(await readFile('supabase/migrations/017_community_topics.sql','utf8'))
 const feed=async(topic=null)=>(await q(`select prime_community_topic_feed(${topic===null?'null':"'"+topic+"'"}) as data`))[0].data
 const old=async()=>(await q('select prime_community_feed() as data'))[0].data
 await user(a)
 assert.equal((await old()).posts.length,1)
 assert.equal((await feed()).posts[0].topic,null)
 assert.deepEqual(Object.keys((await old()).posts[0]).sort(),['day','id','kind','mine','supported','supports'])
 await assert.rejects(q("select prime_community_publish_topic('workout','peito')"))
 await user(b)
 await assert.rejects(q("select prime_community_publish_topic('workout','telefone12345')"))
 await assert.rejects(q("select prime_community_publish_topic('texto livre','peito')"))
 await assert.rejects(q("select prime_community_topic_feed('nome privado')"))
 await q("select prime_community_publish_topic('workout','peito')")
 assert.equal((await feed('costas')).posts.length,0)
 assert.equal((await feed('costas')).published,true)
 assert.equal((await old()).posts.length,2)
 await user(c)
 const f=await feed('peito'),post=f.posts[0]
 assert.equal(f.posts.length,1)
 assert.equal(post.topic,'peito')
 assert.equal(post.mine,false)
 assert.deepEqual(Object.keys(post).sort(),['day','id','kind','mine','supported','supports','topic'])
 assert.ok(!JSON.stringify(f).includes(b));assert.ok(!JSON.stringify(f).includes('Identidade'))
 await assert.rejects(q('select * from prime_private.community_posts'))
 await assert.rejects(q(`insert into prime_messages(recipient,body) values('${b}','oi')`))
 await assert.rejects(q("insert into prime_posts(body) values('texto livre')"))
 await q(`select prime_community_react('${post.id}',true)`)
 assert.equal((await feed('peito')).posts[0].supports,1)
 await q(`select prime_community_hide('${post.id}')`)
 assert.equal((await feed('peito')).posts.length,0)
 await user(a)
 await x(`reset role;insert into prime_blocks(owner,target) values('${a}','${b}')`);await user(a)
 assert.equal((await feed('peito')).posts.length,0)
 await x("set app.anon='true'");await assert.rejects(feed())
 await x("reset role;set role anon");await assert.rejects(feed())
 }finally{await db.close()}
})
