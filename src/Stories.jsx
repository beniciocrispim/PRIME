import { Studio, TrackAudio, compressPhoto } from './Studio.jsx'
import { Choice } from './Choice.jsx'
import React, { useState, useEffect, useRef } from 'react'
import {
  Plus,
  ImagePlus,
  ChevronRight,
  ChevronLeft,
  Heart,
  Check,
  Share2,
  Trash2,
  Flag,
  ArrowRight,
  BookmarkPlus,
  UsersRound,
  MessageCircle,
  Send,
  Copy,
  Download,
  MessageSquare,
  Globe,
  CalendarPlus,
  X,
  Pause,
  Play,
  Dumbbell,
  Camera,
  ExternalLink,
  Clipboard,
  UserRoundPlus,
} from 'lucide-react'
import { useApp, Head, Avatar, Icon, Modal, MapPic, Finder, Empty, Brand, download } from './ui.jsx'
import { demo, mutate, reason, storyByID } from './store.js'
import { isLive, packed, localTime } from './circle.js'
import { norm, cleanPlan, total, unit, target, dateLabel } from './core.js'
export function shareText(plan, text = '') {
  if (!plan) return text
  return [
    text,
    plan.name,
    ...plan.items.map((x, i) =>
      [
        String(i + 1) + '. ' + x.name + (x.variant ? ' · ' + x.variant : ''),
        x.sets.map((s) => target(s) + (s.note ? ' (' + s.note + ')' : '')).join(' / ') +
          ' ' +
          unit(x) +
          ' · ' +
          x.rest +
          ' s de descanso',
        x.cue,
      ]
        .filter(Boolean)
        .join('\n'),
    ),
  ]
    .filter(Boolean)
    .join('\n\n')
}
export function Outside({ text, title = 'PRIME' }) {
  const { notify } = useApp(),
    [manual, toggle] = useState(false)
  async function send() {
    try {
      await navigator.share({ title, text })
    } catch (err) {
      if (err.name !== 'AbortError') toggle(true)
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      notify('Copiado')
    } catch {
      toggle(true)
    }
  }
  return (
    <>
      <div className="wrap outside">
        <button className="soft" onClick={copy}>
          <Copy />
          Copiar
        </button>
        {typeof navigator.share === 'function' && (
          <button className="soft" onClick={send}>
            <ExternalLink />
            Outros apps
          </button>
        )}
        <button
          className="soft"
          onClick={() => download('PRIME-compartilhar.txt', text, 'text/plain;charset=utf-8')}
        >
          <Download />
          Texto
        </button>
      </div>
      {manual && (
        <label>
          Selecione e copie o texto
          <textarea readOnly value={text} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  )
}
export function ShareSheet({ plan, text = '', close, onlyChat = false }) {
  const { hub, go, show, id, notify } = useApp()
  const [q, find] = useState(''),
    [busy, wait] = useState(false),
    [selected, pick] = useState(''),
    [body, write] = useState(text)
  const list = hub.peers.filter((t) => norm(t.name + ' ' + t.handle).includes(norm(q)))
  const clean = cleanPlan(plan)
  const t = selected && hub.person(selected)
  if (!demo && !hub.permissions?.social_ok)
    return (
      <Modal title="Compartilhar" onClose={close}>
        <small>
          Compartilhe sua ficha por outro aplicativo. A exportação inclui apenas o texto escolhido e as instruções da ficha.
        </small>
        <Outside text={shareText(clean, text)} />
      </Modal>
    )
  const send = async () => {
    if (!t || (!body.trim() && !clean)) return
    wait(true)
    try {
      await mutate(id, 'messages', 'add', {
        recipient: t.id,
        body: body.trim() || 'Olha esta ficha de treino!',
        shared: packed(clean),
      })
      close()
      go('chat', { peerID: t.id })
      notify('Enviado para ' + t.name.split(' ')[0])
    } catch (e) {
      notify(reason(e))
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title={selected ? 'Enviar no chat' : 'Compartilhar'} onClose={close}>
      {clean && (
        <>
          <div className="shared row">
            <span className="thumb">
              <MapPic x={clean.items[0]} />
            </span>
            <div>
              <b>{clean.name}</b>
              <small>
                {clean.items.length} exerc. · {total(clean)} séries
              </small>
            </div>
          </div>
          <small>Inclui as observações da ficha. Suas cargas e seu histórico ficam privados.</small>
        </>
      )}
      {t ? (
        <>
          <button className="row left" onClick={() => pick('')}>
            <Avatar p={t} />
            <b className="grow">{t.name}</b>
            <span className="lime">Trocar</span>
          </button>
          <textarea
            aria-label="Sua mensagem"
            placeholder="Escreva uma mensagem"
            value={body}
            maxLength={1500}
            onChange={(e) => write(e.target.value)}
          />
          <button className="primary" disabled={busy || (!clean && !body.trim())} onClick={send}>
            <Send />
            Enviar mensagem
          </button>
        </>
      ) : (
        <>
          {text.includes('/#') && (
            <small>O link exige login e mantém as permissões de quem já pode ver o conteúdo.</small>
          )}
          {text && <div className="prose quote">{text}</div>}
          {!onlyChat && (
            <div className="shareWays">
              <button onClick={() => show('createStory', { plan: clean, text })}>
                <span>
                  <Camera />
                </span>
                Story
              </button>
              <button onClick={() => go('social', { share: clean, text })}>
                <span>
                  <UsersRound />
                </span>
                Feed
              </button>
              {clean && (
                <button onClick={() => go('agenda', { plan: plan, create: true })}>
                  <span>
                    <CalendarPlus />
                  </span>
                  Convidar
                </button>
              )}
            </div>
          )}
          <h3>Enviar no chat</h3>
          {hub.peers.length > 4 && <Finder placeholder="Buscar amigo" value={q} onChange={find} />}
          <div className="sharePeople">
            {list.map((u) => (
              <button key={u.id} className="row left" onClick={() => pick(u.id)}>
                <Avatar p={u} />
                <span className="grow">
                  {u.name}
                  <small>@{u.handle}</small>
                </span>
                <Send className="lime" />
              </button>
            ))}
          </div>
          {!list.length && (
            <button className="secondary" onClick={() => go('social', { tab: 'people' })}>
              Encontrar amigos
            </button>
          )}
          {!onlyChat && <Outside text={shareText(clean, text)} />}
        </>
      )}
    </Modal>
  )
}
export function ShareConversation({ messages, user, partner, close }) {
  const [ids, pick] = useState([]),
    [review, set] = useState(false)
  const list = messages.filter((m) => m.sender === user.id)
  const text = list
    .filter((m) => ids.includes(m.id))
    .reverse()
    .map((m) => m.body)
    .join('\n\n')
  return (
    <Modal title="Compartilhar conversa" onClose={close}>
      <small>
        Escolha suas mensagens da conversa com {partner?.name}. Só o texto escolhido será incluído.
        As respostas da outra pessoa ficam privadas.
      </small>
      {!review ? (
        <>
          <div className="sharePeople">
            {list.map((m) => (
              <label key={m.id} className="row checkMsg">
                <input
                  type="checkbox"
                  checked={ids.includes(m.id)}
                  onChange={() =>
                    pick(ids.includes(m.id) ? ids.filter((i) => i !== m.id) : [...ids, m.id])
                  }
                />
                <span>
                  {m.body}
                  <small>
                    {dateLabel(m.created_at)} · {localTime(m.created_at)}
                  </small>
                </span>
              </label>
            ))}
          </div>
          {!list.length && (
            <Empty icon={MessageCircle}>Você ainda não enviou mensagens nesta conversa.</Empty>
          )}
          <button className="primary" onClick={() => set(true)} disabled={!ids.length}>
            Revisar seleção ({ids.length})
          </button>
        </>
      ) : (
        <>
          <div className="quote prose">{text}</div>
          <Outside text={text} />
          <button className="link" onClick={() => set(false)}>
            Alterar seleção
          </button>
        </>
      )}
    </Modal>
  )
}
export const compress = compressPhoto
const themes = ['Lima', 'Violeta', 'Azul', 'Coral', 'Ouro']
function StoryArt({ story, compact = false }) {
  const plan = cleanPlan(story.shared)
  return (
    <div
      className={
        'storyArt tone' +
        story.theme +
        (compact ? ' compact' : '') +
        (story.image ? ' pictured' : '')
      }
    >
      {story.image ? (
        <img alt="Foto do story" src={story.image} />
      ) : plan ? (
        <MapPic x={plan.items[0]} />
      ) : (
        <div className="slashes">
          <Brand />
        </div>
      )}
      <div className="storyCaption">
        <div className={'storyWords ' + (story.body.length > 130 ? 'long' : '')}>{story.body}</div>
        {plan && (
          <div className="storyPlan row">
            <Dumbbell />
            <div className="grow">
              <b>{plan.name}</b>
              <small>
                {plan.items.length} exerc. · {total(plan)} séries
              </small>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
export function StoryEditor({ plan, text = '', close, inline = false, onPublished }) {
  const { id, p, notify, plans, hub, go } = useApp()
  const [viewer, audience] = useState('')
  const [theme, color] = useState(0),
    [body, write] = useState(text.slice(0, 320)),
    [image, photo] = useState(''),
    [music,setMusic] = useState(''),
    [studio,setStudio] = useState(''),
    [busy, wait] = useState(false),
    [chosen, select] = useState(plan ? 'attached' : '')
  const shared = chosen === 'attached' ? plan : plans.find((t) => t.id === chosen)
  const story = {
    viewer: viewer || null,
    image,
    soundtrack: music || null,
    theme,
    body: body.trim() || (shared ? 'Treino do dia' : 'Meu treino'),
    shared: shared || null,
  }
  async function publish() {
    wait(true)
    try {
      await mutate(id, 'stories', 'add', { ...story, shared: packed(shared) })
      ;(onPublished||close)()
      notify('Story publicado para amigos por 24 horas')
    } catch (e) {
      notify(reason(e))
    } finally {
      wait(false)
    }
  }
  if(!demo&&!hub.permissions?.social_ok&&inline)return <><Head title="Story para amigos" back={close}/><p>O compartilhamento da rede exige acesso verificado.</p><button className="primary" onClick={close}>Escolher outra audiência</button></>
  if(!demo&&!hub.permissions?.social_ok)return <Modal title="Criar story" onClose={close}><p>O compartilhamento da rede exige acesso verificado. Você pode criar sua foto ou vídeo e salvar privadamente.</p><button className="primary" onClick={()=>{close();go('gallery',{create:true,kind:'story'})}}>Criar story privado</button></Modal>
  if(studio)return <Studio story initialTab={studio} initialImage={image} initialMusic={music} onClose={()=>setStudio('')} onSave={v=>{photo(v.image);setMusic(v.music)}}/>
  const Frame=inline?React.Fragment:Modal
  const frameProps=inline?{}:{title:"Criar story para amigos",onClose:close}
  return (
    <Frame {...frameProps}>
      {inline&&<Head title="Story para amigos" kicker="Rede de amigos" back={busy?false:close}/>}
      <StoryArt story={story} compact />
      <div className="row spread">
        <div className="row colors">
          {themes.map((label, i) => (
            <button
              key={i}
              className={'tone' + i}
              aria-label={label}
              aria-pressed={theme === i}
              onClick={() => color(i)}
            >
              {theme === i && <Check />}
            </button>
          ))}
        </div>
        <button type="button" className="soft row" onClick={()=>setStudio('photo')}><ImagePlus/> Estúdio</button>
      </div>
      {music && <TrackAudio id={music} />}
      {image && <button type="button" className="link" onClick={()=>{photo('');setMusic('')}}>Remover edição</button>}
      <textarea
        aria-label="Texto do story"
        placeholder="O que rolou no treino?"
        maxLength={320}
        value={body}
        onChange={(e) => write(e.target.value)}
      />
      <Choice aria-label="Ficha do story" value={chosen} onChange={(e) => select(e.target.value)}>
        <option value="">Sem ficha</option>
        {plan && <option value="attached">{plan.name}</option>}
        {plans.map((t) => (
          <option value={t.id} key={t.id}>
            {t.name}
          </option>
        ))}
      </Choice>
      <Choice
        aria-label="Público do story"
        value={viewer}
        onChange={(e) => audience(e.target.value)}
      >
        <option value="">Todos os amigos</option>
        {hub.peers.map((u) => (
          <option key={u.id} value={u.id}>
            Só {u.name}
          </option>
        ))}
      </Choice>
      <small>
        Só amigos · Visível por 24 horas. {shared ? 'Inclui as notas da ficha, sem cargas. ' : ''}
        Evite mostrar localização e horários.
      </small>
      <button
        className="primary"
        disabled={busy || (!image && !body.trim() && !shared && !music)}
        onClick={publish}
      >
        <Send />
        Publicar story
      </button>

    </Frame>
  )
}
export function StoryRail({ hideCreate = false } = {}) {
  const app = useApp()
  const { p, hub, show, data } = useApp()
  const list = [...new Set(hub.stories.map((s) => s.author))].sort((a, b) =>
    a === p.id ? -1 : b === p.id ? 1 : 0,
  )
  if (!demo && !app.hub.permissions?.social_ok) return null
  return (
    <div className="storyRail">
      {!hideCreate && <button className="storyUser" onClick={() => show('createStory')}>
        <span className="newStory">
          <Plus />
        </span>
        <small>Criar story</small>
      </button>}
      {list.map((k) => {
        const u = hub.person(k),
          items = hub.stories.filter((s) => s.author === k),
          first = items.find((s) => !data.seenStories?.includes(s.id))
        if (!u) return null
        return (
          <button
            className="storyUser"
            key={k}
            aria-label={'Ver stories de ' + u.name}
            onClick={() => show('story', { author: k, first: first?.id || items.at(-1).id })}
          >
            <span className={'storyRing tone' + items[0].theme + (first ? '' : ' watched')}>
              <Avatar p={u} size={52} />
            </span>
            <small>{k === p.id ? 'Meu story' : u.name.split(' ')[0]}</small>
          </button>
        )
      })}
      {list.length < 2 && (
        <button className="storyUser" onClick={() => app.go('people')}>
          <span className="newStory socialPlus">
            <UserRoundPlus />
          </span>
          <small>Amigos</small>
        </button>
      )}
    </div>
  )
}
export function Viewer({ author, first, close }) {
  const { hub, p, id, patch, data, go, notify } = useApp(),
    u = hub.person(author)
  const [items] = useState(() => {const list=[...new Set(hub.stories.map(s=>s.author))];const at=list.indexOf(author);const order=at>=0?[...list.slice(at),...list.slice(0,at)]:list;return order.flatMap(u=>hub.stories.filter(s=>s.author===u).reverse())})
  const [i, set] = useState(
      Math.max(
        0,
        items.findIndex((s) => s.id === first),
      ),
    ),
    [row, load] = useState(null),
    [progress, percent] = useState(0),
    [pause, stop] = useState(false),
    [mode, panel] = useState(''),
    [text, write] = useState(''),
    [busy, wait] = useState(false)
  const item = items[i],
    currentAuthor=item?.author||author,
    currentUser=hub.person(currentAuthor)||u,
    touch = useRef(0),
    plan = cleanPlan(row?.shared)
  function nav(d) {
    if (!items[i + d]) return close()
    stop(false)
    panel('')
    write('')
    load(null)
    percent(0)
    set(i + d)
  }
  useEffect(() => {
    let active = true
    if (!item) {
      close()
      return
    }
    storyByID(item.id, id)
      .then((s) => {
        if (active) {
          load(s)
          patch({
            seenStories: [s.id, ...(data.seenStories || []).filter((x) => x !== s.id)].slice(
              0,
              200,
            ),
          })
        }
      })
      .catch(() => {
        if (active) {
          notify('Story indisponível')
          close()
        }
      })
    return () => {
      active = false
    }
  }, [i])
  useEffect(() => {
    if (!row) return
    let ticks = progress
    const interval = setInterval(
      () => {
        if (!isLive(row)) {
          close()
          return
        }
        if (pause || mode || document.hidden) return
        ticks += 1
        if (ticks >= 100) nav(1)
        else percent(ticks)
      },
      row.body.length > 120 ? 190 : 110,
    )
    return () => clearInterval(interval)
  }, [i, pause, mode, row])
  async function send() {
    wait(true)
    try {
      if (mode === 'delete') {
        await mutate(id, 'stories', 'del', null, { id: row.id })
        notify('Story excluído')
      } else if (mode === 'report') {
        await mutate(id, 'reports', 'add', {
          target: currentAuthor,
          reason: 'Story ' + row.id + ' · ' + text.trim(),
        })
        notify('Denúncia registrada')
      } else {
        await mutate(id, 'messages', 'add', {
          recipient: currentAuthor,
          body: 'Sobre seu story · ' + text.trim(),
        })
        notify('Resposta enviada no chat')
      }
      close()
    } catch (e) {
      notify(reason(e))
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title={currentUser?.name || 'Story'} onClose={close}>
      {row ? (
        <div className="story-view-live">
          <div className="storyBars">
            {items.map((x, k) => (
              <span key={x.id}>
                <i style={{ width: (i === k ? progress : i > k ? 100 : 0) + '%' }} />
              </span>
            ))}
          </div>
          <div
            className="storyDisplay"
            tabIndex={0}
            aria-label="Visualização do story"
            onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();nav(-1)}else if(e.key==='ArrowRight'){e.preventDefault();nav(1)}else if(e.key===' '){e.preventDefault();stop(v=>!v)}}}
            onPointerDown={e=>{if(!e.target.closest('button'))stop(true)}}
            onPointerUp={e=>{if(!e.target.closest('button'))stop(false)}}
            onPointerCancel={()=>stop(false)}
            onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              const d = e.changedTouches[0].clientX - touch.current
              if (Math.abs(d) > 60) nav(d < 0 ? 1 : -1)
            }}
          >
            <StoryArt story={row} />
            <div className="storyOverlay row spread">
              <button className="story-view-author" onClick={()=>{close();go(currentAuthor===id?'profile':'socialprofile',{profileID:currentAuthor})}}><Avatar p={currentUser} size={30}/><span><b>{currentUser?.name||'Story'}</b><small>{dateLabel(row.created_at)} · {localTime(row.created_at)}</small></span></button>
              <Icon
                icon={pause ? Play : Pause}
                label={pause ? 'Continuar story' : 'Pausar story'}
                onClick={() => stop(!pause)}
              />
            </div>
            <button
              aria-label="Story anterior"
              className="storyPrev"
              disabled={!i}
              onClick={() => nav(-1)}
            >
              <ChevronLeft />
            </button>
            <button aria-label="Próximo story" className="storyNext" onClick={() => nav(1)}>
              <ChevronRight />
            </button>
          </div>
          {row.soundtrack && <TrackAudio key={row.id} id={row.soundtrack}/> }
          {mode ? (
            <div className="stack smallgap">
              {mode === 'delete' ? (
                <b>Excluir o story agora?</b>
              ) : (
                <textarea
                  placeholder={mode === 'report' ? 'Motivo da denúncia' : 'Responder no chat'}
                  autoFocus
                  maxLength={500}
                  value={text}
                  onChange={(e) => write(e.target.value)}
                />
              )}
              <div className="row even">
                <button
                  className="secondary"
                  onClick={() => {
                    panel('')
                    write('')
                  }}
                >
                  Voltar
                </button>
                <button
                  className="primary"
                  disabled={busy || (mode !== 'delete' && !text.trim())}
                  onClick={send}
                >
                  {mode === 'delete' ? 'Excluir' : 'Enviar'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="row">
                {currentAuthor === id ? (
                  <button className="secondary grow" onClick={() => panel('delete')}>
                    <Trash2 />
                    Excluir story
                  </button>
                ) : (
                  <>
                    <button className="primary grow" onClick={() => panel('answer')}>
                      <MessageCircle />
                      Responder
                    </button>
                    <Icon
                      icon={CalendarPlus}
                      label="Convidar para treinar"
                      onClick={() => go('agenda', { partner: currentAuthor, create: true })}
                    />
                    <Icon icon={Flag} label="Denunciar story" onClick={() => panel('report')} />
                  </>
                )}
              </div>
              {plan && (
                <button className="secondary" onClick={() => go('editor', { plan })}>
                  <BookmarkPlus />
                  Personalizar ficha
                </button>
              )}
            </>
          )}
        </div>
      ) : (
        <small>Carregando story…</small>
      )}
    </Modal>
  )
}

