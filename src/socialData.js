import { ask, sb, demo, table, sample, read, save, network, mutate, pushCall } from './store.js'
import { norm } from './core.js'
import {topicNormalize,topicFeed} from './topics.js'
const demoKey='prime-review-follows'
const localFollows=()=>read(demoKey,[])
export async function searchPeople(id,q,offset=0){
  const term=q.trim()
  if(term.length<2)return []
  if(!demo)return ask(sb.rpc('prime_people_search',{term,skip_rows:offset}))
  const db=sample()
  return db.profiles.filter(p=>p.id!==id&&p.listed&&!db.blocks.some(b=>(b.owner===id&&b.target===p.id)||(b.target===id&&b.owner===p.id))&&norm(p.name+' '+p.handle).includes(norm(term.replace(/^@/,'')))).slice(offset,offset+25)
}
export async function followsFor(id){
  if(!demo)return ask(table('follows').select('*'))
  return localFollows().filter(f=>[f.follower,f.followed].includes(id))
}
export async function changeFollow(id,target,op){
  if(!demo){
    if(op==='follow') await ask(table('follows').insert({followed:target}))
    else if(op==='accept') await ask(table('follows').update({accepted:true}).eq('follower',target).eq('followed',id).select().single())
    else if(op==='reject') await ask(table('follows').delete().eq('follower',target).eq('followed',id))
    else if(op==='unfollow') await ask(table('follows').delete().eq('follower',id).eq('followed',target))
  }else{
    const current=localFollows()
    const outgoing=f=>f.follower===id&&f.followed===target
    const incoming=f=>f.follower===target&&f.followed===id
    let next=current
    if(op==='follow'&&!current.some(outgoing))next=[...current,{follower:id,followed:target,accepted:true,created_at:new Date().toISOString()}]
    if(op==='accept')next=current.map(f=>incoming(f)?{...f,accepted:true}:f)
    if(op==='reject')next=current.filter(f=>!incoming(f))
    if(op==='unfollow')next=current.filter(f=>!outgoing(f))
    save(demoKey,next)
  }
  window.dispatchEvent(new Event('prime-social-change'))
  if (!demo && ['follow','accept'].includes(op)) pushCall('notify').catch(()=>{})
}
export async function socialCounts(profile){
  if(!demo)return ask(sb.rpc('prime_follow_counts',{profile}))
  const rows=localFollows().filter(f=>f.accepted)
  return {followers:rows.filter(f=>f.followed===profile).length,following:rows.filter(f=>f.follower===profile).length}
}
export async function visibleProfiles(ids){
  if(!ids.length)return []
  if(!demo)return ask(table('profiles').select('*').in('id',[...new Set(ids)].slice(0,100)))
  return sample().profiles.filter(p=>ids.includes(p.id))
}
const savedKey=id=>'prime-demo-saved.'+id
export async function savedFor(id){
 if(!demo)return (await ask(table('saved_posts').select('post_id'))).map(x=>x.post_id)
 return read(savedKey(id),[])
}
export async function toggleSaved(id,post,yes){
 if(!demo){
  if(yes) await ask(table('saved_posts').insert({post_id:post}))
  else await ask(table('saved_posts').delete().eq('post_id',post))
 }else save(savedKey(id),yes?[...new Set([...read(savedKey(id),[]),post])]:read(savedKey(id),[]).filter(x=>x!==post))
 window.dispatchEvent(new Event('prime-social-change'))
}
export async function profileData(id,profileID,limit=24){
 if(!demo){
  const [profile,posts,counts]=await Promise.all([
   ask(table('profiles').select('*').eq('id',profileID).maybeSingle()),
   ask(table('posts').select('*').eq('author',profileID).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(limit)),
   socialCounts(profileID),
  ])
  return {profile,posts,counts}
 }
 const db=await network(id,'feed','',null,200)
 return {profile:db.profiles.find(p=>p.id===profileID)||null,posts:db.posts.filter(p=>p.author===profileID).slice(0,limit),counts:await socialCounts(profileID)}
}
export async function feedPage(id,{cursor,author,postID,savedIds,followingIds,limit=20}={}){
 if(demo){const d=await network(id,'feed','',null,200,postID);const rows=d.posts.filter(p=>(!author||p.author===author)&&(!savedIds||savedIds.includes(p.id))&&(!followingIds||followingIds.includes(p.author)));let index=cursor?rows.findIndex(p=>p.id===cursor.id)+1:0;return rows.slice(index,index+limit)}
 if(savedIds&&!savedIds.length||followingIds&&!followingIds.length)return []
 let q=table('posts').select('*').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(limit)
 if(author)q=q.eq('author',author)
 if(postID)q=q.eq('id',postID)
 if(savedIds)q=q.in('id',savedIds)
 if(followingIds)q=q.in('author',followingIds)
 if(cursor)q=q.or('created_at.lt.'+cursor.created_at+',and(created_at.eq.'+cursor.created_at+',id.lt.'+cursor.id+')')
 return ask(q)
}
// Post reactions / comment counts are queried on demand for a loaded card, and comment
// bodies only for the selected thread. Never load all comments for the entire feed.
export async function postDetails(id,postID,commentsOpen=false,limit=30){
 if(demo){const db=sample(),likes=db.likes.filter(x=>x.post_id===postID),comments=db.comments.filter(x=>x.post_id===postID);return {liked:likes.some(x=>x.author===id),likes:likes.length,commentCount:comments.length,comments:commentsOpen?comments.slice(0,limit):[]}}
 const [liked,likeCount,commentCount,comments]=await Promise.all([
  ask(table('likes').select('author').eq('post_id',postID).eq('author',id).maybeSingle()),
  table('likes').select('*',{count:'exact',head:true}).eq('post_id',postID),
  table('comments').select('*',{count:'exact',head:true}).eq('post_id',postID),
  commentsOpen?ask(table('comments').select('*').eq('post_id',postID).order('created_at',{ascending:false}).limit(limit)):[]
 ])
 if(likeCount.error)throw likeCount.error
 if(commentCount.error)throw commentCount.error
 return {liked:!!liked,likes:likeCount.count,commentCount:commentCount.count,comments}
}

// Idempotent direct messages: retries reconcile a lost response with the original
// request ID, never report "sent" for a record that the server has not confirmed.
export async function sendMessageOnce(id,{recipient,body,shared,reply_to,client_request_id}){
 const fields={recipient,body,shared,reply_to:reply_to||null,client_request_id}
 if(demo){const previous=sample().messages.find(m=>m.sender===id&&m.client_request_id===client_request_id);if(previous){if(previous.recipient!==recipient||previous.body!==body)throw Error('message_request_collision');return};await mutate(id,'messages','add',fields,null);return}
 const existing=()=>ask(table('messages').select('id,recipient,body,reply_to,shared').eq('sender',id).eq('client_request_id',client_request_id).maybeSingle())
 const canonical=v=>v&&typeof v==='object'?(Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]))):v
 function matching(row){return row&&row.recipient===recipient&&row.body===body&&row.reply_to===(reply_to||null)&&JSON.stringify(canonical(row.shared||null))===JSON.stringify(canonical(shared||null))}
 const old=await existing()
 if(old){if(!matching(old))throw Error('message_request_collision');return}
 try{await ask(table('messages').insert(fields).select('id').single())}
 catch(e){let saved=null;try{saved=await existing()}catch{}if(!matching(saved))throw e}
 window.dispatchEvent(new Event('prime-change'))
 pushCall('notify').catch(()=>{})
}

export async function hashtagPage(id,{topic,cursor,muted=[]}={}){
 const term=topicNormalize(topic)
 if(!term)return []
 if(!demo)return ask(sb.rpc('prime_hashtag_search',{term,before_time:cursor?.created_at||null,before_id:cursor?.id||null,excluded:muted.map(topicNormalize)}))
 const rows=topicFeed((await network(id,'feed','',null,200)).posts,{query:term,muted})
 return rows.slice(cursor?rows.findIndex(p=>p.id===cursor.id)+1:0).slice(0,25)
}
