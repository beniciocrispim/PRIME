import { PGlite } from '@electric-sql/pglite'
import {readFile,readdir} from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Circle: verified teen peers only; snapshots, revocation, age transitions, no adult exposure',async()=>{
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
for(const f of (await readdir('supabase/migrations')).filter(f=>/^0(0[1-9]|1[0-9]|2[01234])_/.test(f)).sort())await x(await readFile('supabase/migrations/'+f,'utf8'))
await x(`insert into prime_rights(owner,social_ok) values('${d}',true),('${e}',true);update prime_rights set moderator=true where owner='${d}'`)
const user=(id,anon=false)=>x(`reset role;set role authenticated;set app.testid='${id}';set app.anon='${anon}';`)
for(const [i,id] of [a,b,c,d,e].entries()){await user(id);await q(`insert into prime_profiles(handle,name,listed) values('secret${i}','Pessoa ${i}',false)`)}


const status=async()=>(await q('select prime_teen_circle_status() as data'))[0].data
const invite=async()=>(await q('select prime_teen_circle_invite() as token'))[0].token
const accept=async(token)=>(await q(`select prime_teen_circle_redeem('${token}') as accepted`))[0].accepted
await user(a);assert.equal((await status()).eligible,false);await assert.rejects(invite());await assert.rejects(q(`insert into prime_private.teen_age_receipts(owner,valid_until) values('${a}',now()+interval '30 days')`))
await x(`reset role;set role service_role;insert into prime_private.teen_age_receipts(owner,valid_until) values('${a}',now()+interval '30 days'),('${b}',now()+interval '30 days'),('${c}',now()+interval '30 days')`)
await user(a);assert.equal((await status()).eligible,true);const token=await invite();assert.equal((await status()).connections,0);assert.equal(await accept(token),false)
await user(d);await assert.rejects(accept(token));await user(e);await assert.rejects(accept(token))
await user(b);assert.equal(await accept(token),true);assert.equal(await accept(token),false);assert.equal((await status()).connections,1);assert.equal((await q('select * from prime_profiles')).length,1)
const find=async term=>(await q(`select prime_teen_people_search('${term}') as data`))[0].data
await user(a);await q('select prime_teen_search_visibility(true)');assert.deepEqual(await find('secret'),[])
await user(b);await q('select prime_teen_search_visibility(true)');assert.deepEqual(await find('secret'),[{handle:'secret0'}]);assert.deepEqual(await find('@sec'),[{handle:'secret0'}]);assert.deepEqual(await find('%'),[])
await user(c);await q('select prime_teen_search_visibility(true)');assert.deepEqual(await find('secret'),[])
await user(e);assert.deepEqual(await find('secret'),[]);await assert.rejects(q('select prime_teen_search_visibility(true)'))
await user(b,true);assert.deepEqual(await find('secret'),[])
await user(a);assert.deepEqual(await find('secret'),[{handle:'secret1'}]);await q('select prime_teen_search_visibility(false)')
await user(b);assert.deepEqual(await find('secret'),[])
await user(a);await q('select prime_teen_search_visibility(true)');const later=await invite()
const item='aaaaaaaa-1111-1111-1111-111111111111',asset='bbbbbbbb-1111-1111-1111-111111111111',object='cccccccc-1111-1111-1111-111111111111',derivative='dddddddd-1111-1111-1111-111111111111'
const path=a+'/'+asset+'.jpg',hash='a'.repeat(64)
await x(`reset role;insert into prime_media_items(id,owner,kind,status,caption) values('${item}','${a}','story','ready','Privado');insert into prime_media_assets(id,item_id,owner,path,media_kind,mime,size,width,height,duration_ms,position) values('${asset}','${item}','${a}','${path}','photo','image/jpeg',10000,720,1280,0,0);insert into storage.objects(id,bucket_id,name,version,metadata) values('${object}','prime-private-media','${path}','v1','{"size":10000,"mimetype":"image/jpeg"}')`)
await user(a);const submission=(await q(`select prime_teen_media_request('${asset}') as result`))[0].result,dp=submission+'.jpg'
assert.equal((await q(`select prime_teen_media_request('${asset}') as result`))[0].result,submission)
assert.equal((await q(`select prime_community_media_request('${asset}') as result`))[0].result,submission)
assert.equal((await q('select audience from prime_community_media_submissions'))[0].audience,'teen_circle')
const stories=async()=>(await q('select prime_community_story_feed() as data'))[0].data
const source=async()=>(await q(`select prime_community_media_playback_source('${submission}') as data`))[0].data
await user(c);assert.equal(await accept(later),true);assert.equal((await stories()).length,0)
await user(b);assert.equal(await source(),null);await assert.equal((await stories()).length,0)
await x(`reset role;insert into storage.objects(id,bucket_id,name,version,metadata) values('${derivative}','prime-community-reviewed','${dp}','v1','{"size":9000,"mimetype":"image/jpeg"}');set role service_role`)
await q(`select prime_community_media_derivative_record('${submission}','${object}','v1','${dp}','${derivative}','v1','${hash}','image/jpeg',9000,720,1280)`)
await q(`select prime_community_media_access_record('${submission}','${d}','${hash}')`)
await user(d);await q(`select prime_community_media_decide('${submission}',true,'Revisado integralmente; sem identificação',true)`)
await user(b);assert.equal((await stories()).length,1);assert.equal((await source()).path,dp);assert.deepEqual(Object.keys((await stories())[0]).sort(),['day','id','media_kind','mine']);assert.equal((await q('select * from prime_media_items')).length,0)
await user(c);assert.equal((await stories()).length,0);assert.equal(await source(),null)
await user(e);assert.equal((await stories()).length,0);assert.equal(await source(),null)
await user(a);assert.equal((await stories())[0].mine,true)
await user(b);await q('select prime_teen_circle_reset()');assert.equal(await source(),null);assert.deepEqual(await find('secret'),[])
await user(a);const reconnect=await invite();await user(b);assert.equal(await accept(reconnect),true);assert.equal(await source(),null)
await x(`reset role;update prime_rights set social_ok=true where owner='${e}';insert into prime_rights(owner,social_ok) values('${a}',true)`)
await user(a);assert.equal((await status()).eligible,false);assert.equal((await q('select status from prime_community_media_submissions'))[0].status,'revoked');assert.equal((await q('select prime_teen_search_status() as value'))[0].value,false)
await user(b);assert.equal(await source(),null)
}finally{await db.close()}
})
