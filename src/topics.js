// Topics use an explicit preference, not engagement tracking, inferred health data or demographics.
export const topicNormalize = (value='') => String(value).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim().replace(/^#+/,'').replace(/[^\p{L}\p{N}_]/gu,'').slice(0,48)
export const hashtags = text => [...new Set(Array.from(String(text||'').normalize('NFC').matchAll(/(?:^|[^\p{L}\p{N}_])#([\p{L}\p{N}_]{1,48})(?![\p{L}\p{N}_])/gu),m=>topicNormalize(m[1])).filter(Boolean))]
export const topicList = ['peito','costas','pernas','ombros','treino','mobilidade','recuperação','cardio','hábitos']
const chronological=(a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||String(b.id).localeCompare(String(a.id))
export function topicFeed(posts,{interests=[],muted=[],query='',rank=false}={}){
 const selected=new Set(interests.map(topicNormalize)),hidden=new Set(muted.map(topicNormalize)),term=topicNormalize(query)
 return posts.map(post=>({post,tags:hashtags(post.body)})).filter(({tags})=>!tags.some(t=>hidden.has(t))&&(!term||tags.includes(term))).sort((a,b)=>rank&&!term?(Number(b.tags.some(t=>selected.has(t)))-Number(a.tags.some(t=>selected.has(t)))||chronological(a.post,b.post)):chronological(a.post,b.post)).map(x=>x.post)
}
// Limited anonymous preset topic catalog; no user-provided tags or health claims.
export const communityTopics=Object.freeze([
 {id:'treino',label:'Treino'},{id:'peito',label:'Peito'},{id:'costas',label:'Costas'},
 {id:'pernas',label:'Pernas'},{id:'ombros',label:'Ombros'},{id:'cardio',label:'Cardio'},
 {id:'mobilidade',label:'Mobilidade'},{id:'recuperacao',label:'Recuperação'},{id:'habitos',label:'Hábitos'}
])
