import assert from 'node:assert/strict'
import test from 'node:test'
import {PGlite} from '@electric-sql/pglite'
import {readdir,readFile} from 'node:fs/promises'
test('PRIME 3: directional follows, protected discovery, revocation, saved posts and DM separation',async()=>{
 const db=new PGlite()
 try {
 const exec=sql=>db.exec(sql)
 const query=async sql=>(await db.query(sql)).rows
 await exec(`create role anon;create role service_role bypassrls;create role authenticated;
 create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default false,banned_until timestamptz,deleted_at timestamptz);
 create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('app.testid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb stable language sql as $$select jsonb_build_object('is_anonymous',current_setting('app.anon',true))$$;
 grant usage on schema auth to authenticated;create publication supabase_realtime;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,created_at timestamptz default now());
 grant usage on schema storage to authenticated;alter table storage.objects enable row level security;
 grant select,insert,delete on storage.objects to authenticated;`)
 for(const file of (await readdir('supabase/migrations')).filter(f=>/^0(0[1-9]|1[01245])_/.test(f)).sort()) await exec(await readFile('supabase/migrations/'+file,'utf8'))
 const [a,b,c,d]=[1,2,3,4].map(i=>'11000000-1111-1111-1111-00000000000'+i)
 await exec(`insert into auth.users(id) values ('${a}'),('${b}'),('${c}'),('${d}');insert into prime_rights(owner,social_ok) values ('${a}',true),('${b}',true),('${d}',true)`)
 const as=async(u,anon=false)=>exec(`reset role;set role authenticated;set app.testid='${u}';set app.anon='${anon}';`)
 for(const [id,name,handle,listed] of [[a,'Aline','aline',true],[b,'João','joao',true],[c,'Carol','carol',false],[d,'Dora','dora',false]]){
  await as(id)
  await query(`insert into prime_profiles(name,handle,listed) values ('${name}','${handle}',${listed})`)
 }
 await as(c)
 assert.equal((await query("select handle from prime_people_search('joao')")).length,0)
 await assert.rejects(query(`insert into prime_follows(followed) values ('${b}')`))
 await as(a,true)
 await assert.rejects(query(`insert into prime_follows(followed) values ('${b}')`))
 await as(a)
 assert.equal((await query("select handle from prime_people_search('joao')"))[0].handle,'joao')
 assert.equal((await query("select handle from prime_people_search('@joao')"))[0].handle,'joao')
 assert.equal((await query("select handle from prime_people_search('dora')")).length,0)
 assert.equal((await query("select handle from prime_people_search('carol')")).length,0)
 await assert.rejects(query(`insert into prime_follows(followed) values ('${d}')`))
 await assert.rejects(query(`insert into prime_follows(followed,accepted) values ('${b}',true)`))
 await query(`insert into prime_follows(followed) values ('${b}')`)
 assert.equal((await query('select accepted from prime_follows'))[0].accepted,false)
 assert.equal((await query('update prime_follows set accepted=true returning accepted')).length,0)
 await as(b)
 const post=(await query("insert into prime_posts(body,audience) values('Treino de hoje #Péito #recuperação','followers') returning id"))[0].id
 await as(a)
 assert.equal((await query("select id from prime_hashtag_search('peito')")).length,0)
 assert.equal((await query('select * from prime_posts')).length,0)
 await assert.rejects(query(`insert into prime_messages(recipient,body) values ('${b}','Oi')`))
 await as(b)
 await query(`update prime_follows set accepted=true where follower='${a}'`)
 assert.equal((await query(`select prime_follow_counts('${b}') as counts`))[0].counts.followers,1)
 await as(a)
 assert.equal((await query("select body from prime_posts"))[0].body,'Treino de hoje #Péito #recuperação')
 assert.equal((await query("select id from prime_hashtag_search('PEITO')"))[0].id,post)
 assert.equal((await query("select id from prime_hashtag_search('recuperacao')"))[0].id,post)
 assert.equal((await query("select id from prime_hashtag_search('peit')")).length,0)
 assert.equal((await query("select id from prime_hashtag_search('peito',null,null,array['recuperacao'])")).length,0)
 await query(`insert into prime_saved_posts(post_id) values ('${post}')`)
 await query(`insert into prime_comments(post_id,body) values ('${post}','Comentário autorizado')`)
 await query(`insert into prime_likes(post_id) values ('${post}')`)
 assert.equal((await query('select * from prime_likes')).length,1)
 assert.equal((await query('select * from prime_comments')).length,1)
 await assert.rejects(query(`insert into prime_messages(recipient,body) values ('${b}','Oi')`))
 await as(c)
 assert.equal((await query("select id from prime_hashtag_search('peito')")).length,0)
 assert.equal((await query('select * from prime_posts')).length,0)
 assert.equal((await query('select * from prime_saved_posts')).length,0)
 assert.equal((await query('select * from prime_comments')).length,0)
 assert.equal((await query('select * from prime_likes')).length,0)
 await assert.rejects(query(`insert into prime_likes(post_id) values ('${post}')`))
 await assert.rejects(query(`insert into prime_comments(post_id,body) values ('${post}','Intruso')`))
 assert.equal((await query(`select prime_follow_counts('${b}') as counts`))[0].counts,null)
 await as(a)
 // Old friendship is a separate, mutually approved relation.
 await query(`insert into prime_links(recipient) values ('${b}')`)
 await as(b)
 await query(`update prime_links set accepted=true where sender='${a}'`)
 await as(a)
 const token='a0000000-0000-0000-0000-000000000001'
 const msg=(await query(`insert into prime_messages(recipient,body,client_request_id) values ('${b}','Oi de verdade','${token}') returning id`))[0].id
 await assert.rejects(query(`insert into prime_messages(recipient,body,client_request_id) values ('${b}','Repetida','${token}')`))
 assert.equal((await query('select * from prime_messages')).length,1)
 await as(b)
 await query(`update prime_posts set audience='friends' where id='${post}'`)
 assert.equal((await query("select body from prime_messages"))[0].body,'Oi de verdade')
 await query(`insert into prime_messages(recipient,body,reply_to) values ('${a}','Resposta','${msg}')`)
 await assert.rejects(query(`insert into prime_messages(recipient,body,reply_to) values ('${d}','Resposta inválida','${msg}')`))
 await query(`insert into prime_blocks(target) values ('${a}')`)
 await as(a)
 assert.equal((await query('select * from prime_follows')).length,0)
 assert.equal((await query("select id from prime_hashtag_search('peito')")).length,0)
 assert.equal((await query('select * from prime_posts')).length,0)
 assert.equal((await query('select * from prime_messages')).length,0)
 assert.equal((await query('select * from prime_comments')).length,0)
 assert.equal((await query('select * from prime_likes')).length,0)
 await as(b)
 assert.equal((await query("select id from prime_hashtag_search('peito')")).length,1)
 await exec(`reset role;insert into prime_posts(author,body,audience,created_at) select '${b}','#Paginação','members',now()-n*interval '1 hour' from generate_series(1,30)n;`)
 await as(b)
 const first=await query("select id,created_at from prime_hashtag_search('paginacao')")
 assert.equal(first.length,25)
 const last=first.at(-1)
 const second=await query(`select id from prime_hashtag_search('paginacao','${new Date(last.created_at).toISOString()}','${last.id}')`)
 assert.equal(second.length,5)
 assert.ok(second.every(x=>!first.some(y=>y.id===x.id)))
 await query("update prime_profiles set follow_approval=false")
 await as(d)
 await query(`insert into prime_follows(followed) values ('${b}')`)
 assert.equal((await query('select accepted from prime_follows'))[0].accepted,true)
 await as(d)
 await query(`delete from prime_follows where followed='${b}'`)
 assert.equal((await query('select * from prime_follows')).length,0)
 }finally{await db.close()}
})
