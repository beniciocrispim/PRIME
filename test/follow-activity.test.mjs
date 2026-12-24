import assert from 'node:assert/strict'
import test from 'node:test'
import {PGlite} from '@electric-sql/pglite'
import {readdir,readFile} from 'node:fs/promises'
test('Follow notifications respect current relation, eligibility and recipient',async()=>{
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
 for(const file of (await readdir('supabase/migrations')).filter(f=>/^0(0[1-9]|1[012456])_/.test(f)).sort()) await exec(await readFile('supabase/migrations/'+file,'utf8'))
 const [a,b,c,d]=[1,2,3,4].map(i=>'11000000-1111-1111-1111-00000000000'+i)
 await exec(`insert into auth.users(id) values ('${a}'),('${b}'),('${c}'),('${d}');insert into prime_rights(owner,social_ok) values ('${a}',true),('${b}',true),('${d}',true)`)
 const as=async(u,anon=false)=>exec(`reset role;set role authenticated;set app.testid='${u}';set app.anon='${anon}';`)
 for(const [id,name,handle,listed] of [[a,'Aline','aline',true],[b,'João','joao',true],[c,'Carol','carol',false],[d,'Dora','dora',false]]){
  await as(id)
  await query(`insert into prime_profiles(name,handle,listed) values ('${name}','${handle}',${listed})`)
 }
 await as(a)
 await query(`insert into prime_follows(followed) values ('${b}')`)
 assert.equal((await query("select * from prime_alerts")).length,0)
 await as(b)
 assert.equal((await query("select kind from prime_alerts"))[0].kind,'follow_request')
 await query(`update prime_follows set accepted=true where follower='${a}'`)
 assert.equal((await query("select kind from prime_alerts")).length,0)
 await as(a)
 assert.equal((await query("select kind from prime_alerts"))[0].kind,'follow_accepted')
 await query(`update prime_alerts set seen=true`)
 assert.equal((await query("select seen from prime_alerts"))[0].seen,true)
 await as(c)
 assert.equal((await query('select * from prime_alerts')).length,0)
 await as(d)
 assert.equal((await query('select * from prime_alerts')).length,0)
 await as(b)
 await query(`insert into prime_blocks(target) values ('${a}')`)
 await as(a)
 assert.equal((await query("select * from prime_alerts")).length,0)
 await as(b)
 await query("update prime_profiles set follow_approval=false")
 await as(d)
 await query(`insert into prime_follows(followed) values ('${b}')`)
 await as(b)
 assert.equal((await query("select kind from prime_alerts"))[0].kind,'follow')
 await as(d)
 await query(`delete from prime_follows where followed='${b}'`)
 await as(b)
 assert.equal((await query("select kind from prime_alerts")).length,0)
 }finally{await db.close()}
})
