import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewAccess,reviewStatus,canDecideVideo} from '../src/videoReview.js'
const hub={loaded:true,permissions:{moderator:true,social_ok:true}}
const data={hub,viewer:'moderator',row:{owner:'member',status:'pending'},technical:true,watched:true,reason:'Conteúdo revisado',decision:'approve'}
test('revisão independente: sem direitos explícitos, carregamento e separação de conta, aprovação fica desabilitada',()=>{
 assert.ok(reviewAccess(hub,'moderator','member'))
 assert.equal(reviewAccess(hub,'moderator','moderator'),false)
 assert.equal(reviewAccess({loaded:true,permissions:{moderator:true}},'moderator','member'),false)
 assert.equal(reviewAccess({...hub,loaded:false},'moderator','member'),false)
 assert.equal(canDecideVideo({...data,row:{owner:'moderator',status:'pending'}}),false)
})
test('aprovação exige estado pendente, validação técnica e reprodução confirmados e motivo explícito',()=>{
 assert.equal(canDecideVideo(data),true)
 for(const overrides of [{technical:false},{watched:false},{reason:'   '},{reason:'x'.repeat(221)},{row:{owner:'member',status:'revoked'}},{decision:'fake'}])assert.equal(canDecideVideo({...data,...overrides}),false)
 assert.equal(canDecideVideo({...data,decision:'reject',technical:false,watched:false}),true)
})
test('estado do proprietário nunca promete publicação aprovada sem uma resposta confirmada',()=>{
 assert.equal(reviewStatus(null).label,'Ainda privado')
 assert.equal(reviewStatus({status:'bogus'}).label,'Estado indisponível')
 assert.equal(reviewStatus({status:'pending'}).label,'Em revisão')
 assert.equal(reviewStatus({status:'approved'}).label,'Aprovado')
 assert.equal(reviewStatus({status:'revoked'}).label,'Compartilhamento retirado')
})
