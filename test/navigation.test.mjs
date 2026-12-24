import test from 'node:test'
import assert from 'node:assert/strict'
import {routeHash,parseRoute} from '../src/navigation.js'
const id='10000000-1111-2222-3333-000000000001'
test('Navigation: stable routes and RLS-backed deep links, no private content in URL',()=>{
 assert.deepEqual(parseRoute(routeHash('social',{postID:id})),{page:'social',params:{postID:id}})
 assert.deepEqual(parseRoute(routeHash('socialprofile',{profileID:id})),{page:'socialprofile',params:{profileID:id}})
 assert.deepEqual(parseRoute(routeHash('chat',{peerID:id})),{page:'chat',params:{peerID:id}})
 assert.deepEqual(parseRoute('#ficha/'+id),{page:'sharedplan',params:{messageID:id}})
 assert.equal(routeHash('editor',{plan:{name:'private',data:'secret'}}),'#inicio')
 assert.equal(routeHash('social',{postID:'bad/secret'}),'#feed')
 assert.equal(parseRoute('#chat/not-uuid'),null)
 assert.equal(parseRoute('#pessoa/'+id+'/secret'),null)
})
