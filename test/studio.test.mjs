import {strict as assert} from 'node:assert'
import test from 'node:test'
import {readFileSync,existsSync} from 'node:fs'
import {TRACKS,knownTrack,clampPosition,coverRect,STICKERS} from '../src/media.js'
test('Trilhas originais existem e correspondem à lista permitida no banco',()=>{
 const sql=readFileSync('supabase/migrations/010_studio.sql','utf8')
 assert.equal(new Set(TRACKS.map(t=>t.id)).size,TRACKS.length)
 for(const t of TRACKS){assert.ok(sql.includes("'"+t.id+"'"));assert.ok(existsSync('public/audio/'+t.id+'.mp3'));assert.ok(readFileSync('public/audio/'+t.id+'.mp3').length>1000)}
 assert.equal(knownTrack('https://example.invalid/file.mp3'),null)
 assert.ok(STICKERS.length>=12)
})
test('Recorte da mídia preenche a área e posiciona figurinhas dentro da imagem',()=>{
 assert.deepEqual(coverRect(100,200,100,100),{x:0,y:-50,w:100,h:200})
 assert.deepEqual(coverRect(300,100,100,100),{x:-100,y:0,w:300,h:100})
 assert.equal(clampPosition(-1),.07);assert.equal(clampPosition(10),.93);assert.equal(clampPosition(NaN),.5)
})
test('Permissão de câmera é restrita à própria origem e microfone continua bloqueado',()=>{
 const cfg=JSON.parse(readFileSync('vercel.json','utf8'))
 const policy=cfg.headers[0].headers.find(x=>x.key==='Permissions-Policy').value
 assert.match(policy,/camera=\(self\)/);assert.match(policy,/microphone=\(\)/)
})
