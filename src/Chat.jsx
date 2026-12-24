import { receive } from './store.js'
import { sendMessageOnce } from './socialData.js'
import { inboxRows } from './inbox.js'
import './dm.css'
import React, { useState, useEffect, useRef } from 'react'
import {
  CalendarPlus,
  ChevronRight,
  Check,
  ChevronLeft,
  Dumbbell,
  Plus,
  Share2,
  Send,
  Trash2,
  Flag,
  X,
  MessageCircle,
  LockKeyhole,
  CalendarDays,
  ArrowUpRight,
  Clock3,
  UsersRound,
  UserRoundPlus,
  Reply,
  Ellipsis,
  Search,
  ArrowDown,
  BookmarkPlus,
} from 'lucide-react'
import { useApp, Icon, Modal, Avatar, Finder, Empty, MapPic } from './ui.jsx'
import { cleanPlan, norm, keyDay, dateLabel, total } from './core.js'
import { countUnread, eventNames, localTime, future, packed } from './circle.js'
import { peer, reason, demo } from './store.js'
import { ShareConversation } from './Stories.jsx'
import { Count } from './Alerts.jsx'
const dmTime = (x) => (keyDay(x) === keyDay(Date.now()) ? localTime(x) : dateLabel(x))
export function Inbox({ db, contacts, start }) {
  const { id, hub, go } = useApp()
  const [q, search] = useState(''),[mode,setMode]=useState('all')
  const sorted=inboxRows(contacts,db.messages,hub.alerts,id,q,mode)
  return <section className="dm-inbox">
      <Finder placeholder="Buscar por nome, @ ou mensagem recente" value={q} onChange={search}/>
      <div role="group" aria-label="Filtrar conversas" className="dm-filters">
        {[['all','Todas'],['messages','Conversas'],['unread','Não lidas'],['contacts','Novas']].map(([value,label])=><button key={value} type="button" aria-pressed={mode===value} onClick={()=>setMode(value)}>{label}</button>)}
      </div>
      <div className="row spread"><h2>Mensagens</h2><button className="link" onClick={()=>go('people')}><UserRoundPlus size={18}/> Nova conversa</button></div>
      {!!sorted.length && <div className="dm-conversation-list">
          {sorted.map(({u,m,count})=><button key={u.id} className={'dm-conversation '+(count?'unseen':'')} onClick={()=>start(u.id)}>
            <Avatar p={u} size={54}/><span className="dm-person-copy"><span className="dm-person-top"><b>{u.name}</b><small>{m&&dmTime(m.created_at)}</small></span>
             <span className="dm-person-sub"><small className="ellipsis">{m?(m.sender===id?'Você: ':'')+(m.shared?'Ficha · ':'')+m.body:'@'+u.handle+' · Começar conversa'}</small><Count n={count}/></span></span>
          </button>)}
      </div>}
      {!sorted.length&&<div className="dm-empty"><MessageCircle size={32}/><h3>{q?'Nenhum resultado':mode==='unread'?'Tudo em dia por aqui':mode==='messages'?'Suas conversas começam aqui':mode==='contacts'?'Nenhuma conexão nova':'Comece uma conversa'}</h3><p>{q?'Tente outro nome ou @. A busca de texto considera apenas mensagens recentes carregadas.':contacts.length?'Escolha uma conexão confirmada e escreva sua primeira mensagem.':'Encontre pessoas e conclua a conexão para trocar mensagens privadas.'}</p><button className="secondary" onClick={()=>q?search(''):contacts.length?setMode('all'):go('people')}>{q?'Limpar busca':contacts.length?'Ver conexões':'Encontrar pessoas'}</button></div>}
      <small>Mensagens privadas só ficam disponíveis entre conexões aprovadas.</small>
      {demo&&<button className="link center" onClick={()=>go('profile')}>Trocar perfil de teste</button>}
    </section>
}
export function Thread({
  user,
  db,
  action,
  remove,
  reportUser,
  busy,
  back,
  limit,
  more,
  show,
  inspect,
}) {
  const { p, id, go, hub, plans, notify, show: overlay } = useApp()
  const draftKey='prime-dm-draft.'+id+'.'+user.id
  const [message, write] = useState(()=>{try{return sessionStorage.getItem(draftKey)||''}catch{return ''}}),
    [replyTo,setReply]=useState(null),[sending,setSending]=useState(false),[sendError,fail]=useState('')
  const requestRef=useRef(null),sendLock=useRef(false)
  const [menu, open] = useState(''),
    [plan, pick] = useState(null)
  const scroll = useRef(null), input=useRef(null), scrollHistory=useRef(null), previousNewest=useRef(null), nearBottom=useRef(true), pendingFocus=useRef(false),
    last = db.messages[0]?.id
  const [searchOpen,setSearchOpen]=useState(false),[term,setTerm]=useState(''),[matchIndex,setMatchIndex]=useState(0),[jump,setJump]=useState(false)
  const matches=term.trim()?db.messages.filter(m=>norm(m.body||'').includes(norm(term.trim()))):[]
  const activeMatch=matches[Math.min(matchIndex,matches.length-1)]?.id
  function toBottom(){const pane=scroll.current;if(pane){pane.scrollTop=pane.scrollHeight;nearBottom.current=true;setJump(false)}}
  const peerID = user.id
  const pending = hub.alerts.filter((a) => !a.seen && a.actor === peerID && a.kind === 'message')
  const upcoming = hub.events.find((e) => future(e) && (e.guest === peerID || e.author === peerID))
  useEffect(() => {
    const pane = scroll.current
    if(!pane)return
    if(scrollHistory.current&&db.messages.length!==scrollHistory.current.count){pane.scrollTop=pane.scrollHeight-scrollHistory.current.height+scrollHistory.current.top;scrollHistory.current=null}
    else if(!previousNewest.current||nearBottom.current||(last!==previousNewest.current&&db.messages[0]?.sender===id))toBottom()
    else if(previousNewest.current!==last)setJump(true)
    previousNewest.current=last
  }, [last,db.messages.length])
  useEffect(()=>{if(!sending&&pendingFocus.current){pendingFocus.current=false;input.current?.focus()}},[sending])
  useEffect(()=>{if(activeMatch){const node=[...scroll.current.querySelectorAll('[data-message-id]')].find(el=>el.dataset.messageId===activeMatch);node?.scrollIntoView({block:'nearest'})}},[activeMatch])
  useEffect(() => {
    const mark = () => {
      if (!document.hidden) {
        hub.mark(pending.filter((a) => db.messages.some((m) => m.id === a.subject)))
        receive(id, db.messages, true).catch(() => {})
      }
    }
    mark()
    document.addEventListener('visibilitychange', mark)
    return () => document.removeEventListener('visibilitychange', mark)
  }, [peerID, last, pending.map((a) => a.id).join()])
  async function send(e) {
    e.preventDefault()
    if (busy || sendLock.current || (!message.trim() && !plan)) return
    let content
    try{content=packed(plan)}catch(e){fail(reason(e));return}
    const payload={recipient:peerID,body:message.trim()||(content?'Olha esta ficha!':''),shared:content,reply_to:replyTo?.id||null}
    const signature=JSON.stringify(payload)
    if(!requestRef.current||requestRef.current.signature!==signature){let saved=null;try{saved=JSON.parse(sessionStorage.getItem(draftKey+'.request'))}catch{};requestRef.current=saved?.signature===signature?saved:{signature,id:crypto.randomUUID()};try{sessionStorage.setItem(draftKey+'.request',JSON.stringify(requestRef.current))}catch{}}
    sendLock.current=true;setSending(true);fail('')
    try{
      await sendMessageOnce(id,{...payload,client_request_id:requestRef.current.id})
      write('');pick(null);setReply(null);requestRef.current=null
      try{sessionStorage.removeItem(draftKey);sessionStorage.removeItem(draftKey+'.request')}catch{}
      // Refresh thread and receipt UI without fabricating a pending/sent row.
      hub.refresh();nearBottom.current=true;pendingFocus.current=true
    }catch(e){fail(reason(e))}finally{sendLock.current=false;setSending(false)}
  }
  const invite = () => go('agenda', { create: true, partner: peerID })
  return (
    <div className="card chatBox dm-thread">
      <div className="row chatTop">
        <Icon label="Conversas" icon={ChevronLeft} onClick={back} />
        <button className="row left grow" onClick={() => show(peerID)}>
          <Avatar p={user} />
          <span className="grow">
            <b>{user.name}</b>
            <small>@{user.handle}</small>
          </span>
        </button>
        <Icon label="Marcar treino" cls="chatMeet" icon={CalendarPlus} onClick={invite} />
        <Icon label="Buscar na conversa" icon={Search} onClick={()=>{setSearchOpen(v=>!v);setTerm('');setMatchIndex(0)}}/>
        <Icon label="Opções da conversa" icon={Ellipsis} onClick={()=>open('actions')}/> 
      </div>
      {searchOpen&&<div className="dm-search"><input aria-label="Buscar nas mensagens carregadas" placeholder="Buscar mensagens" value={term} onChange={e=>{setTerm(e.target.value);setMatchIndex(0)}} autoFocus/><small role="status">{term.trim()?matches.length+" resultado(s)": "Mensagens carregadas"}</small><Icon icon={ChevronLeft} label="Resultado anterior" disabled={matchIndex<=0} onClick={()=>setMatchIndex(i=>i-1)}/><Icon icon={ChevronRight} label="Próximo resultado" disabled={matchIndex>=matches.length-1} onClick={()=>setMatchIndex(i=>i+1)}/><Icon icon={X} label="Fechar busca" onClick={()=>{setSearchOpen(false);setTerm('')}}/></div>}
      {upcoming && (
        <button className="meetBanner row" onClick={() => go('agenda', { selected: upcoming.id })}>
          <CalendarDays />
          <span className="grow">
            {upcoming.guest === id && upcoming.status === 'pending'
              ? 'Responder convite'
              : eventNames[upcoming.status]}{' '}
            · {dateLabel(upcoming.starts_at)} às {localTime(upcoming.starts_at)}
          </span>
          <ChevronRight />
        </button>
      )}
      <div className="thread" ref={scroll} onScroll={e=>{const pane=e.currentTarget;nearBottom.current=pane.scrollHeight-pane.scrollTop-pane.clientHeight<90;if(nearBottom.current)setJump(false)}} aria-label="Histórico da conversa">
        {db.messages.length >= limit * 3 && (
          <button className="link" onClick={() => {scrollHistory.current={height:scroll.current.scrollHeight,top:scroll.current.scrollTop,count:db.messages.length};more(limit+20)}}>
            Mais antigas
          </button>
        )}
        {!db.messages.length && (
          <div className="dm-empty dm-thread-empty"><Avatar p={user} size={72}/><h3>{user.name}</h3><p>@{user.handle}</p><button className="secondary" onClick={()=>show(peerID)}>Ver perfil</button><small>Escreva a primeira mensagem ou combine um treino.</small></div>
        )}
        {[...db.messages].reverse().map((m, i, arr) => {
          const shared = m.shared && cleanPlan(m.shared)
          const link = m.body.match(/#(post|agenda)\/([a-f0-9-]{36})$/i)
          return (
            <React.Fragment key={m.id}>
              {(!i || keyDay(arr[i - 1].created_at) !== keyDay(m.created_at)) && (
                <small className="dayStamp">
                  {keyDay(Date.now()) === keyDay(m.created_at)
                    ? 'Hoje'
                    : dateLabel(m.created_at, true)}
                </small>
              )}
              <div data-message-id={m.id} className={'bubble '+(m.sender===id?'mine':'')+(activeMatch===m.id?' dm-highlight':'')}>
                {m.reply_to&&<div className="dm-quote"><small>Resposta</small><span>{db.messages.find(x=>x.id===m.reply_to)?.body||'Mensagem anterior indisponível'}</span></div>}
                <div className="prose">{m.body}</div>
                {link && (
                  <button
                    className="soft"
                    onClick={() =>
                      link[1] === 'agenda'
                        ? go('agenda', { selected: link[2] })
                        : go('social', { postID: link[2] })
                    }
                  >
                    Abrir no PRIME
                  </button>
                )}
                {shared && !demo && (
                  <button
                    className="soft"
                    onClick={() =>
                      overlay('share', {
                        text: 'Ficha privada da conversa · ' + location.origin + '/#ficha/' + m.id,
                      })
                    }
                  >
                    Compartilhar link privado
                  </button>
                )}
                {shared && (
                  <button className="shared row left" onClick={() => inspect(shared)}>
                    <span className="thumb">
                      <MapPic x={shared.items[0]} />
                    </span>
                    <div className="grow">
                      <b>{shared.name}</b>
                      <small>{total(shared)} séries · Ver ficha</small>
                    </div>
                    <BookmarkPlus />
                  </button>
                )}
                <div className="dm-message-meta">
                  <small>
                    {localTime(m.created_at)}
                    {m.sender === id &&
                      !demo &&
                      ' · ' + (m.read_at ? 'Lida' : m.delivered_at ? 'Entregue' : 'Enviada')}
                  </small>
                  <Icon label="Opções da mensagem" icon={Ellipsis} onClick={()=>open('message:'+m.id)}/>
                </div>
              </div>
            </React.Fragment>
          )
        })}
      </div>
      {jump&&<button className="dm-jump" onClick={toBottom}><ArrowDown size={16}/> Ir às mensagens recentes</button>}
      {plan && (
        <div className="row attach">
          <Dumbbell />
          <b className="grow">{plan.name}</b>
          <Icon label="Remover anexo" icon={X} onClick={() => pick(null)} />
        </div>
      )}
      {replyTo&&<div className="dm-quote row"><span className="grow"><small>Respondendo à mensagem</small><span>{replyTo.body}</span></span><Icon label="Cancelar resposta" icon={X} onClick={()=>setReply(null)}/></div>}
      {sendError&&<p className="danger" role="alert">{sendError} O texto foi mantido para tentar novamente.</p>}
      <form className="row sendLine" onSubmit={send}>
        <Icon icon={Plus} label="Mais opções" onClick={() => open('actions')} />
        <textarea rows={1} ref={input} disabled={sending}
          placeholder="Escreva uma mensagem…"
          aria-label="Mensagem"
          autoComplete="off"
          maxLength={1500}
          value={message}
          onChange={(e) => {write(e.target.value);try{sessionStorage.setItem(draftKey,e.target.value)}catch{}}}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&matchMedia('(pointer:fine)').matches){e.preventDefault();e.currentTarget.form?.requestSubmit()}}}
        />
        <button
          aria-label="Enviar mensagem"
          className="primary"
          disabled={busy || sending || (!message.trim() && !plan)}
        >
          <Send />
        </button>
      </form>
      {menu.startsWith('message:')&&(()=>{const m=db.messages.find(x=>x.id===menu.slice(8));if(!m)return null;const shared=m.shared&&cleanPlan(m.shared);return <Modal title="Mensagem" onClose={()=>open('')}>
        <button className="secondary" onClick={()=>{setReply(m);open('');input.current?.focus()}}><Reply/> Responder</button>
        {m.sender===id?<><button className="secondary" onClick={()=>{open('');overlay('share',{text:m.body,plan:shared,onlyChat:true})}}><Share2/> Compartilhar</button><button className="secondary danger" onClick={()=>{open('');remove('messages',m,'Excluir mensagem?')}}><Trash2/> Excluir mensagem</button></>:<button className="secondary" onClick={()=>{open('');reportUser(m.sender,'Mensagem '+m.id)}}><Flag/> Denunciar mensagem</button>}
        </Modal>})()}
      {menu === 'actions' && (
        <Modal title="Na conversa" onClose={() => open('')}>
          <button className="primary" onClick={invite}>
            <CalendarPlus />
            Marcar treino com {user.name.split(' ')[0]}
          </button>
          <button className="secondary" onClick={() => open('plan')}>
            <Dumbbell />
            Enviar ficha
          </button>
          <button className="secondary" onClick={() => open('share')}>
            <Share2 />
            Compartilhar conversa
          </button>
          <button className="secondary" onClick={()=>show(peerID)}>Ver perfil e opções de segurança</button>
        </Modal>
      )}
      {menu === 'share' && (
        <ShareConversation messages={db.messages} user={p} partner={user} close={() => open('')} />
      )}
      {menu === 'plan' && (
        <Modal title="Enviar ficha" onClose={() => open('')}>
          <small>As notas fazem parte da ficha. Suas cargas ficam de fora.</small>
          {plans.map((t) => (
            <button
              className="secondary"
              key={t.id}
              onClick={() => {
                pick(t)
                open('')
              }}
            >
              {t.name}
            </button>
          ))}
        </Modal>
      )}
    </div>
  )
}
