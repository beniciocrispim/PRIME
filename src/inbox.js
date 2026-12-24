import { norm } from './core.js'
import { countUnread } from './circle.js'
export function inboxRows(contacts = [], messages = [], alerts = [], viewer, query='', mode='all') {
  const needle=norm(query.trim()).replace(/^@/,'')
  const lastBy=new Map()
  const allowed=new Set(contacts.map(c=>c.id))
  for(const m of messages){
    const user=m.sender===viewer?m.recipient:m.recipient===viewer?m.sender:null
    if(!allowed.has(user))continue
    const last=lastBy.get(user)
    if(!last||Date.parse(m.created_at)>Date.parse(last.created_at))lastBy.set(user,m)
  }
  return [...new Map(contacts.map(u=>[u.id,u])).values()].map(u=>({u,m:lastBy.get(u.id),count:countUnread(alerts,u.id)}))
    .filter(({u,m,count})=>(!needle||norm([u.name,u.handle,m?.body].filter(Boolean).join(' ')).includes(needle))&&(mode==='all'||(mode==='unread'?count>0:mode==='messages'?!!m:!m)))
    .sort((a,b)=>(Date.parse(b.m?.created_at)||0)-(Date.parse(a.m?.created_at)||0)||b.count-a.count||String(a.u.name).localeCompare(String(b.u.name),'pt-BR'))
}
