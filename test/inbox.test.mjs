import test from 'node:test'
import assert from 'node:assert/strict'
import {inboxRows} from '../src/inbox.js'
const contacts=[{id:'a',name:'João',handle:'joao'},{id:'b',name:'Ana',handle:'ana'},{id:'c',name:'Bia',handle:'bia'}]
const messages=[{id:'one',sender:'a',recipient:'me',body:'Treino antigo',created_at:'2026-01-01'},{id:'two',sender:'me',recipient:'a',body:'Treino novo',created_at:'2026-01-03'},{id:'three',sender:'b',recipient:'me',body:'Oi',created_at:'2026-01-02'},{id:'other',sender:'me',recipient:'d',body:'Reservado',created_at:'2026-01-04'}]
const alerts=[{actor:'b',kind:'message',seen:false},{actor:'a',kind:'message',seen:true},{actor:'a',kind:'like',seen:false}]
const rows=(q='',mode='all')=>inboxRows(contacts,messages,alerts,'me',q,mode)
test('inbox shows only known approved contacts; chooses newest real message even if unsorted',()=>{assert.deepEqual(rows().map(x=>x.u.id),['a','b','c']);assert.equal(rows()[0].m.id,'two');assert.equal(rows('reservado').length,0)})
test('accent and @ search plus recent text',()=>{assert.equal(rows('@JOAO')[0].u.id,'a');assert.equal(rows('treino novo')[0].u.id,'a');assert.equal(rows('treino antigo').length,0)})
test('filters use only real notification state and conversation existence',()=>{assert.deepEqual(rows('','unread').map(x=>x.u.id),['b']);assert.deepEqual(rows('','messages').map(x=>x.u.id),['a','b']);assert.deepEqual(rows('','contacts').map(x=>x.u.id),['c'])})
