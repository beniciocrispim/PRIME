import { PGlite } from '@electric-sql/pglite'
import {readFile,readdir} from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Automatic moderation only with current adult consent, trusted dual clearances and immutable derivative',async()=>{
const db=new PGlite()
try{
const x=sql=>db.exec(sql),q=async sql=>(await db.query(sql)).rows
const [a,b,c,d,e]=[1,2,3,4,5].map(n=>'20000000-1111-2222-3333-00000000000'+n)
await x(`create role anon;create role service_role bypassrls;create role authenticated;
 create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default false,banned_until timestamptz,deleted_at timestamptz);
 create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('app.testid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb stable language sql as $$select jsonb_build_object('is_anonymous',current_setting('app.anon',true))$$;
 grant usage on schema auth to authenticated;
 insert into auth.users(id) values ('${a}'),('${b}'),('${c}'),('${d}'),('${e}');
 create publication supabase_realtime;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,created_at timestamptz default now(),version text,metadata jsonb default '{}'::jsonb);
 grant usage on schema storage to authenticated;alter table storage.objects enable row level security;
 grant select,insert,delete on storage.objects to authenticated;`)
for(const f of (await readdir('supabase/migrations')).filter(f=>/^0(0[1-9]|1[0-9]|2[012])_/.test(f)).sort())await x(await readFile('supabase/migrations/'+f,'utf8'))
await x(`insert into prime_rights(owner,social_ok) values('${a}',true),('${b}',true),('${d}',true),('${e}',true);update prime_rights set moderator=true where owner='${d}'`)
const user=(id,anon=false)=>x(`reset role;set role authenticated;set app.testid='${id}';set app.anon='${anon}';`)
for(const [i,id] of [a,b,c,d,e].entries()){await user(id);await q(`insert into prime_profiles(handle,name,listed) values('secret${i}','Pessoa ${i}',false)`)}



const item='aaaaaaaa-1111-1111-1111-111111111111',asset='bbbbbbbb-1111-1111-1111-111111111111',object='cccccccc-1111-1111-1111-111111111111',derivative='dddddddd-1111-1111-1111-111111111111'
const path=a+'/'+asset+'.jpg',hash='a'.repeat(64)
await x(`reset role;insert into prime_media_items(id,owner,kind,status,caption) values('${item}','${a}','post','ready','Privado');insert into prime_media_assets(id,item_id,owner,path,media_kind,mime,size,width,height,duration_ms,position) values('${asset}','${item}','${a}','${path}','photo','image/jpeg',10000,720,1280,0,0);insert into storage.objects(id,bucket_id,name,version,metadata) values('${object}','prime-private-media','${path}','v1','{"size":10000,"mimetype":"image/jpeg"}')`)
await user(a);const submission=(await q(`select prime_community_media_request('${asset}') as result`))[0].result,dp=submission+'.jpg'
const receipt=`select prime_community_media_derivative_record('${submission}','${object}','v1','${dp}','${derivative}','v1','${hash}','image/jpeg',9000,720,1280)`
const automatic=async(extra='')=>(await q(`select prime_community_media_auto_decide('${submission}','${hash}','openai','omni-moderation-latest','prime-jpeg-safety-v1',true,'Revisão automática'${extra}) as result`))[0].result
const consent=async(yes=true)=>(await q(`select prime_community_media_auto_source('${submission}',${yes}) as data`))[0].data
const feed=async()=>(await q('select prime_community_media_feed() as data'))[0].data
await x(`reset role;insert into storage.objects(id,bucket_id,name,version,metadata) values('${derivative}','prime-community-reviewed','${dp}','v1','{"size":9000,"mimetype":"image/jpeg"}');set role service_role`)
await q(receipt);assert.equal(await automatic(", 'prime-privacy-vision-v1',true"),false)
await user(c);await assert.rejects(consent())
await user(b);assert.equal(await consent(),null)
await user(a);await assert.rejects(consent(false));assert.equal((await consent()).path,dp)
await assert.rejects(automatic(", 'prime-privacy-vision-v1',true"))
await x('reset role;set role service_role')
assert.equal(await automatic(),false)
assert.equal(await automatic(", 'other-provider',true"),false)
await user(a);assert.equal((await q('select status from prime_community_media_submissions'))[0].status,'pending')
await user(c);assert.equal((await feed()).length,0)
await x('reset role;set role service_role');assert.equal(await automatic(", 'prime-privacy-vision-v1',true"),true)
await user(c);assert.equal((await feed()).length,0);assert.equal((await q(`select prime_community_media_playback_source('${submission}') as data`))[0].data,null);await user(b);assert.equal((await feed()).length,1);assert.equal((await q(`select prime_community_media_playback_source('${submission}') as data`))[0].data.path,dp);assert.deepEqual(Object.keys((await feed())[0]).sort(),['day','id','media_kind','mine'])
await x(`reset role;update prime_rights set social_ok=false where owner='${a}'`);await user(b);assert.equal((await feed()).length,0)
await x(`reset role;update prime_rights set social_ok=true where owner='${a}'`);await user(b);assert.equal((await feed()).length,0)
await user(a);assert.equal((await q('select status from prime_community_media_submissions'))[0].status,'revoked')
await assert.rejects(q('select prime_community_media_cleanup_candidates()'))
await x(`reset role;update storage.objects set created_at=now()-interval '2 hours' where id='${derivative}';update prime_community_media_submissions set decided_at=now()-interval '2 hours' where id='${submission}';set role service_role`)
assert.equal((await q('select prime_community_media_cleanup_candidates() as data'))[0].data[0].path,dp)
}finally{await db.close()}
})
