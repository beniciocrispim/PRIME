import { PGlite } from '@electric-sql/pglite'
import {readFile,readdir} from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Contact code: mutual consent, no identity lookup, expiry, replay, blocks and verified eligibility',async()=>{
const db=new PGlite()
try{
const x=sql=>db.exec(sql),q=async sql=>(await db.query(sql)).rows
const [a,b,c,d]=[1,2,3,4].map(n=>'20000000-1111-2222-3333-00000000000'+n)
await x(`create role anon;create role service_role bypassrls;create role authenticated;
 create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default false,banned_until timestamptz,deleted_at timestamptz);
 create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('app.testid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb stable language sql as $$select jsonb_build_object('is_anonymous',current_setting('app.anon',true))$$;
 grant usage on schema auth to authenticated;
 insert into auth.users(id) values ('${a}'),('${b}'),('${c}'),('${d}');
 create publication supabase_realtime;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,created_at timestamptz default now());
 grant usage on schema storage to authenticated;alter table storage.objects enable row level security;
 grant select,insert,delete on storage.objects to authenticated;`)
for(const f of (await readdir('supabase/migrations')).filter(f=>/^0(0[1-9]|1[0-8])_/.test(f)).sort())await x(await readFile('supabase/migrations/'+f,'utf8'))
await x(`insert into prime_rights(owner,social_ok) values('${a}',true),('${b}',true),('${d}',true)`)
const user=(id,anon=false)=>x(`reset role;set role authenticated;set app.testid='${id}';set app.anon='${anon}';`)
for(const [i,id] of [a,b,c,d].entries()){await user(id);await q(`insert into prime_profiles(handle,name,listed) values('secret${i}','Pessoa ${i}',false)`)}
const create=async()=>(await q('select prime_contact_invite_create() as token'))[0].token
const redeem=async token=>(await q(`select prime_contact_invite_redeem('${token}') as accepted`))[0].accepted
await user(a);const token=await create()
assert.match(token,/^[0-9a-f]{64}$/)
assert.equal((await q('select * from prime_links')).length,0)
assert.equal(await redeem(token),false)
await user(c)
await assert.rejects(create())
await assert.rejects(redeem(token))
await user(b)
assert.equal((await q("select handle from prime_people_search('secret0')")).length,0)
await assert.rejects(q('select * from prime_private.contact_invites'))
assert.equal(await redeem('a'.repeat(64)),false)
assert.equal(await redeem(token),true)
assert.equal((await q('select accepted from prime_links'))[0].accepted,true)
assert.equal(await redeem(token),false)
await q(`insert into prime_messages(recipient,body) values('${a}','Oi autorizado')`)
await user(a);assert.equal((await q('select body from prime_messages'))[0].body,'Oi autorizado')
const revoked=await create();await q('select prime_contact_invite_revoke()')
await user(d);assert.equal(await redeem(revoked),false)
await user(a);const blocked=await create();await assert.rejects(create())
await x(`reset role;insert into prime_blocks(owner,target) values('${a}','${d}')`);await user(d);assert.equal(await redeem(blocked),false)
await x("reset role;update prime_private.contact_invites set created_at=now()-interval '25 hours'")
await user(b);assert.equal(await redeem(blocked),false)
await user(a,true);await assert.rejects(create())
}finally{await db.close()}
})
