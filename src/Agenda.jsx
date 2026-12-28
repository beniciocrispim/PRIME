import { TimePicker } from './TimePicker.jsx'
import { Choice } from './Choice.jsx'
import { Consent } from './Community.jsx'
import { demo } from './store.js'
import React, { useState, useRef } from 'react'
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  CalendarPlus,
  CalendarDays,
  CalendarCheck,
  ArrowRight,
  MapPin,
  Clock3,
  Check,
  UserPlus,
  UsersRound,
  MessageCircle,
  CalendarClock,
  Play,
  X,
  ArrowDownToLine,
  PenLine,
  Trash2,
  Repeat2,
  Dumbbell,
} from 'lucide-react'
import { useApp, Avatar, Head, Icon, Modal, Segments, Empty, MapPic, download } from './ui.jsx'
import { mutate, reason } from './store.js'
import { uid, cleanPlan, keyDay, dateAt, days, dayIndex, dateLabel } from './core.js'
import {
  agendaSort,
  localTime,
  eventNames,
  startOf,
  endOf,
  collision,
  calendarFile,
  googleCalendarUrl,
  packed,
  future,
  routine,
} from './circle.js'
import { Schedule } from './Home.jsx'
const other = (e, id) => (e.author === id ? e.guest : e.author)
const friendlyDate = (t) =>
  keyDay(t) === keyDay(Date.now())
    ? 'Hoje'
    : keyDay(t) === keyDay(dateAt(1))
      ? 'Amanhã'
      : dateLabel(t)
function NewEvent({ partner, plan, entry, day, onClose, onSave }) {
  const { hub, id, plans, data, notify, p } = useApp()
  const suggested = new Date(Math.ceil((Date.now() + 1800000) / 1800000) * 1800000)
  const initial = entry?.starts_at || suggested
  const [date, setDate] = useState(
    entry ? keyDay(initial) : day && day > keyDay(Date.now()) ? day : keyDay(initial),
  )
  const [time, setTime] = useState(
    entry ? localTime(initial) : day && day > keyDay(Date.now()) ? '18:00' : localTime(initial),
  )
  const [guest, choose] = useState(entry?.guest || partner || ''),
    [place, setPlace] = useState(entry?.place || ''),
    [minutes, len] = useState(entry?.minutes || 60)
  const [gym, unit] = useState(entry?.gym_id || null)
  const [title, titleSet] = useState(entry?.title || plan?.name || '')
  const [selected, select] = useState(
    entry?.plan ? 'old' : plan && !plans.some((t) => t.id === plan.id) ? 'extra' : plan?.id || '',
  )
  const [busy, wait] = useState(false),
    [error, fail] = useState('')
  const [acceptConflict,setAcceptConflict]=useState(false)
  const submitting=useRef(false)
  const chosen =
    selected === 'extra'
      ? cleanPlan(plan)
      : selected === 'old'
        ? cleanPlan(entry.plan)
        : plans.find((y) => y.id === selected)
  const stamp = Date.parse(date + 'T' + time)
  const draft = {
    title: title.trim() || chosen?.name || (guest ? 'Treino em dupla' : 'Meu treino'),
    minutes: +minutes,
    place: place.trim(),
    starts_at: isFinite(stamp) ? new Date(stamp).toISOString() : '',
  }
  const conflict = collision(hub.events, { ...draft, id: entry?.id })
  async function submit(e) {
    e.preventDefault()
    if(submitting.current)return
    if(!Number.isInteger(+minutes)||+minutes<5||+minutes>360)return fail('Use uma duração de 5 a 360 minutos.')
    if(conflict&&!acceptConflict)return fail('Confirme o conflito de horário antes de salvar.')
    if (
      !draft.starts_at ||
      stamp <= Date.now() ||
      keyDay(stamp) !== date ||
      localTime(stamp) !== time
    )
      return fail('Escolha uma data e uma hora futuras válidas.')
    if (guest && !hub.peers.some((u) => u.id === guest))
      return fail('Escolha um amigo da sua lista.')
    submitting.current=true;wait(true)
    try {
      const payload = { ...draft, gym_id: gym, plan: packed(chosen) }
      if (!entry) payload.guest = guest || null
      const item = await mutate(
        id,
        'events',
        entry ? 'update' : 'add',
        payload,
        entry
          ? { id: entry.id, ...(entry.updated_at ? { updated_at: entry.updated_at } : {}) }
          : {},
      )
      notify(guest ? (entry?'Convite atualizado':'Convite enviado') : 'Horário salvo')
      onSave(item)
    } catch (err) {
      fail(reason(err))
    } finally {
      wait(false);submitting.current=false
    }
  }
  return (
    <Modal title={entry ? 'Alterar horário' : 'Marcar treino'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>
          Com quem?
          <Choice
            aria-label="Parceiro de treino"
            disabled={!!entry}
            value={guest}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Só eu</option>
            {hub.peers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · @{t.handle}
              </option>
            ))}
          </Choice>
        </label>
        {!hub.peers.length && (
          <small>
            {demo || hub.permissions?.social_ok
              ? 'Adicione amigos na Comunidade para marcar treinos em dupla.'
              : 'Você pode organizar seus próprios horários na agenda.'}
          </small>
        )}
        <div className="dateInputs">
          <label>
            Data
            <input
              type="date"
              required
              min={keyDay(Date.now())}
              max={keyDay(dateAt(729))}
              value={date}
              onChange={(e) => {setDate(e.target.value);setAcceptConflict(false)}}
            />
          </label>
          <label>
            Horário
            <TimePicker value={time} onChange={v=>{setTime(v);setAcceptConflict(false)}} />
          </label>
        </div>
        <label>
          Duração em minutos
          <input
            type="number"
            min={5}
            max={360}
            required
            inputMode="numeric"
            value={minutes}
            onChange={(e) => {len(e.target.value);setAcceptConflict(false)}}
          />
        </label>
        <label>
          Ficha
          <Choice value={selected} onChange={(e) => select(e.target.value)}>
            <option value="">Sem ficha</option>
            {plan && !plans.some((t) => t.id === plan.id) && (
              <option value="extra">{plan.name}</option>
            )}
            {entry?.plan && <option value="old">Manter a ficha atual</option>}
            {plans.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Choice>
        </label>
        <label>
          Nome do treino
          <input
            placeholder={chosen?.name || (guest ? 'Treino em dupla' : 'Meu treino')}
            maxLength={75}
            value={title}
            onChange={(e) => titleSet(e.target.value)}
          />
        </label>
        {data.unitName && (
          <button
            type="button"
            className="soft"
            onClick={() => {
              unit(data.unitId)
              setPlace(data.unitName.slice(0, 90))
            }}
          >
            Usar {data.unitName}
          </button>
        )}
        <label>
          Local (opcional)
          <input
            placeholder="Nome da academia ou ponto de encontro"
            maxLength={90}
            value={place}
            onChange={(e) => {
              unit(null)
              setPlace(e.target.value)
            }}
          />
        </label>
        {data.gym && (
          <button
            type="button"
            className="link"
            onClick={() => {
              unit(null)
              setPlace(data.gym)
            }}
          >
            <MapPin />
            Usar {data.gym}
          </button>
        )}
        {conflict && (
          <div className="attention stack">
            <p>Nesse horário você já tem {conflict.title}.</p>
            <label className="prime-check"><input type="checkbox" checked={acceptConflict} onChange={e=>setAcceptConflict(e.target.checked)}/><span>Confirmo salvar os dois horários.</span></label>
          </div>
        )}
        <small>
          {guest
            ? 'Só vocês dois verão os dados deste convite. A ficha inclui as notas, sem as cargas.'
            : 'Este compromisso fica na sua agenda privada.'}{' '}
          {entry && guest
            ? 'Ao alterar o convite, a outra pessoa precisará confirmar de novo.'
            : ''}
        </small>
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {guest ? <UserPlus /> : <CalendarCheck />}
          {guest ? 'Enviar convite' : 'Salvar horário'}
        </button>
        {!guest && draft.starts_at && stamp>Date.now() && +minutes>=5 && +minutes<=360 && googleCalendarUrl(draft) && <a className="secondary googleCalendarButton" href={googleCalendarUrl(draft)} target="_blank" rel="noopener noreferrer"><CalendarDays/>Abrir no Google Agenda</a>}
        {!guest&&<small>O Google Agenda abre preenchido em outra aba. Confirme o evento lá; mudanças no PRIME não são sincronizadas automaticamente.</small>}
      </form>
    </Modal>
  )
}
function Meeting({ e, edit, close }) {
  const { hub, go, id, confirm, notify, start, show,data,patch } = useApp()
  const peer = hub.person(other(e, id)),
    mine = e.author === id,
    isFuture = startOf(e) > Date.now(),
    cancelled = e.status === 'cancelled',
    repeat = e.status === 'routine'
  const [busy, wait] = useState(false)
  const [occurrence,setOccurrence]=useState(false),[newTime,setNewTime]=useState(localTime(e.starts_at))
  const updateOccurrence=(value)=>{
    patch({routineExceptions:{...(data.routineExceptions||{}),[keyDay(e.starts_at)]:value}})
    hub.refresh()
    notify(value.cancelled?'Ocorrência removida':'Só este dia foi alterado')
    close()
  }
  const plan = repeat ? e.plan : cleanPlan(e.plan)
  const conflict = collision(hub.events, e)
  const setStatus = async (status) => {
    wait(true)
    try {
      await mutate(
        id,
        'events',
        status === 'remove' ? 'del' : 'update',
        { status },
        { id: e.id, ...(e.updated_at ? { updated_at: e.updated_at } : {}) },
      )
      notify(status === 'remove' ? 'Horário excluído' : eventNames[status])
      close()
    } catch (err) {
      notify('A agenda pode ter mudado. Atualize e confira o convite.')
      hub.refresh()
      close()
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title={e.title} onClose={close}>
      <span className="pill self">{eventNames[e.status]}</span>
      <div className="row">
        <CalendarClock className="lime" />
        <div>
          <b>
            {dateLabel(e.starts_at, true)} · {localTime(e.starts_at)} até {localTime(endOf(e))}
          </b>
          <small>{e.minutes} min · Hora local do aparelho</small>
        </div>
      </div>
      {!demo && e.guest && (
        <button
          className="link"
          onClick={() => {
            close()
            show('share', { text: 'Convite privado · ' + location.origin + '/#agenda/' + e.id })
          }}
        >
          Compartilhar link do convite
        </button>
      )}
      {!demo && e.guest && <Consent event={e} />}
      {e.place && (
        <div className="row">
          <MapPin />
          {e.place}
        </div>
      )}
      {peer && (
        <button className="row left" onClick={() => go('chat', { peerID: peer.id })}>
          <Avatar p={peer} />
          <span className="grow">
            {peer.name}
            <small>{mine ? 'Pessoa convidada' : 'Te convidou'}</small>
          </span>
          <MessageCircle className="lime" />
        </button>
      )}
      {plan && (
        <button
          className="shared row left"
          onClick={() => go('editor', { plan: { ...plan, id: '' } })}
        >
          <span className="thumb">
            <MapPic x={plan.items[0]} />
          </span>
          <span className="grow">
            {plan.name}
            <small>Ver e personalizar a ficha</small>
          </span>
          <ChevronRight />
        </button>
      )}
      {!cancelled && isFuture && conflict && (
        <p className="attention">Há outro treino nesse horário · {conflict.title}</p>
      )}
      {!mine && isFuture && !cancelled && (
        <div className="row even">
          {e.status !== 'declined' && (
            <button className="secondary" disabled={busy} onClick={() => setStatus('declined')}>
              <X />
              Recusar
            </button>
          )}
          {e.status !== 'accepted' && (
            <button className="primary" disabled={busy} onClick={() => setStatus('accepted')}>
              <Check />
              Aceitar
            </button>
          )}
        </div>
      )}
      {future(e) && e.status !== 'pending' && (
        <>
          {plan && (
            <button
              className="primary"
              onClick={() => {
                close()
                start({ ...plan, id: plan.id || e.id, eventId: repeat ? undefined : e.id })
              }}
            >
              <Play />
              Iniciar treino
            </button>
          )}
          <a className="secondary googleCalendarButton" href={googleCalendarUrl(e)} target="_blank" rel="noopener noreferrer"><CalendarDays/>Adicionar ao Google Agenda</a>
          <button
            className="secondary"
            onClick={() =>
              download('treino-prime.ics', calendarFile(e), 'text/calendar;charset=utf-8')
            }
          >
            <ArrowDownToLine />
            Salvar no calendário
          </button>
          <small>
            Arquivo de calendário com aviso de 15 minutos. Importe no calendário do aparelho.
            Mudanças posteriores precisam de nova importação.
          </small>
        </>
      )}
      {repeat ? (
        <div className="stack">
          <b>Horário recorrente</b>
          {occurrence?<>
            <TimePicker label="Novo horário neste dia" value={newTime} onChange={setNewTime}/>
            <small>Não modifica o horário das outras semanas.</small>
            <button className="primary" disabled={Date.parse(keyDay(e.starts_at)+'T'+newTime)<=Date.now()} onClick={()=>updateOccurrence({time:newTime})}>Salvar apenas este dia</button>
            <button className="link" onClick={()=>setOccurrence(false)}>Voltar</button>
          </>:<>
            <button className="secondary" onClick={()=>setOccurrence(true)}><PenLine/> Alterar somente este dia</button>
            <button className="secondary" onClick={() => edit('week')}><Repeat2/> Alterar toda a rotina semanal</button>
            <button className="link danger" onClick={()=>confirm('Remover só este dia?', 'O horário das outras semanas continua igual.',()=>updateOccurrence({cancelled:true}),'Remover este dia')}><Trash2/> Remover ocorrência</button>
          </>}
        </div>
      ) : (
        mine &&
        !cancelled && (
          <>
            <button className="secondary" disabled={busy} onClick={() => edit(e)}>
              <PenLine />
              Reagendar
            </button>
            <button
              className="link danger"
              disabled={busy}
              onClick={() =>
                confirm(
                  e.guest ? 'Cancelar o convite?' : 'Excluir horário?',
                  e.guest
                    ? 'A outra pessoa receberá um aviso.'
                    : 'Esta marcação sairá da sua agenda.',
                  () => setStatus(e.guest ? 'cancelled' : 'remove'),
                  'Confirmar',
                )
              }
            >
              <Trash2 />
              {e.guest ? 'Cancelar treino' : 'Excluir horário'}
            </button>
          </>
        )
      )}
    </Modal>
  )
}
export function AgendaLine({ e, onOpen }) {
  const { hub, id } = useApp()
  const peer = hub.person(other(e, id))
  return (
    <button className="calendarRow row left" onClick={onOpen}>
      <div className="dateTile">
        <b>{localTime(e.starts_at)}</b>
        <small>{friendlyDate(e.starts_at)}</small>
      </div>
      <div className="grow">
        <b>{e.title}</b>
        <small>
          {peer ? peer.name.split(' ')[0] + ' · ' : ''}
          {e.status === 'pending' && id === e.guest ? 'Responder convite' : eventNames[e.status]}
        </small>
      </div>
      {peer ? <Avatar p={peer} size={34} /> : <CalendarDays className="muted" />}
      <ChevronRight className="muted" />
    </button>
  )
}
export function NextMeeting() {
  const { hub, go, id } = useApp()
  const next = hub.events.find((e) => future(e))
  return (
    <section className="nextMeet">
      <div className="row spread">
        <h2>Na agenda</h2>
        <button className="link" onClick={() => go('agenda', { create: true })}>
          <Plus />
          Marcar
        </button>
      </div>
      {next ? (
        <AgendaLine e={next} onOpen={() => go('agenda', { selected: next.id })} />
      ) : (
        <button className="calendarRow row left" onClick={() => go('agenda', { create: true })}>
          <span className="squareTag">
            <UsersRound />
          </span>
          <div className="grow">
            <b>Vamos treinar juntos?</b>
            <small>Convide alguém ou reserve um horário.</small>
          </div>
          <ChevronRight />
        </button>
      )}
    </section>
  )
}
export function Agenda({ create = false, selected = '', partner = '', plan = null }) {
  const { hub, id, go, data, plans } = useApp()
  const [mode, change] = useState(create ? 'form' : selected ? 'details' : ''),
    [current, set] = useState(selected),
    [filter, tab] = useState('future'),
    [day, pick] = useState(''),
    [offset, week] = useState(0),
    [editing, edit] = useState(null),
    [prefill, fill] = useState({ partner, plan })
  const start = dateAt(7 * offset - dayIndex(Date.now()))
  const records = hub.events
    .filter((e) => e.status !== 'routine')
    .concat(routine(data, plans, id, start, 7))
    .sort(agendaSort)
  const all =
    filter === 'future'
      ? hub.events.filter((e) => future(e))
      : filter === 'pending'
        ? hub.events.filter(
            (e) => e.guest === id && e.status === 'pending' && startOf(e) > Date.now(),
          )
        : hub.events.filter((e) => !future(e)).reverse()
  const list = day ? records.filter((e) => keyDay(e.starts_at) === day) : all
  const focus = hub.events.find((e) => e.id === current) || records.find((e) => e.id === current)
  const open = (e) => {
    set(e.id)
    change('details')
    hub.mark(hub.alerts.filter((t) => t.subject === e.id))
  }
  const close = () => {
    change('')
    edit(null)
    fill({})
  }
  return (
    <div className="stack slim">
      <Head
        title="Agenda"
        kicker="Seus horários"
        action={
          <button className="primary" onClick={() => change('form')}>
            <Plus />
            Marcar
          </button>
        }
      />
      <div className="card agendaWeek stack">
        <div className="row spread">
          <Icon
            icon={ChevronLeft}
            label="Semana anterior"
            onClick={() => {
              week(offset - 1)
              pick('')
            }}
          />
          <button
            onClick={() => {
              week(0)
              pick('')
            }}
          >
            {dateLabel(start)} a {dateLabel(dateAt(6, start), true)}
          </button>
          <Icon
            icon={ChevronRight}
            label="Próxima semana"
            onClick={() => {
              week(offset + 1)
              pick('')
            }}
          />
        </div>
        <div className="week">
          {days.map((d, i) => {
            const v = dateAt(i, start),
              k = keyDay(v)
            return (
              <button
                key={i}
                className={k === keyDay(Date.now()) ? 'today' : ''}
                aria-current={k===keyDay(Date.now())?'date':undefined}
                aria-pressed={day === k}
                onClick={() => pick(day === k ? '' : k)}
              >
                <small>{d}</small>
                <b>{v.getDate()}</b>
                <i
                  className={
                    records.some(
                      (e) =>
                        keyDay(e.starts_at) === k && !['cancelled', 'declined'].includes(e.status),
                    )
                      ? 'dot'
                      : ''
                  }
                />
              </button>
            )
          })}
        </div>
        <button className="link" onClick={() => change('week')}>
          <Repeat2 />
          {data.rotation?.enabled?'Editar sequência ABC':'Definir horários fixos da semana'}
        </button>
      </div>
      <Segments
        options={[
          ['future', 'Próximos'],
          ['pending', 'Convites' + (hub.pending ? ' (' + hub.pending + ')' : '')],
          ['old', 'Anteriores'],
        ]}
        value={day ? '' : filter}
        onChange={(k) => {
          pick('')
          tab(k)
        }}
      />
      {day && (
        <div className="row spread">
          <h2>{dateLabel(day + 'T12:00')}</h2>
          <button className="link" onClick={() => pick('')}>
            Ver todos
          </button>
        </div>
      )}
      {hub.error && (
        <button className="link" onClick={hub.refresh}>
          Atualizar agenda
        </button>
      )}
      {list.map((e) => (
        <AgendaLine key={e.id} e={e} onOpen={() => open(e)} />
      ))}
      {!list.length && (
        <Empty icon={CalendarClock}>
          {hub.loaded ? 'Nenhum horário nessa seleção.' : 'Carregando agenda…'}
        </Empty>
      )}
      <div className="card stack">
        <h2>Treine com alguém</h2>
        <div className="friendStrip">
          {hub.peers.map((u) => (
            <button
              key={u.id}
              onClick={() => {
                fill({ partner: u.id })
                change('form')
              }}
            >
              <Avatar p={u} size={52} />
              <small>{u.name.split(' ')[0]}</small>
            </button>
          ))}
          <button onClick={() => go('social', { tab: 'people' })}>
            <span className="circlePlus">
              <UserPlus />
            </span>
            <small>Amigos</small>
          </button>
        </div>
      </div>
      {mode === 'week' && (
        <Schedule onClose={close} day={day ? dayIndex(day + 'T12:00') : dayIndex(Date.now())} />
      )}
      {mode === 'form' && (
        <NewEvent
          {...prefill}
          entry={editing}
          day={day}
          onClose={close}
          onSave={(e) => {
            close()
            tab('future')
            pick('')
            set(e.id)
            hub.refresh()
          }}
        />
      )}
      {mode === 'details' && focus && (
        <Meeting
          e={focus}
          close={close}
          edit={(e) => {
            if (e === 'week') return change('week')
            edit(e)
            change('form')
          }}
        />
      )}
      {mode === 'details' && hub.loaded && !focus && (
        <Modal title="Treino indisponível" onClose={close}>
          <p>Este convite saiu da agenda.</p>
        </Modal>
      )}
    </div>
  )
}

