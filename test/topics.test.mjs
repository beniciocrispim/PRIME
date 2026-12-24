import test from 'node:test'
import assert from 'node:assert/strict'
import {hashtags,topicNormalize,topicFeed} from '../src/topics.js'
test('hashtags normalize accents, duplicate tags and do not match embedded hash',()=>{
 assert.deepEqual(hashtags('#Peito #PEITO treino #recuperação x#invalido'),['peito','recuperacao'])
 assert.equal(topicNormalize('#SUPLEMENTAÇÃO'),'suplementacao')
})
test('only explicit interests reorder visible posts and hidden tags override interests',()=>{
 const rows=[{id:'a',body:'#suplementação #peito',created_at:'2026-12-24'},{id:'b',body:'#costas',created_at:'2026-12-23'},{id:'c',body:'#peito',created_at:'2026-12-22'}]
 assert.deepEqual(topicFeed(rows,{rank:true,interests:['peito'],muted:['suplementacao']}).map(x=>x.id),['c','b'])
 assert.deepEqual(topicFeed(rows,{rank:false,interests:['peito'],muted:['suplementacao']}).map(x=>x.id),['b','c'])
 assert.deepEqual(topicFeed(rows,{query:'#PEITO',muted:['suplementacao']}).map(x=>x.id),['c'])
})
