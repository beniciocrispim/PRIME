import { PGlite } from '@electric-sql/pglite'
import {readFile,readdir} from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Anonymous community photo: only sanitized independently reviewed derivative, no identity or video bypass',async()=>{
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
for(const f of (await readdir('supabase/migrations')).filter(f=>/^0(0[1-9]|1[0-9]|2[01])_/.test(f)).sort())await x(await readFile('supabase/migrations/'+f,'utf8'))
await x(`insert into prime_rights(owner,social_ok) values('${a}',true),('${b}',true),('${d}',true),('${e}',true);update prime_rights set moderator=true where owner='${d}'`)
const user=(id,anon=false)=>x(`reset role;set role authenticated;set app.testid='${id}';set app.anon='${anon}';`)
for(const [i,id] of [a,b,c,d,e].entries()){await user(id);await q(`insert into prime_profiles(handle,name,listed) values('secret${i}','Pessoa ${i}',false)`)}


const item='aaaaaaaa-1111-1111-1111-111111111111',asset='bbbbbbbb-1111-1111-1111-111111111111',object='cccccccc-1111-1111-1111-111111111111',derivative='dddddddd-1111-1111-1111-111111111111'
const path=c+'/'+asset+'.jpg',hash='a'.repeat(64)
await x(`reset role;insert into prime_media_items(id,owner,kind,status,caption) values('${item}','${c}','post','ready','Identidade proibida');insert into prime_media_assets(id,item_id,owner,path,media_kind,mime,size,width,height,duration_ms,position) values('${asset}','${item}','${c}','${path}','photo','image/jpeg',10000,720,1280,0,0);insert into storage.objects(id,bucket_id,name,version,metadata) values('${object}','prime-private-media','${path}','v1','{"size":10000,"mimetype":"image/jpeg"}')`)
const request=async()=>(await q(`select prime_community_media_request('${asset}') as result`))[0].result
const source=async(submission)=>(await q(`select prime_community_media_playback_source('${submission}') as data`))[0].data
const feed=async()=>(await q('select prime_community_media_feed() as data'))[0].data
const approve=submission=>q(`select prime_community_media_decide('${submission}',true,'Revisado integralmente; sem identificação',true)`)
const recordAccess=submission=>q(`select prime_community_media_access_record('${submission}','${d}','${hash}')`)
await user(c);const submission=await request()
assert.equal(await request(),submission)
const dp=submission+'.jpg'
const receipt=`select prime_community_media_derivative_record('${submission}','${object}','v1','${dp}','${derivative}','v1','${hash}','image/jpeg',9000,720,1280)`
assert.equal((await q('select status from prime_community_media_submissions'))[0].status,'preparing')
assert.equal((await q(`select prime_community_media_source('${submission}') as data`))[0].data.path,path)
assert.equal((await feed()).length,0)
await assert.rejects(q(receipt));await assert.rejects(approve(submission))
await user(a)
assert.equal(await source(submission),null)
assert.equal((await q(`select prime_community_media_source('${submission}') as data`))[0].data,null)
assert.equal((await q('select id from prime_community_media_submissions')).length,0)
assert.equal((await q('select id from prime_media_items')).length,0)
assert.equal((await q('select id from prime_media_assets')).length,0)
await assert.rejects(q('select source_object_id from prime_community_media_submissions'))
await user(d);assert.equal((await q('select id from prime_community_media_submissions')).length,0)
await x(`reset role;insert into storage.objects(id,bucket_id,name,version,metadata) values('${derivative}','prime-community-reviewed','${dp}','v1','{"size":9000,"mimetype":"image/jpeg"}');set role service_role`)
assert.equal((await q(`select prime_community_media_derivative_source('${submission}') as data`))[0].data.path,dp)
await q(receipt)
await user(d);assert.equal((await q('select status from prime_community_media_submissions'))[0].status,'pending')
assert.equal((await source(submission)).path,dp)
assert.equal((await q('select id from prime_media_items')).length,0)
assert.equal((await q(`select prime_community_media_source('${submission}') as data`))[0].data,null)
await assert.rejects(approve(submission));await assert.rejects(recordAccess(submission))
await x('reset role;set role service_role');await recordAccess(submission)
await user(d);await assert.rejects(q(`select prime_community_media_decide('${submission}',true,'Sem confirmação')`));await approve(submission)
await user(a);const visible=await feed()
assert.deepEqual(Object.keys(visible[0]).sort(),['day','id','media_kind','mine'])
assert.equal(visible[0].mine,false)
assert.ok(!JSON.stringify(visible).includes(c));assert.ok(!JSON.stringify(visible).includes('Identidade'));assert.ok(!JSON.stringify(visible).includes(path));assert.ok(!JSON.stringify(visible).includes(dp))
assert.equal((await source(submission)).path,dp)
assert.equal((await q("select name from storage.objects where bucket_id in ('prime-private-media','prime-community-reviewed')")).length,0)
await user(c);assert.equal((await feed())[0].mine,true)
await x(`reset role;update prime_media_items set kind='story' where id='${item}'`)
await user(a);const stories=async()=>(await q('select prime_community_story_feed() as data'))[0].data
assert.equal((await feed()).length,0);assert.equal((await stories())[0].id,submission)
assert.deepEqual(Object.keys((await stories())[0]).sort(),['day','id','media_kind','mine'])
await x(`reset role;update prime_community_media_submissions set decided_at=now()-interval '25 hours' where id='${submission}'`)
await user(a);assert.equal((await stories()).length,0);assert.equal(await source(submission),null)
await x(`reset role;update prime_media_items set kind='post' where id='${item}';update prime_community_media_submissions set decided_at=now() where id='${submission}'`)

await user(b);assert.equal((await feed()).length,1);await q(`select prime_community_media_report('${submission}','Possível identificação')`);assert.equal((await feed()).length,0)
await user(c);assert.equal((await q('select status from prime_community_media_submissions'))[0].status,'revoked')
await user(a,true);await assert.rejects(feed());assert.equal(await source(submission),null)
await x(`reset role;update prime_media_assets set media_kind='video',mime='video/mp4',duration_ms=1000,path='${c}/${asset}.mp4' where id='${asset}';update storage.objects set name='${c}/${asset}.mp4',version='v2' where id='${object}'`)
await user(c);const vid=await request();assert.equal((await q(`select prime_community_media_source('${vid}') as data`))[0].data,null)
await user(d);assert.equal(await source(vid),null);await assert.rejects(approve(vid))
}finally{await db.close()}
})
