import { receive } from './store.js'
import { sendMessageOnce } from './socialData.js'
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
  const [q, search] = useState('')
  const sorted = contacts
    .filter((c) => norm(c.name + ' ' + c.handle).includes(norm(q)))
    .map((u) => ({ u, m: db.messages.find((m) => peer(m, id) === u.id) }))
    .sort((a, b) => (Date.parse(b.m?.created_at) || 0) - (Date.parse(a.m?.created_at) || 0))
  return (
    <>
      <Finder placeholder="Buscar conversa ou @usuário" value={q} onChange={search} />
      {!!sorted.length && (
        <div className="card rows inbox">
          {sorted.map(({ u, m }) => {
            const count = countUnread(hub.alerts, u.id)
            return (
              <button
                key={u.id}
                className={'row left ' + (count ? 'unseen' : '')}
                onClick={() => start(u.id)}
              >
                <Avatar p={u} size={52} />
                <span className="grow">
                  <span className="row spread">
                    <b>{u.name}</b>
                    <small>{m && dmTime(m.created_at)}</small>
                  </span>
                  <span className="row spread">
                    <small className="ellipsis">
                      {m
                        ? (m.sender === id ? 'Você · ' : '') + (m.shared ? 'Ficha · ' : '') + m.body
                        : 'Começar conversa'}
                    </small>
                    <Count n={count} />
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}
      {!sorted.length && (
        <Empty icon={LockKeyhole}>
          {contacts.length
            ? 'Nenhuma conversa encontrada.'
            : 'Adicione amigos para trocar mensagens.'}
        </Empty>
      )}
      <button className="secondary" onClick={() => go('people')}>
        <UserRoundPlus />
        Nova mensagem · Encontrar conexões
      </button>
      {demo && (
        <button className="link center" onClick={() => go('profile')}>
          Trocar perfil de teste
        </button>
      )}
    </>
  )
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
  const scroll = useRef(null),
    last = db.messages[0]?.id
  const peerID = user.id
  const pending = hub.alerts.filter((a) => !a.seen && a.actor === peerID && a.kind === 'message')
  const upcoming = hub.events.find((e) => future(e) && (e.guest === peerID || e.author === peerID))
  useEffect(() => {
    const pane = scroll.current
    if (pane) pane.scrollTop = pane.scrollHeight
  }, [last])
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
    if (sendLock.current || (!message.trim() && !plan)) return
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
      hub.refresh()
    }catch(e){fail(reason(e))}finally{sendLock.current=false;setSending(false)}
  }
  const invite = () => go('agenda', { create: true, partner: peerID })
  return (
    <div className="card chatBox">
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
        <Icon label="Compartilhar conversa" icon={Share2} onClick={() => open('share')} />
      </div>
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
      <div className="thread" ref={scroll}>
        {db.messages.length >= limit * 3 && (
          <button className="link" onClick={() => more(limit + 20)}>
            Mais antigas
          </button>
        )}
        {!db.messages.length && (
          <Empty icon={MessageCircle}>
            Mande uma mensagem ou combine o primeiro treino de vocês.
          </Empty>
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
              <div className={'bubble ' + (m.sender === id ? 'mine' : '')}>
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
                <div className="row spread">
                  <small>
                    {localTime(m.created_at)}
                    {m.sender === id &&
                      !demo &&
                      ' · ' + (m.read_at ? 'Lida' : m.delivered_at ? 'Entregue' : 'Enviada')}
                  </small>
                  <div className="row tight">
                    <Icon label="Responder mensagem" icon={Reply} onClick={()=>setReply(m)}/>
                    {m.sender === id ? (
                      <>
                        <Icon
                          label="Compartilhar mensagem"
                          icon={Share2}
                          onClick={() =>
                            overlay('share', { text: m.body, plan: shared, onlyChat: true })
                          }
                        />
                        <Icon
                          label="Excluir mensagem"
                          icon={Trash2}
                          onClick={() => remove('messages', m, 'Excluir mensagem?')}
                        />
                      </>
                    ) : (
                      <Icon
                        label="Denunciar mensagem"
                        icon={Flag}
                        onClick={() => reportUser(m.sender, 'Mensagem ' + m.id)}
                      />
                    )}
                  </div>
                </div>
              </div>
            </React.Fragment>
          )
        })}
      </div>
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
        <input
          placeholder="Mensagem"
          aria-label="Mensagem"
          autoComplete="off"
          maxLength={1500}
          value={message}
          onChange={(e) => {write(e.target.value);try{sessionStorage.setItem(draftKey,e.target.value)}catch{}}}
        />
        <button
          aria-label="Enviar mensagem"
          className="primary"
          disabled={busy || sending || (!message.trim() && !plan)}
        >
          <Send />
        </button>
      </form>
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
          <button className="secondary" onClick={() => go('health')}>
            Dicas de saúde
          </button>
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
