import { PGlite } from '@electric-sql/pglite'
import {readFile,readdir} from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Reviewed video: owner receipt, independent reviewer playback, approved friends, revocation and private storage',async()=>{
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
for(const f of (await readdir('supabase/migrations')).filter(f=>/^0(0[1-9]|1[0-9])_/.test(f)).sort())await x(await readFile('supabase/migrations/'+f,'utf8'))
await x(`insert into prime_rights(owner,social_ok) values('${a}',true),('${b}',true),('${d}',true),('${e}',true);update prime_rights set moderator=true where owner='${d}'`)
const user=(id,anon=false)=>x(`reset role;set role authenticated;set app.testid='${id}';set app.anon='${anon}';`)
for(const [i,id] of [a,b,c,d,e].entries()){await user(id);await q(`insert into prime_profiles(handle,name,listed) values('secret${i}','Pessoa ${i}',false)`)}

const item='aaaaaaaa-1111-1111-1111-111111111111',asset='bbbbbbbb-1111-1111-1111-111111111111',object='cccccccc-1111-1111-1111-111111111111'
const path=a+'/'+asset+'.mp4',hash='a'.repeat(64)
await x(`reset role;insert into prime_media_items(id,owner,kind,status,caption) values('${item}','${a}','short','ready','Teste');insert into prime_media_assets(id,item_id,owner,path,media_kind,mime,size,width,height,duration_ms,position) values('${asset}','${item}','${a}','${path}','video','video/mp4',10000,720,1280,10000,0);insert into storage.objects(id,bucket_id,name,version,metadata) values('${object}','prime-private-media','${path}','v1','{"size":10000,"mimetype":"video/mp4"}')`)
const receipt=`select prime_video_validation_record('${asset}','${object}','v1','${hash}','video/mp4',10000,720,1280,10000)`
const request=async()=>(await q(`select prime_video_review_request('${asset}') as result`))[0].result
const source=async(review)=>(await q(`select prime_video_playback_source('${review}') as data`))[0].data
const publications=async()=>(await q('select prime_video_publications() as data'))[0].data
const approve=review=>q(`select prime_video_review_decide('${review}',true,'Revisado manualmente')`)
const recordAccess=review=>q(`select prime_video_review_access_record('${review}','${d}','${hash}')`)
await user(a)
assert.equal((await q(`select prime_video_validation_source('${asset}') as data`))[0].data.object_version,'v1')
await assert.rejects(q(receipt));await assert.rejects(request())
await x('reset role;set role service_role');await q(receipt)
await user(b);assert.equal((await q(`select prime_video_validation_source('${asset}') as data`))[0].data,null);await assert.rejects(request())
await user(a);let review=await request()
assert.equal(await request(),review)
assert.equal((await q('select status from prime_video_reviews'))[0].status,'pending')
await assert.rejects(approve(review));assert.equal((await publications()).length,0)
await user(c);assert.equal(await source(review),null);assert.equal((await publications()).length,0);await assert.rejects(request())
await user(b);assert.equal((await q('select id from prime_video_reviews')).length,0);assert.equal(await source(review),null)
await x(`reset role;insert into prime_links(sender,recipient,accepted) values('${a}','${b}',true)`)
await user(b);assert.equal(await source(review),null)
await user(d)
assert.equal((await q('select status from prime_video_reviews'))[0].status,'pending')
assert.equal((await source(review)).byte_sha256,hash)
assert.equal((await q('select id from prime_media_items')).length,0)
await assert.rejects(approve(review));await assert.rejects(recordAccess(review))
await x('reset role;set role service_role');await recordAccess(review)
await user(d);await approve(review)
await user(b);assert.equal((await publications())[0].id,review);assert.equal((await source(review)).path,path)
assert.equal((await q("select name from storage.objects where bucket_id='prime-private-media'")).length,0)
await user(e);assert.equal(await source(review),null)
await user(c);assert.equal(await source(review),null)
await user(a);await q(`select prime_media_edit('${item}','alterado','{}')`)
await user(b);assert.equal(await source(review),null)
await user(a);assert.equal((await q('select status from prime_video_reviews'))[0].status,'revoked')
review=await request()
await user(d);await x('reset role;set role service_role');await recordAccess(review);await user(d);await approve(review)
await user(b);await q(`select prime_video_report('${review}','Conteúdo inadequado')`);assert.equal(await source(review),null)
await user(a);review=await request()
await user(d);await x('reset role;set role service_role');await recordAccess(review);await user(d);await approve(review)
await x(`reset role;update prime_rights set social_ok=false where owner='${a}'`);await user(b);assert.equal(await source(review),null)
await x(`reset role;update prime_rights set social_ok=true where owner='${a}';update storage.objects set version='v2' where id='${object}'`);await user(b);assert.equal(await source(review),null)
await user(a);await q(`select prime_video_review_revoke('${review}')`)
await user(b);assert.equal(await source(review),null)
}finally{await db.close()}
})
