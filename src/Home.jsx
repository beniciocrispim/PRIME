import { letters, rotation, validOrder } from './rotation.js'
import { Segments } from './ui.jsx'
import { TimePicker } from './TimePicker.jsx'
import { Choice } from './Choice.jsx'
import { demo } from './store.js'
import { elapsed } from './core.js'
import { SocialStoryRail } from './Social.jsx'
import { reviewed } from './Extras.jsx'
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
  worksets,
  completedWorksets,
  workVolume,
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
export function Schedule({ day, onClose, initial, abc=false }) {
  const { data, patch, plans, notify } = useApp()
  const cycle=rotation(data)
  const [mode, switchMode]=useState(!initial && (abc||cycle)?'abc':'week')
  const [ids, assign]=useState(()=>letters.map((letter,i)=>{
    const saved=data.rotation?.ids?.[i]
    if(saved) return plans.some(p=>p.id===saved)?saved:''
    const matches=plans.filter(p=>p.name.trim().toUpperCase().match(/^(?:TREINO |FICHA )?([ABC])(?:$|[ :–—-])/u)?.[1]===letter)
    return matches.length===1?matches[0].id:''
  }))
  const [first, selectFirst]=useState(cycle?.index??0)
  const ready=validOrder(ids)&&ids.every(id=>plans.some(p=>p.id===id))
  const [week, set] = useState(data.week.map((v, i) => (i === day && initial ? initial : plans.some(p=>p.id===v)?v:'')))
  const [times, slots] = useState(data.times || Array(7).fill(''))
  return (
    <Modal title="Minha rotina" onClose={onClose}>
      <Segments options={[[ 'week','Dias fixos'],['abc','Sequência ABC']]} value={mode} onChange={switchMode}/>
      {mode==='abc'?<>
        <p>Ao finalizar A, o próximo será B. Depois de C, você volta ao A. Dias de descanso e treinos fora da ordem não avançam a sequência.</p>
        {letters.map((letter,i)=><div className="row cycle-slot" key={letter}>
          <b>{letter}</b>
          <Choice className="grow" aria-label={'Treino '+letter} value={ids[i]}
            onChange={e=>assign(ids.map((v,k)=>k===i?e.target.value:v))}>
            <option value="">Escolher ficha</option>
            {plans.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </Choice>
        </div>)}
        {plans.length<3?<p role="status">Crie ou importe três fichas em Treinos para ativar o ABC.</p>:
          new Set(ids.filter(Boolean)).size<ids.filter(Boolean).length&&<p role="status">Escolha uma ficha diferente para cada letra.</p>}
        <div role="group" aria-label="Próximo treino">
          <h3>Qual é o próximo treino?</h3>
          <Segments options={letters.map((letter,i)=>[i,letter])} value={first} onChange={selectFirst}/>
        </div>
        <small>Os horários semanais ficam pausados. Seus compromissos marcados continuam na agenda.</small>
        <button className="primary" disabled={!ready} onClick={()=>{
          if(!ready)return
          if(first!==cycle?.index || ids.some((id,i)=>id!==cycle.ids[i]))
            patch({rotation:{ids,first,since:Date.now(),enabled:true}})
          onClose()
          notify('Próximo treino · '+letters[first])
        }}><Check/>{cycle?'Salvar sequência':'Ativar sequência ABC'}</button>
      </>:<>
      {cycle&&<small>Salvar a semana desativa o ABC e mantém as três fichas salvas.</small>}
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
          patch({ ...(cycle?{rotation:{...data.rotation,enabled:false}}:{}), week, times: times.map((t, i) => (week[i] ? t : '')) })
          onClose()
          notify('Semana atualizada')
        }}
      >
        <Check /> Salvar semana
      </button>
      </>}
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
  const { data, plans, p, go, show, start, confirm, patch, restart, updateToday } = useApp()
  const today = dayIndex(Date.now())
  const [day, setDay] = useState(today)
  const [cal, setCal] = useState(false)
  const date = dateAt(day - today)
  const cycle=rotation(data)
  const [selection, select] = useState(null)
  const index = cycle && selection && selection.rotation === data.rotation && selection.next === cycle.id
    ? selection.index : cycle?.index
  const selectedId = cycle ? cycle.ids[index] : data.week[day]
  const plan = plans.find(t=>t.id===selectedId)
  const week = days.map((v, i) => dateAt(i - today))
  const records = week.map((d) => data.history.filter((h) => keyDay(h.end) === keyDay(d)))
  const volume = records.flat().reduce((a, h) => a + workVolume(h), 0)
  const count = records.flat().length
  const h = !cycle && records[day].find((h) => h.planId === plan?.id)
  const active = data.active
  const a = active && active.planId === selectedId && (cycle || keyDay(active.start) === keyDay(date))
    ? active : null
  const preview = active && !a
  const visibleItems=(a||plan)?.items.filter(x=>!x.replacedBy)
  const open = (x) => show('exercise', { x })
  return (
    <>
      <Head
        title={'Olá, ' + p.name.trim().split(' ')[0]}
        kicker={(demo ? 'Prévia local · ' : '') + dateLabel(cycle ? Date.now() : date, true)}
        action={
          <button className="secondary" onClick={() => setCal(true)}>
            {cycle?<Repeat2/>:<CalendarDays/>}
            {cycle?'Editar ABC':'Minha rotina'}
          </button>
        }
      />
      <div className="homeGrid">
        <main className="stack homeMain">
          {cycle?<div className="cycle-strip" role="group" aria-label={'Sequência ABC. Próximo treino '+cycle.letter}>
            {letters.map((letter,i)=><button key={letter} type="button"
              style={{background:'transparent',color:'inherit',padding:0,minWidth:0}}
              aria-pressed={index===i}
              onClick={()=>select({rotation:data.rotation,next:cycle.id,index:i})}>
              <span aria-current={index===i?'step':undefined}>
                <b>{letter}</b><small>{plans.find(p=>p.id===cycle.ids[i])?.name||'Escolher ficha'}</small>
              </span>
            </button>)}
          </div>:<div className="week">
            {week.map((d, i) => (
              <button
                key={i}
                onClick={() => setDay(i)}
                aria-pressed={day === i}
                aria-current={i===today?'date':undefined}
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
          </div>}
          {a ? (
            <Hero p={a} label="Em andamento">
              <div className="line">
                <i style={{ width: (100 * worksets(a).length) / total(a) + '%' }} />
              </div>
              <button className="primary" onClick={() => go('active')}>
                <Play fill="currentColor" />
                Retomar · {worksets(a).length}/{total(a)} {total(a) === 1 ? 'série' : 'séries'}
              </button>
            </Hero>
          ) : plan ? (
            <Hero
              p={plan}
              label={
                cycle ? (index===cycle.index ? 'Próximo treino · '+cycle.letter : 'Ficha '+letters[index]+' · Próximo: '+cycle.letter) : h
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
          ) : cycle ? (
            <div className="card stack">
              <h2>Escolha a ficha {letters[index]}</h2>
              <p>A ficha anterior foi arquivada ou excluída.</p>
              <button className="primary" onClick={()=>setCal(true)}>Ajustar sequência</button>
            </div>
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
          {a&&<div className="wrap">
            {plan&&data.plans.some(t=>t.id===a.planId)&&<button className="secondary" onClick={()=>go('editor',{plan})}>Editar ficha</button>}
            {plan&&<button className="secondary" onClick={()=>confirm('Atualizar treino de hoje?', 'Aplicar a ficha salva aos exercícios pendentes? As trocas temporárias podem ser substituídas. Séries concluídas ficam no resumo.',()=>updateToday(plan),'Atualizar treino')}>Atualizar treino de hoje</button>}
            <button className="link" onClick={restart}>Reiniciar treino</button>
          </div>}
          {preview && (
            <div className="card stack">
              <small>Outra sessão aberta · {worksets(active).length}/{total(active)} séries</small>
              <strong>{active.name}</strong>
              <div className="row spread">
                <button className="secondary" onClick={() => go('active')}>Retomar</button>
                <button className="link" onClick={() => confirm(
                  'Descartar sessão anterior?',
                  'As séries de “' + active.name + '” serão apagadas. A ficha e o histórico serão mantidos.',
                  () => patch({active:null}), 'Descartar sessão'
                )}>Descartar sessão</button>
              </div>
            </div>
          )}
          <div className="mobileOnly">
            <WeekCard {...{ count, records, volume }} compact />
          </div>
          {data.homeStories!==false&&<SocialStoryRail/>}
          <div className="mobileOnly homeSocial">
            <NextMeeting />
            <HealthLine />
          </div>
          {(a || plan) && (
            <section>
              <div className="row spread sectionTitle">
                <h2>
                  Exercícios <span className="muted">{visibleItems.length}</span>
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
                {visibleItems.map((x, i) => (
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
              [ChartNoAxesCombined, 'Resumos de treino, semana e mês', () => go('stats')],
              [Plus, 'Criar treino', () => go('editor', {})],
              [BookOpen, 'Biblioteca de exercícios', () => go('library')],
              [Dumbbell, reviewed?'Treinos prontos':'Minhas fichas e importação', () => go('plans', { tab: reviewed?'presets':'mine' })],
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
              <small>Volume de trabalho</small>
              <h3>{num(volume)} kg</h3>
            </div>
            <div>
              <small>Séries de trabalho</small>
              <h3>{records.flat().reduce((n, h) => n + completedWorksets(h).length, 0)}</h3>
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
          {completedWorksets(h).length} séries de trabalho
        </span>
        <span>
          <Dumbbell />
          {num(workVolume(h))} kg
        </span>
      </div>
    </button>
  )
}

