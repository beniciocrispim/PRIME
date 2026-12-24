import test from 'node:test'
import assert from 'node:assert/strict'
import {safeCommunityStatus,validCommunityAsset,reviewCommunityAccess,communityDecisionAllowed,canRequestAutomaticReview} from '../src/communityMedia.js'
const photo={mime:'image/jpeg'},video={mime:'video/mp4'},base={status:'ready',kind:'post',assets:[photo]}
test('only one ready photo/video in compatible collection can request community preparation',()=>{
 assert.equal(validCommunityAsset(base,photo),true)
 assert.equal(validCommunityAsset({...base,assets:[video]},video),true)
 assert.equal(validCommunityAsset({...base,kind:'progress'},photo),false)
 assert.equal(validCommunityAsset({...base,status:'draft'},photo),false)
 assert.equal(validCommunityAsset({...base,assets:[photo,photo]},photo),false)
})
test('no publication from preparing, unknown, pending or rejected status',()=>{
 assert.equal(safeCommunityStatus('preparing')[0],'Preparando mídia')
 assert.equal(safeCommunityStatus('pending')[0],'Em revisão')
 assert.equal(safeCommunityStatus('bogus')[0],'Privada')
 assert.equal(safeCommunityStatus('approved')[0],'Revisão aprovada')
})
test('independent verified moderator approval requires derivative inspection and explicit safe-content attestation',()=>{
 const hub={loaded:true,permissions:{moderator:true,social_ok:true}}
 const data={hub,viewer:'staff',row:{owner:'member',status:'pending'},decision:'approve',inspected:true,attested:true,reason:'Cópia revisada'}
 assert.equal(communityDecisionAllowed(data),true)
 assert.equal(communityDecisionAllowed({...data,inspected:false}),false)
 assert.equal(communityDecisionAllowed({...data,attested:false}),false)
 assert.equal(communityDecisionAllowed({...data,row:{owner:'staff',status:'pending'}}),false)
 assert.equal(communityDecisionAllowed({...data,row:{owner:'member',status:'preparing'}}),false)
 assert.equal(reviewCommunityAccess({loaded:true,permissions:{moderator:true}},'staff','member'),false)
})

test('automated provider consent option shown only on loaded, verified adult photo accounts',()=>{
 const verified={loaded:true,permissions:{social_ok:true}}
 assert.equal(canRequestAutomaticReview(verified,photo),true)
 assert.equal(canRequestAutomaticReview(verified,video),false)
 assert.equal(canRequestAutomaticReview({loaded:false,permissions:{social_ok:true}},photo),false)
 assert.equal(canRequestAutomaticReview({loaded:true,permissions:{}},photo),false)
 assert.equal(canRequestAutomaticReview({loaded:true,permissions:{moderator:true}},photo),false)
})
