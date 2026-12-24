import { Choice } from './Choice.jsx'
import { StoryRail } from './Stories.jsx'
import { Studio, TrackAudio } from './Studio.jsx'
import { Share2, CalendarPlus, HeartPulse, UserPlus as UserAdd } from 'lucide-react'
import { Inbox, Thread } from './Chat.jsx'
import { HealthLine } from './Health.jsx'
import React, { useState, useRef, useEffect } from 'react'
import {
  UsersRound,
  UserPlus,
  UserMinus,
  RefreshCw,
  ChevronRight,
  Heart,
  MessageCircle,
  Send,
  Check,
  Trash2,
  Flag,
  Ban,
  MapPin,
  Dumbbell,
  BookmarkPlus,
  LockKeyhole,
  X,
  ChevronLeft,
  Ellipsis,
  ImagePlus,
  Music2,
} from 'lucide-react'
import {
  useApp,
  Modal,
  Head,
  Segments,
  Icon,
  Empty,
  Avatar,
  Finder,
  MapPic,
  ExerciseRow,
} from './ui.jsx'
import { dateLabel, cleanPlan, total } from './core.js'
import { network, peer, mutate, sb, demo, reason } from './store.js'
const when = (d) =>
  dateLabel(d) +
  ' · ' +
  new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
function Person({ p, onClick, sub, children }) {
  return (
    <div className="row person">
      <button className="row left grow" disabled={!p || !onClick} onClick={onClick}>
        <Avatar p={p} />
        <span className="grow">
          <b>{p?.name || 'Perfil reservado'}</b>
          <small>{sub || (p && '@' + p.handle)}</small>
        </span>
      </button>
      {children}
    </div>
  )
}
export function Social({ share, text, tab: initial, peerID = '', postID = '', initialQuery = '' }) {
  const {
    p,
    notify,
    confirm,
    go,
    patch,
    data,
    root,
    plans,
    hub,
    page,
    show: overlay,
    pop,
  } = useApp()
  const [tab, select] = useState(page === 'chat' ? 'chat' : initial || 'feed'),
    [db, load] = useState(null),
    [busy, setBusy] = useState(false),
    [query, search] = useState(initialQuery),
    [chat, open] = useState(peerID),
    [profile, view] = useState(''),
    [modal, setModal] = useState(''),
    [report, reportFor] = useState(null),
    [why, explain] = useState(''),
    [expanded, expand] = useState(postID),
    [comment, reply] = useState(''),
    [post, compose] = useState(text || ''),
    [plan, pick] = useState(share || null),
    [preview, inspect] = useState(null),
    [audience, choose] = useState('friends'),
    [limit, more] = useState(20),
    [refresh, force] = useState(0),
    [error, fail] = useState('')
  const [image, photo] = useState(''),
    [music,setMusic] = useState(''),
    [studio,setStudio] = useState(''),
    [filter, setFilter] = useState('all')
  const [visible,toggleComposer]=useState(!!(share||text))
  const composer = useRef(null),
    lock = useRef(false)
  const id = p.id
  const reload = () => force((x) => x + 1)
  const person = (u) => db?.profiles.find((x) => x.id === u)
  const link = (u) => db?.links.find((x) => peer(x, id) === u)
  const friend = (u) => !!link(u)?.accepted
  const who = person(profile)
  const contacts =
    db?.links
      .filter((l) => l.accepted)
      .map((l) => person(peer(l, id)))
      .filter(Boolean) || []
  const invitations = db?.links.filter((l) => !l.accepted && l.recipient === id) || []
  useEffect(() => {
    let live = true
    const t = setTimeout(
      () => {
        network(id, tab, query, chat, limit, postID)
          .then((d) => {
            if (live) {
              load(d)
              fail('')
            }
          })
          .catch((e) => {
            if (live) {
              fail(reason(e))
              load(null)
            }
          })
      },
      query ? 250 : 0,
    )
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [tab, query, chat, limit, refresh])
  useEffect(() => {
    const focus = () => {
      if (!document.hidden) reload()
    }
    window.addEventListener('focus', focus)
    window.addEventListener('storage', focus)
    let channel
    if (tab === 'chat' && sb)
      channel = sb
        .channel('dm-' + id)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'prime_messages',
            filter: 'recipient=eq.' + id,
          },
          reload,
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'prime_messages', filter: 'sender=eq.' + id },
          reload,
        )
        .subscribe()
    const t = setInterval(focus, tab === 'chat' ? 10000 : 60000)
    return () => {
      clearInterval(t)
      if (channel) sb.removeChannel(channel)
      window.removeEventListener('focus', focus)
      window.removeEventListener('storage', focus)
    }
  }, [tab, id])
  async function action(table, op, fields, where, success) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await mutate(id, table, op, fields, where)
      success?.()
      reload()
    } catch (e) {
      notify(reason(e))
      reload()
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function switchTab(t, u = '') {
    if (t === 'chat' && page !== 'chat') {
      go('chat', { peerID: u })
      return
    }
    if (t !== 'chat' && (page === 'chat' || postID)) {
      root('social', { tab: t })
      return
    }
    if (t === 'people' && tab !== 'people')
      hub.mark(hub.alerts.filter((a) => ['invite', 'friend'].includes(a.kind)))
    view('')
    setModal('')
    select(t)
    search('')
    more(20)
    open(u)

    load(null)
    window.scrollTo(0, 0)
  }
  const show = (u) => (u === id ? go('profile') : view(u))
  function send() {
    const cleaned = plan ? cleanPlan(plan) : null
    if (plan && (!cleaned || new Blob([JSON.stringify(cleaned)]).size > 29000))
      return notify('Essa ficha é grande demais para publicar. Faça uma cópia menor.')
    if (!post.trim() && !plan && !image && !music) return
    action(
      'posts',
      'add',
      {
        image,
        soundtrack: music || null,
        body: post.trim() || (plan ? 'Minha ficha de treino' : 'Meu treino'),
        shared: cleaned,
        audience,
      },
      null,
      () => {
        toggleComposer(false)
        compose('')
        photo('')
        setMusic('')
        pick(null)
        notify('Publicado')
      },
    )
  }
  function remove(table, row, title = 'Excluir?', cb) {
    confirm(title, 'Esta ação remove o registro para todos os envolvidos.', () =>
      action(table, 'del', null, { id: row.id }, cb),
    )
  }
  function reportUser(target, context) {
    view('')
    explain('')
    reportFor({ target, context })
  }
  function connect(u) {
    const l = link(u)
    if (u === id) return null
    if (!l)
      return (
        person(u)?.listed && (
          <button
            disabled={busy}
            className="soft"
            onClick={() =>
              action('links', 'add', { recipient: u }, null, () => notify('Convite enviado'))
            }
          >
            <UserPlus />
            Adicionar
          </button>
        )
      )
    if (l.accepted)
      return (
        <button className="soft" onClick={() => switchTab('chat', u)}>
          <MessageCircle />
          Chat
        </button>
      )
    if (l.sender === id)
      return (
        <button className="soft" onClick={() => remove('links', l, 'Cancelar o convite?')}>
          Cancelar
        </button>
      )
    return (
      <div className="wrap">
        <button
          className="soft"
          onClick={() =>
            action('links', 'update', { accepted: true }, { id: l.id }, () =>
              notify('Convite aceito'),
            )
          }
        >
          <Check />
          Aceitar
        </button>
        <Icon label="Recusar" icon={X} onClick={() => remove('links', l, 'Recusar o convite?')} />
      </div>
    )
  }
  function peopleRows(list) {
    return list.map((u) => (
      <Person
        key={u.id}
        p={u}
        onClick={() => show(u.id)}
        sub={'@' + u.handle + (u.gym ? ' · ' + u.gym : '')}
      >
        {connect(u.id)}
      </Person>
    ))
  }
  function card(a) {
    const liked = db.likes.some((l) => l.post_id === a.id && l.author === id),
      likes = db.likes.filter((l) => l.post_id === a.id),
      comments = db.comments.filter((c) => c.post_id === a.id).reverse()
    const shared = a.shared && cleanPlan(a.shared)
    return (
      <article key={a.id} className="card stack">
        <Person
          p={person(a.author)}
          onClick={() => show(a.author)}
          sub={when(a.created_at) + ' · ' + (a.audience === 'friends' ? 'Amigos' : 'Comunidade')}
        >
          {a.author === id ? (
            <Icon
              icon={Trash2}
              label="Excluir publicação"
              onClick={() => remove('posts', a, 'Excluir publicação?')}
            />
          ) : (
            <Icon
              icon={Flag}
              label="Denunciar publicação"
              onClick={() => reportUser(a.author, 'Publicação ' + a.id)}
            />
          )}
        </Person>
        <div className="prose">{a.body}</div>
        {a.image && <img className="postPic" src={a.image} alt="Foto da publicação" />}
        {a.unavailable && <small>Foto indisponível</small>}
        {!demo && (
          <button
            className="link"
            onClick={() =>
              overlay('share', {
                text: 'Publicação no PRIME · ' + location.origin + '/#post/' + a.id,
              })
            }
          >
            Compartilhar link com acesso restrito
          </button>
        )}
        {shared && (
          <button className="row shared left" onClick={() => inspect(shared)}>
            <span className="thumb">
              <MapPic x={shared.items[0]} />
            </span>
            <div className="grow">
              <b>{shared.name}</b>
              <small>
                {shared.items.length} {shared.items.length === 1 ? 'exercício' : 'exercícios'} ·{' '}
                {total(shared)} {total(shared) === 1 ? 'série' : 'séries'}
              </small>
            </div>
            <BookmarkPlus className="lime" />
          </button>
        )}
        {a.soundtrack && <TrackAudio id={a.soundtrack} />}
        <div className="row feedReactions">
          <button
            disabled={busy}
            className={'soft ' + (liked ? 'liked' : '')}
            aria-pressed={liked}
            aria-label="Curtir"
            onClick={() =>
              action(
                'likes',
                liked ? 'del' : 'add',
                { post_id: a.id },
                { post_id: a.id, author: id },
              )
            }
          >
            <Heart fill={liked ? 'currentColor' : 'none'} />
            {likes.length}
          </button>
          <button
            className="soft"
            onClick={() => {
              expand(expanded === a.id ? '' : a.id)
              reply('')
            }}
          >
            <MessageCircle />
            {comments.length} comentários
          </button>
          {a.author === id && (
            <Icon
              label="Compartilhar publicação"
              icon={Share2}
              onClick={() => overlay('share', { text: a.body, plan: shared })}
            />
          )}
          {friend(a.author) && (
            <Icon
              label="Conversar"
              icon={MessageCircle}
              onClick={() => go('chat', { peerID: a.author })}
            />
          )}
        </div>
        {expanded === a.id && (
          <>
            {comments.map((c) => (
              <div className="reply row" key={c.id}>
                <div className="grow">
                  <button
                    className="link"
                    disabled={!person(c.author)}
                    onClick={() => show(c.author)}
                  >
                    {person(c.author)?.name || 'Perfil reservado'}
                  </button>
                  <div className="prose">{c.body}</div>
                </div>
                {(c.author === id || a.author === id) && (
                  <Icon
                    icon={Trash2}
                    label="Excluir comentário"
                    onClick={() => remove('comments', c, 'Excluir comentário?')}
                  />
                )}
                {c.author !== id && (
                  <Icon
                    label="Denunciar comentário"
                    icon={Flag}
                    onClick={() => reportUser(c.author, 'Comentário ' + c.id)}
                  />
                )}
              </div>
            ))}
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                if (comment.trim())
                  action('comments', 'add', { post_id: a.id, body: comment.trim() }, null, () =>
                    reply(''),
                  )
              }}
            >
              <input
                placeholder="Comentar"
                maxLength={450}
                aria-label="Comentário"
                value={comment}
                onChange={(e) => reply(e.target.value)}
              />
              <button
                disabled={busy || !comment.trim()}
                className="primary"
                aria-label="Enviar comentário"
              >
                <Send />
              </button>
            </form>
          </>
        )}
      </article>
    )
  }
  return (
    <div className={'slim stack ' + (chat ? 'inChat' : '')}>
      {!chat && (
        <Head
          title={tab === 'chat' ? 'Chat' : postID ? 'Publicação' : tab==='people'?'Pessoas':'Feed'}
          back={!!postID}
          kicker={
            tab === 'chat'
              ? hub.chats
                ? hub.chats + ' por ler'
                : 'Mensagens privadas'
              : ''
          }
          action={
            tab === 'chat' ? (
              <Icon
                label="Encontrar amigos"
                icon={UserAdd}
                onClick={() => go('social', { tab: 'people' })}
              />
            ) : (
              <Icon
                label="Atualizar"
                icon={RefreshCw}
                onClick={() => {
                  reload()
                  hub.refresh()
                }}
              />
            )
          }
        />
      )}
      {tab === 'feed' && !postID && <StoryRail/>}
      {tab !== 'chat' && !postID && <div className="row spread feedTools">
        {tab==='feed'?<button className="link" onClick={()=>toggleComposer(!visible)}>{visible?'Fechar':'Escrever post'}</button>:<button className="link" onClick={()=>switchTab('feed')}>Feed</button>}
        <button className="link" onClick={()=>switchTab('people')}>Pessoas{invitations.length?' ('+invitations.length+')':''}</button>
        <button className="link" onClick={()=>setModal('explore')}>Explorar</button>
      </div>}
      {modal==='explore'&&<Modal title="Explorar" onClose={()=>setModal('')}><div className="createList">
       <button onClick={()=>go('clubs')}>Grupos, desafios e academias</button>
       <button onClick={()=>go('protected')}>Conquistas</button>
       <button onClick={()=>go('health')}>Saúde</button>
       <button onClick={()=>go('diary')}>Meu diário</button>
      </div></Modal>}
      {error && (
        <div className="card stack">
          <p>{error}</p>
          <button className="secondary" onClick={reload}>
            Tentar de novo
          </button>
        </div>
      )}
      {tab === 'feed' && (
        <>
          {visible&&!postID && (
            <div className="card stack feed-composer">
              <div className="row">
                <Avatar p={p} />
                <textarea
                  ref={composer}
                  maxLength={1000}
                  placeholder="Como foi o treino?"
                  aria-label="Publicação"
                  value={post}
                  onChange={(e) => compose(e.target.value)}
                />
              </div>
              {image && <img className="postPic" alt="Prévia da publicação" src={image}/>}
              {music && <TrackAudio id={music}/>}
              <div className="row composer-actions">
                <button type="button" className="soft" onClick={()=>setStudio('photo')}><ImagePlus/> {image?'Editar':'Foto e figurinhas'}</button>
                <button type="button" className="soft" onClick={()=>setStudio('music')}><Music2/> Música</button>
                {(image||music)&&<Icon icon={X} label="Remover edição" onClick={()=>{photo('');setMusic('')}}/>}
              </div>
              {studio && <Studio initialTab={studio} initialImage={image} initialMusic={music} onClose={()=>setStudio('')} onSave={v=>{photo(v.image);setMusic(v.music)}}/>}
              {plan && (
                <>
                  <div className="row spread">
                    <b>{plan.name}</b>
                    <Icon icon={X} label="Remover ficha" onClick={() => pick(null)} />
                  </div>
                  <small>
                    A ficha inclui instruções e observações. Cargas e histórico ficam de fora.
                  </small>
                </>
              )}
              <div className="wrap">
                <Icon label="Anexar ficha" icon={Dumbbell} onClick={() => setModal('plans')} />
                <Choice
                  className="grow"
                  aria-label="Visibilidade"
                  value={audience}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="friends">Amigos</option>
                  {p.listed && <option value="members">Comunidade</option>}
                </Choice>
                <button
                  className="primary"
                  disabled={busy || (!post.trim() && !plan && !image && !music)}
                  onClick={send}
                >
                  Publicar
                </button>
              </div>
            </div>
          )}
          {!postID && (
            <Segments
              value={filter}
              onChange={setFilter}
              options={[
                ['all', 'Tudo'],
                ['friends', 'Amigos'],
                ['members', 'Comunidade'],
              ]}
            />
          )}
          {!db && !error && <small>Carregando publicações…</small>}
          {db?.posts
            .filter(
              (t) =>
                filter === 'all' ||
                (filter === 'members'
                  ? t.audience === 'members'
                  : friend(t.author) || id === t.author),
            )
            .map(card)}
          {!!db?.posts.length &&
            !db.posts.some(
              (t) =>
                filter === 'all' ||
                (filter === 'members'
                  ? t.audience === 'members'
                  : friend(t.author) || id === t.author),
            ) && <Empty>Nenhuma publicação neste filtro.</Empty>}
          {db && !db.posts.length && (
            <Empty icon={UsersRound}>
              Seu feed está vazio. Encontre pessoas ou publique seu primeiro treino.
            </Empty>
          )}
          {db?.posts.length >= limit && (
            <button className="secondary" onClick={() => more(limit + 20)}>
              Ver mais
            </button>
          )}
        </>
      )}
      {tab === 'people' && (
        <>
          {!p.listed && (
            <div className="card stack">
              <b>Seu perfil está reservado</b>
              <small>
                Você pode convidar pessoas. Ative a busca no perfil para receber convites.
              </small>
              <button className="link" onClick={() => go('profile')}>
                Editar perfil
              </button>
            </div>
          )}
          {invitations.length > 0 && (
            <div className="card stack">
              <h2>Convites recebidos</h2>
              {peopleRows(invitations.map((l) => person(l.sender)).filter(Boolean))}
            </div>
          )}
          <Finder value={query} onChange={search} placeholder="Nome, usuário, academia ou cidade" />
          {(data.gym || data.city) && (
            <div className="wrap">
              {data.gym && (
                <button
                  className="soft"
                  onClick={() => search(query === data.gym ? '' : data.gym)}
                  aria-pressed={query === data.gym}
                >
                  <Dumbbell />
                  Minha academia
                </button>
              )}
              {data.city && (
                <button
                  className="soft"
                  onClick={() => search(query === data.city ? '' : data.city)}
                  aria-pressed={query === data.city}
                >
                  <MapPin />
                  Minha cidade
                </button>
              )}
            </div>
          )}
          {db && (
            <div className="card stack">
              <h2>Encontrar pessoas</h2>
              {peopleRows(db.people.filter((u) => !link(u.id) || query))}
              {!db.people.some((u) => !link(u.id) || query) && (
                <small>Nenhum outro perfil encontrado.</small>
              )}
            </div>
          )}
          {db && (
            <div className="card stack">
              <h2>Amigos · {contacts.length}</h2>
              {peopleRows(contacts)}
            </div>
          )}
          {db?.links.some((l) => !l.accepted && l.sender === id) && (
            <div className="card stack">
              <h2>Convites enviados</h2>
              {peopleRows(
                db.links
                  .filter((l) => !l.accepted && l.sender === id)
                  .map((l) => person(l.recipient))
                  .filter(Boolean),
              )}
            </div>
          )}
          {db?.blocks.length > 0 && (
            <div className="card stack">
              <h2>Bloqueados</h2>
              {db.blocks.map((x, i) => (
                <div className="row spread" key={x.target}>
                  <small>{data.blockedNames?.[x.target] || 'Perfil ' + (i + 1)}</small>
                  <button
                    className="soft"
                    onClick={() => action('blocks', 'del', null, { target: x.target })}
                  >
                    Desbloquear
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {tab === 'chat' && db && !chat && (
        <Inbox db={db} contacts={contacts} start={(u) => switchTab('chat', u)} />
      )}
      {chat &&
        db &&
        (friend(chat) && person(chat) ? (
          <Thread
            key={chat}
            user={person(chat)}
            {...{ db, action, remove, reportUser, busy, limit, more, show, inspect }}
            back={() => switchTab('chat')}
          />
        ) : (
          <>
            <Empty>Vocês precisam ser amigos para conversar.</Empty>
            <button className="secondary" onClick={() => switchTab('chat')}>
              Voltar ao chat
            </button>
          </>
        ))}
      {!db && !error && <small>Atualizando…</small>}
      {modal === 'plans' && (
        <Modal title="Anexar ficha" onClose={() => setModal('')}>
          {plans.map((t) => (
            <button
              className="secondary"
              key={t.id}
              onClick={() => {
                pick(t)
                setModal('')
              }}
            >
              {t.name}
            </button>
          ))}
        </Modal>
      )}
      {who && (
        <Modal title="Perfil" onClose={() => view('')}>
          <div className="profileIntro">
            <Avatar p={who} size={82} />
            <h2>{who.name}</h2>
            <small>@{who.handle}</small>
          </div>
          <p>{who.bio}</p>
          <small>{who.interests}</small>
          {who.achievement && <b>{who.achievement}</b>}
          {!demo && (
            <button
              className="secondary"
              onClick={() =>
                action(
                  'mutes',
                  hub.mutes?.some((m) => m.target === who.id) ? 'del' : 'add',
                  { target: who.id },
                  { target: who.id },
                  () => {
                    view('')
                    hub.refresh()
                    notify('Preferência atualizada')
                  },
                )
              }
            >
              {hub.mutes?.some((m) => m.target === who.id)
                ? 'Voltar a receber avisos'
                : 'Silenciar avisos e posts'}
            </button>
          )}
          {(who.gym || who.city) && (
            <span className="row">
              <MapPin />
              {[who.gym, who.city].filter(Boolean).join(' · ')}
            </span>
          )}
          {connect(who.id)}
          {friend(who.id) && (
            <button
              className="primary"
              onClick={() => go('agenda', { create: true, partner: who.id })}
            >
              <CalendarPlus />
              Marcar treino
            </button>
          )}
          {friend(who.id) && (
            <button
              className="secondary"
              onClick={() => {
                view('')
                remove('links', link(who.id), 'Desfazer amizade?')
              }}
            >
              <UserMinus />
              Desfazer amizade
            </button>
          )}
          <button className="secondary" onClick={() => reportUser(who.id, 'Perfil')}>
            <Flag />
            Denunciar
          </button>
          <button
            className="link danger"
            onClick={() => {
              view('')
              confirm(
                'Bloquear ' + who.name + '?',
                'A amizade será desfeita e o chat ficará indisponível.',
                () =>
                  action('blocks', 'add', { target: who.id }, null, () => {
                    patch({ blockedNames: { ...data.blockedNames, [who.id]: who.name } })
                    switchTab('people')
                  }),
                'Bloquear',
              )
            }}
          >
            <Ban />
            Bloquear
          </button>
        </Modal>
      )}
      {report && (
        <Modal title="Denunciar" onClose={() => reportFor(null)}>
          <small>
            {demo
              ? 'Teste local. Nenhuma denúncia sai do navegador.'
              : 'A denúncia será enviada à administração do PRIME.'}
          </small>
          <textarea
            maxLength={500}
            placeholder="O que aconteceu?"
            value={why}
            onChange={(e) => explain(e.target.value)}
          />
          <button
            className="primary"
            disabled={busy || why.trim().length < 4}
            onClick={() =>
              action(
                'reports',
                'add',
                { target: report.target, reason: report.context + ' · ' + why.trim() },
                null,
                () => {
                  reportFor(null)
                  notify('Denúncia registrada')
                },
              )
            }
          >
            Registrar denúncia
          </button>
        </Modal>
      )}
      {preview && (
        <Modal title={preview.name} onClose={() => inspect(null)}>
          <small>Ficha de outro usuário. Revise as instruções antes de treinar.</small>
          <button
            className="primary"
            onClick={() => {
              inspect(null)
              go('editor', { plan: preview })
            }}
          >
            Personalizar e salvar
          </button>
          <div className="rows">
            {preview.items.map((x, i) => (
              <ExerciseRow key={i} x={x} onClick={() => go('editor', { plan: preview })} />
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
