import {TrainingLinks} from './Appearance.jsx'
import { TimePicker } from './TimePicker.jsx'
import { Choice } from './Choice.jsx'
import { demo } from './store.js'
import { elapsed } from './core.js'
import { StoryRail } from './Stories.jsx'
import { CommunityStories } from './CommunityChannels.jsx'
import { NextMeeting } from './Agenda.jsx'
import { HealthLine } from './Health.jsx'
import React, { useState } from 'react'
import {
  ArrowRight,
  Play,
  ChevronRight,
  Plus,
  Check,
  CalendarDays,
  Repeat2,
  ChartNoAxesCombined,
  BookOpen,
  Dumbbell,
  Timer,
  Target,
  Coffee,
  ListChecks,
} from 'lucide-react'
import { useApp, Icon, Head, Empty, MapPic, Meta, Modal, ExerciseRow } from './ui.jsx'
import {
  days,
  dateAt,
  keyDay,
  dayIndex,
  num,
  dateLabel,
  worksets,effectiveSets,workVolume,
  weight,
  total,
  complete,
  presets,
} from './core.js'
export function Hero({ p, label, children }) {
  return (
    <section className="hero">
      <div className="heroArt">
        <MapPic x={p.items[0]} />
      </div>
      <div className="heroContent">
        <span className="eyebrow">
          <i />
          {label}
        </span>
        <h2>{p.name}</h2>
        <Meta p={p} />
        {children}
      </div>
    </section>
  )
}
export function Schedule({ day, onClose, initial }) {
  const { data, patch, plans, notify } = useApp()
  const [week, set] = useState(data.week.map((v, i) => (i === day && initial ? initial : plans.some(p=>p.id===v)?v:'')))
  const [times, slots] = useState(data.times || Array(7).fill(''))
  return (
    <Modal title="Minha semana" onClose={onClose}>
      <p>
        A programação se repete toda semana. Defina os horários que quer ver na sua agenda privada.
      </p>
      {days.map((d, i) => (
        <div className="weekSetting" key={d}>
          <b className={day === i ? 'lime' : ''} style={{ width: 42 }}>
            {d}
          </b>
          <Choice
            aria-label={'Ficha de ' + d}
            className="grow"
            value={week[i]}
            onChange={(e) => set(week.map((v, k) => (k === i ? e.target.value : v)))}
          >
            <option value="">Descanso</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Choice>
          <TimePicker label={'Horário de '+d} disabled={!week[i]} allowClear value={week[i]?times[i]:''}
            onChange={value=>slots(times.map((v,k)=>k===i?value:v))}/>
        </div>
      ))}
      <button
        className="primary"
        onClick={() => {
          patch({ week, times: times.map((t, i) => (week[i] ? t : '')) })
          onClose()
          notify('Semana atualizada')
        }}
      >
        <Check /> Salvar semana
      </button>
    </Modal>
  )
}
export function PlanCard({ p, onClick }) {
  return (
    <button className="plan" onClick={onClick}>
      <div className="thumb">
        <MapPic x={p.items[0]} />
      </div>
      <div className="grow">
        <span className="eyebrow">{p.tag || 'Minha ficha'}</span>
        <h3>{p.name}</h3>
        <Meta p={p} />
      </div>
      <ChevronRight />
    </button>
  )
}
export function Home() {
  const { data, plans, p, go, show, start, hub } = useApp()
  const today = dayIndex(Date.now())
  const [day, setDay] = useState(today)
  const [cal, setCal] = useState(false)
  const date = dateAt(day - today)
  const plan = plans.find((t) => t.id === data.week[day])
  const week = days.map((v, i) => dateAt(i - today))
  const records = week.map((d) => data.history.filter((h) => keyDay(h.end) === keyDay(d)))
  const volume = records.flat().reduce((a, h) => a + workVolume(h), 0)
  const count = records.flat().length
  const h = records[day].find((h) => h.planId === plan?.id)
  const a = data.active
  const open = (x) => show('exercise', { x })
  return (
    <>
      <Head
        title={'Olá, ' + p.name.trim().split(' ')[0]}
        kicker={(demo ? 'Prévia local · ' : '') + dateLabel(Date.now(), true)}
        action={
          <button className="secondary" onClick={() => setCal(true)}>
            <CalendarDays />
            <span className="wide">Organizar </span>Semana
          </button>
        }
      />
      <div className="homeGrid">
        <main className="stack homeMain">
          <TrainingLinks/>
          {!data.appearance?.hideStories && !a && (demo||hub.loaded) && (demo || hub.permissions?.social_ok ? <StoryRail /> : <CommunityStories/>)}
          <div className="week">
            {week.map((d, i) => (
              <button
                key={i}
                onClick={() => setDay(i)}
                aria-pressed={day === i}
                className={i === today ? 'today' : ''}
              >
                <small>{days[i]}</small>
                <b>{d.getDate()}</b>
                {records[i].length ? (
                  <Check size={15} strokeWidth={3} />
                ) : (
                  <i className={plans.some(p=>p.id===data.week[i]) ? 'dot' : ''} />
                )}
              </button>
            ))}
          </div>
          {a ? (
            <Hero p={a} label="Em andamento">
              <div className="line">
                <i style={{ width: (100 * worksets(a).length) / total(a) + '%' }} />
              </div>
              <button className="primary" onClick={() => go('active')}>
                <Play fill="currentColor" />
                Continuar · {worksets(a).length}/{total(a)} {total(a) === 1 ? 'série' : 'séries'}
              </button>
            </Hero>
          ) : plan ? (
            <Hero
              p={plan}
              label={
                h
                  ? 'Registrado · ' + dateLabel(h.end)
                  : day === today
                    ? 'Treino de hoje' + (data.times?.[day] ? ' · ' + data.times[day] : '')
                    : 'Treino de ' + dateLabel(date)
              }
            >
              <div className="row">
                <button
                  className="primary"
                  onClick={() => (h ? go('summary', { id: h.id }) : start(plan))}
                >
                  {h ? <ListChecks /> : <Play fill="currentColor" />}
                  {h ? 'Ver resumo' : 'Iniciar treino'}
                </button>
                <Icon
                  icon={Repeat2}
                  label="Trocar treino"
                  onClick={() => setCal(true)}
                  cls="glass"
                />
              </div>
            </Hero>
          ) : (
            <div className="card stack">
              <Coffee className="lime" size={34} />
              <h2>{plans.length ? 'Dia de descanso' : 'Monte seu primeiro treino'}</h2>
              <p>
                {plans.length
                  ? 'Não há ficha programada para ' + dateLabel(date) + '.'
                  : data.focus + ' · ' + data.goal + ' vezes por semana'}
              </p>
              {!plans.length && (
                <button className="primary" onClick={() => go('editor')}>
                  Criar treino
                </button>
              )}
              <button className="secondary" onClick={() => go('plans',{tab:'mine'})}>
                {plans.length?'Escolher treino':'Importar ou abrir biblioteca'} <ArrowRight />
              </button>
            </div>
          )}
          <div className="mobileOnly">
            <WeekCard {...{ count, records, volume }} compact />
          </div>
          <div className="mobileOnly homeSocial">
            <NextMeeting />
            <HealthLine />
          </div>
          {(a || plan) && (
            <section>
              <div className="row spread sectionTitle">
                <h2>
                  Exercícios <span className="muted">{(a || plan).items.length}</span>
                </h2>
                <button
                  className="link"
                  onClick={() => (a ? go('active') : go('detail', { plan }))}
                >
                  {a ? 'Abrir treino' : 'Ver ficha'}
                  <ArrowRight />
                </button>
              </div>
              <div className="card rows">
                {(a || plan).items.map((x, i) => (
                  <ExerciseRow
                    x={x}
                    key={i}
                    onClick={() => open(x)}
                    end={a && complete(x) ? <Check className="lime" /> : null}
                  />
                ))}
              </div>
            </section>
          )}
        </main>
        <aside className="stack">
          <div className="desktopOnly homeSocial">
            <NextMeeting />
            <HealthLine />
          </div>
          <div className="desktopOnly">
            <WeekCard {...{ count, records, volume }} />
          </div>
          <div className="card stack">
            <h2>Atalhos</h2>
            {[
              [Plus, 'Criar treino', () => go('editor', {})],
              [BookOpen, 'Biblioteca de exercícios', () => go('library')],
              [Dumbbell, 'Minhas fichas e importação', () => go('plans')],
            ].map(([Glyph, label, action]) => (
              <button className="shortcut row" key={label} onClick={action}>
                <Glyph className="lime" />
                <span className="grow">{label}</span>
                <ChevronRight size={18} />
              </button>
            ))}
          </div>
          <div>
            <div className="sectionTitle row spread">
              <h2>Último treino</h2>
              <button className="link" onClick={() => go('stats')}>
                Histórico <ArrowRight />
              </button>
            </div>
            {data.history[0] ? (
              <Record h={data.history[0]} />
            ) : (
              <Empty>Seu primeiro resumo vai aparecer aqui.</Empty>
            )}
          </div>
        </aside>
      </div>
      {cal && <Schedule day={day} onClose={() => setCal(false)} />}
    </>
  )
}
function WeekCard({ count, records, volume, compact }) {
  const { data, go } = useApp(),
    target = data.goal
  return (
    <button className="weekcard card stack" onClick={() => go('stats')}>
      <div className="row spread">
        <span className="row">
          <Target className="lime" />
          <b>Meta semanal</b>
        </span>
        <span className="row">
          <strong className="lime">
            {count}/{target}
          </strong>{' '}
          treinos <ChevronRight size={17} />
        </span>
      </div>
      <div className="line">
        <i style={{ width: Math.min(100, (count / target) * 100) + '%' }} />
      </div>
      {!compact && (
        <>
          <div className="row spread">
            <div>
              <small>Kg de trabalho</small>
              <h3>{num(volume)} kg</h3>
            </div>
            <div>
              <small>Séries efetivas</small>
              <h3>{records.flat().reduce((n, h) => n + effectiveSets(h).length, 0)}</h3>
            </div>
            <div>
              <small>Tempo</small>
              <h3>{Math.round(records.flat().reduce((s, h) => s + elapsed(h), 0) / 60000)} min</h3>
            </div>
          </div>
          <div className="row lime">
            <ChartNoAxesCombined size={18} />
            {count >= target ? 'Meta alcançada!' : 'Ver evolução'}
          </div>
        </>
      )}
    </button>
  )
}
export function Record({ h }) {
  const { go } = useApp()
  return (
    <button className="card stack record" onClick={() => go('summary', { id: h.id })}>
      <div className="row spread">
        <small>{dateLabel(h.end, true)}</small>
        <ChevronRight size={18} />
      </div>
      <h3>{h.name}</h3>
      <div className="meta">
        <span>
          <Timer />
          {Math.max(1, Math.round(elapsed(h) / 60000))} min
        </span>
        <span>
          <ListChecks />
          {worksets(h).length} séries
        </span>
        <span>
          <Dumbbell />
          {num(weight(h))} kg
        </span>
      </div>
    </button>
  )
}
