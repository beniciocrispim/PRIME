import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'
import {mediaMagic,mediaPath,validateMeta} from '../src/MediaFile.js'
test('private media magic, duration, strict path and quota',()=>{
 const buf=(s)=>new Uint8Array([...s].map(c=>c.charCodeAt(0)))
 assert.equal(mediaMagic(new Uint8Array([255,216,255,224])),'image/jpeg')
 assert.equal(mediaMagic(buf('0000ftypisom')),'video/mp4')
 assert.equal(mediaMagic(buf('0000ftypheic')),'unsupported')
 assert.equal(mediaMagic(new Uint8Array([0x1a,0x45,0xdf,0xa3])),'video/webm')
 assert.equal(mediaMagic(buf('fake.jpeg')),'unsupported')
 assert.equal(mediaPath('user','asset','video/webm'),'user/asset.webm')
 assert.throws(()=>mediaPath('user','asset','text/html'))
 const meta={mime:'video/mp4',width:1080,height:1920,size:10000000,duration_ms:30000}
 assert.equal(validateMeta(meta,'story'),true)
 assert.throws(()=>validateMeta({...meta,duration_ms:30001},'story'))
 assert.throws(()=>validateMeta({...meta,size:20000001},'short'))
 assert.throws(()=>validateMeta({mime:'image/jpeg',width:720,height:900,size:100000,duration_ms:0},'short'))
})
test('private media RLS: server reservation, quota, idempotency, exact storage metadata, third-party and delete isolation',async()=>{
 const db=new PGlite()
 try{
  const x=sql=>db.exec(sql),q=async(sql,params)=>(await db.query(sql,params)).rows
  const a='00000000-1111-2222-3333-000000000001',b='00000000-1111-2222-3333-000000000002',item='aaaaaaaa-1111-1111-1111-111111111111',asset='bbbbbbbb-1111-1111-1111-111111111111'
  await x(`create role anon; create role service_role bypassrls; create role authenticated;
  create schema auth;create table auth.users(id uuid primary key,is_anonymous boolean default false,banned_until timestamptz,deleted_at timestamptz);
  create function auth.uid() returns uuid stable language sql as $$select current_setting('app.testid',true)::uuid$$;
  create function auth.jwt() returns jsonb stable language sql as $$select jsonb_build_object('is_anonymous',current_setting('app.anon',true))$$;
  grant usage on schema auth to authenticated;
  insert into auth.users(id) values('${a}'),('${b}');create publication supabase_realtime;
  create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
  create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,created_at timestamptz default now(),metadata jsonb default '{}'::jsonb);
  grant usage on schema storage to authenticated;alter table storage.objects enable row level security;
  grant select,insert,delete on storage.objects to authenticated;`)
  for(const f of (await (await import('node:fs/promises')).readdir('supabase/migrations')).sort()) {
   if(f.localeCompare('013_private_media.sql')<=0)await x(await readFile('supabase/migrations/'+f,'utf8'))
  }
  const user=id=>x(`reset role;set role authenticated;set app.testid='${id}';set app.anon='false';`)
  await x(`insert into prime_profiles(id,handle,name) values('${a}','private_a','A'),('${b}','private_b','B');`)
  await user(a)
  const files=JSON.stringify([{id:asset,mime:'video/mp4',size:10000,width:1080,height:1920,duration_ms:10000}])
  const reserve=(i,f=files)=>q('select prime_media_reserve($1,$2,$3,$4::jsonb,$5::jsonb)',[i,'short','Teste','{}',f])
  await reserve(item); await reserve(item)
  await assert.rejects(reserve('aaaaaaaa-2222-2222-2222-222222222222',files.replace(asset,'bbbbbbbb-2222-2222-2222-222222222222')))
  await assert.rejects(reserve(item,files.replace('10000','9999')))
  assert.equal((await q('select count(*)::int n from prime_media_assets'))[0].n,1)
  await assert.rejects(q('select prime_media_commit($1)',[item]))
  await assert.rejects(q("update prime_media_items set audience='friends'"))
  await assert.rejects(q("insert into storage.objects(bucket_id,name) values('prime-private-media',$1)",[a+'/unreserved.mp4']))
  const path=a+'/'+asset+'.mp4'
  await q("insert into storage.objects(bucket_id,name,metadata) values('prime-private-media',$1,'{\"size\":20000,\"mimetype\":\"video/mp4\"}')",[path])
  await assert.rejects(q('select prime_media_commit($1)',[item]))
  await q("delete from storage.objects where bucket_id='prime-private-media' and name=$1",[path])
  await q("insert into storage.objects(bucket_id,name,metadata) values('prime-private-media',$1,'{\"size\":10000,\"mimetype\":\"video/mp4\"}')",[path])
  await q('select prime_media_commit($1)',[item]);await q('select prime_media_commit($1)',[item])
  assert.equal((await q('select status from prime_media_items'))[0].status,'ready')
  await user(b)
  assert.equal((await q('select count(*)::int n from prime_media_items'))[0].n,0)
  assert.equal((await q('select count(*)::int n from prime_media_assets'))[0].n,0)
  assert.equal((await q("select count(*)::int n from storage.objects where bucket_id='prime-private-media'"))[0].n,0)
  await assert.rejects(q('select prime_media_edit($1,$2,$3)',[item,'invasion','{}']))
  await assert.rejects(q("insert into storage.objects(bucket_id,name) values('prime-private-media',$1)",[path]))
  await assert.rejects(q('select prime_media_begin_delete($1)',[item]))
  await user(a)
  await q('select prime_media_begin_delete($1)',[item]);await assert.rejects(q('select prime_media_remove($1)',[item]))
  await q("delete from storage.objects where bucket_id='prime-private-media' and name=$1",[path])
  await q('select prime_media_remove($1)',[item]);assert.equal((await q('select count(*)::int n from prime_media_items'))[0].n,0)
  const tooBig=JSON.stringify(Array.from({length:6},(_,i)=>({id:'cccccccc-1111-1111-1111-00000000000'+i,mime:'video/mp4',size:20000000,width:720,height:720,duration_ms:10000})))
  await assert.rejects(q('select prime_media_reserve($1,$2,$3,$4::jsonb,$5::jsonb)',[item,'post','','{}',tooBig]))
  await x("set app.anon='true'");await assert.rejects(reserve(item))
 } finally{await db.close()}
})
test('story editor: direct route, single fullscreen shell, pinned action and camera privacy',async()=>{
 const [rail,gallery,creator,styles,camera]=await Promise.all([
  readFile('src/SocialHub.jsx','utf8'),readFile('src/Gallery.jsx','utf8'),
  readFile('src/MediaCreator.jsx','utf8'),readFile('src/media-private.css','utf8'),
  readFile('src/InlineMediaCamera.jsx','utf8')
 ])
 const story=rail.slice(rail.indexOf('export function SocialStoryRail'),rail.indexOf('export function SocialProfileContent'))
 assert.match(story,/go\('gallery',\{create:true,kind:'story'\}\)/)
 assert.doesNotMatch(story,/<MediaCreator|setCreate\(true\)/)
 assert.match(gallery,/<MediaCreator overlay kind=\{creatorKind\}/)
 assert.match(creator,/createPortal\(editor,document.body\)/)
 assert.match(creator,/prime-editor-bottom-save/)
 assert.match(creator,/Abrir galeria/)
 assert.match(creator,/Abrir câmera/)
 assert.doesNotMatch(creator,/<Modal|<PhotoPicker/)
 assert.match(styles,/\.prime-media-overlay\{display:grid;grid-template-rows:auto minmax\(0,1fr\) auto auto/)
 assert.match(styles,/\.prime-media-overlay \.prime-editor-footer\{grid-row:4\}/)
 assert.match(camera,/getUserMedia\(\{audio:false/)
 assert.match(camera,/getTracks\(\).forEach\(t=>t.stop\(\)\)/)
 assert.match(camera,/new MediaRecorder/)
})
test('carousels preserve old common layouts, independently edit assets after reorder/removal, and detect directional gestures', async()=>{
 const {layoutFor,withAssetLayout,pruneLayout,moveAsset,swipeDelta,fitsLayout}=await import('../src/MediaLayout.js')
 const legacy={ratio:'portrait',filter:'sepia(.25)',layers:[{text:'Legado'}]}
 assert.equal(layoutFor(legacy,'a').filter,'sepia(.25)')
 const edited=withAssetLayout(legacy,'a',{...layoutFor(legacy,'a'),filter:'grayscale(1)',layers:[{text:'Foto A'}]})
 assert.equal(layoutFor(edited,'a').filter,'grayscale(1)')
 assert.equal(layoutFor(edited,'b').filter,'sepia(.25)')
 const assets=[{id:'a'},{id:'b'},{id:'c'}],reorder=moveAsset(assets,0,1)
 assert.deepEqual(reorder.items.map(x=>x.id),['b','a','c'])
 assert.equal(reorder.index,1)
 assert.equal(layoutFor(edited,reorder.items[1].id).layers[0].text,'Foto A')
 assert.equal(pruneLayout(edited,[assets[1],assets[2]]).assetLayouts.a,undefined)
 assert.equal(swipeDelta({x:100,y:50},{x:10,y:55}),1)
 assert.equal(swipeDelta({x:10,y:0},{x:85,y:1}),-1)
 assert.equal(swipeDelta({x:10,y:0},{x:20,y:85},'vertical'),-1)
 assert.equal(swipeDelta({x:0,y:0},{x:70,y:100}),0)
 assert.equal(swipeDelta({x:0,y:0},{x:30,y:1}),0)
 assert.equal(fitsLayout({text:'💪'.repeat(5000)}),false)
 assert.equal(fitsLayout(edited),true)
})
test('private playback retains constrained signed URL reads and usable carousel / short controls', async()=>{
 const [store,playback,creator,styles]=await Promise.all([
 readFile('src/MediaStore.js','utf8'),readFile('src/MediaPlayback.jsx','utf8'),readFile('src/MediaCreator.jsx','utf8'),readFile('src/media-private.css','utf8')
 ])
 assert.match(store,/createSignedUrl\(asset.path,seconds\)/)
 assert.doesNotMatch(store,/getPublicUrl/)
 assert.match(playback,/IntersectionObserver/)
 assert.match(playback,/revokeObjectURL/)
 assert.match(playback,/aria-label="Mídia anterior"/)
 assert.match(playback,/aria-label="Próxima mídia"/)
 assert.match(playback,/onTouchEnd=\{goSwipe\}/)
 assert.match(playback,/PrivateShortPlayer/)
 assert.match(playback,/muted=\{muted\}/)
 assert.match(playback,/aria-label="Progresso do vídeo"/)
 assert.match(creator,/Adicionar mídia ao álbum/)
 assert.match(creator,/pruneLayout\(documentLayout,assets\)/)
 assert.match(styles,/\.prime-short-view/)
})
test('story creation routes from one audience chooser, with a separate anonymous preset writer and verified friends only',async()=>{
 const [gallery,rail,channels,stories]=await Promise.all(['Gallery','SocialHub','CommunityChannels','Stories'].map(f=>readFile('src/'+f+'.jsx','utf8')))
 assert.match(gallery,/audience==='community'\)return <section[^>]*><CommunityComposer inline kind="story"/)
 assert.match(gallery,/audience==='card'\)return <CommunityStoryComposer/)
 assert.match(gallery,/options.filter\(option=>!option.disabled\)/)
 assert.match(gallery,/audience==='friends'&&eligible\)return/)
 assert.match(gallery,/eligible=demo\|\|hub\?\.permissions\?\.social_ok===true/)
 assert.match(gallery,/disabled:!eligible/)
 assert.match(gallery,/audience!=='private'\)return <>\s*<StoryAudienceChooser/)
 assert.match(gallery,/audience==='teen_circle'\)return <section[^>]*><CommunityComposer inline kind="story" audience="teen_circle"/)
 assert.match(gallery,/disabled:!circle.eligible\|\|!circle.connections/)
 for(const label of ['Meu story privado','Comunidade','Amigos','Círculo de confiança'])assert.ok(gallery.includes(label))
 const r=rail.slice(rail.indexOf('export function SocialStoryRail'),rail.indexOf('export function SocialProfileContent'))
 assert.doesNotMatch(r,/show\('createStory'\)/)
 assert.match(channels,/go\('gallery',\{create:true,kind:'story'\}\)/)
 const c=channels.slice(channels.indexOf('export function CommunityStoryComposer'),channels.indexOf('export function CommunityStories'))
 assert.match(c,/card_kind:'story',room:'',preset:phrase,card_theme:theme,card_sticker:sticker/)
 assert.doesNotMatch(c,/<Modal|<MediaCreator|image:|video:/)
 assert.match(stories,/Frame=inline\?React\.Fragment:Modal/)
})
