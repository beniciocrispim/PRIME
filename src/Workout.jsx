import { planSlot, removeExercise } from './removeExercise.js'
import { Execution } from './Execution.jsx'
import { replacement, hasProgress } from './sessionPlan.js'
import { rotation } from './rotation.js'
import {ActivityPanel} from './Activity.jsx'
import {isTimed,measure,activityLabel,activityDetails,activityTotals} from './cardio.js'
import { Choice } from './Choice.jsx'
import { modes, elapsed, isWarm, exercise, begin } from './core.js'
import { Library } from './Plans.jsx'
import { progress } from './training.js'
import { reviewed } from './Extras.jsx'
import React, { useState, useEffect, useRef } from 'react'
import {
  Plus,
  Minus,
  Check,
  ArrowRight,
  ArrowLeft,
  ChevronLeft,
  Timer,
  SkipForward,
  MoreHorizontal,
  ListChecks,
  RotateCcw,
  Trash2,
  Volume2,
  VolumeX,
  Trophy,
  Share2,
  Repeat2,
  Flag,
  Save,
  Target,
  ArrowDownToLine,
} from 'lucide-react'
import {
  useApp,
  Head,
  Icon,
  Modal,
  Segments,
  MapPic, MuscleDetail,
  useNow,
  Stopwatch,
  ExerciseRow,
  download,
} from './ui.jsx'
import {
  num,
  kg,
  unit,
  clock,
  pad,
  duration,
  dateLabel,
  worksets,
  weight,
  completedWorksets,
  completedWarmsets,
  workVolume,
  total,
  complete,
  performed,
  identity,
  findLast,
  markSet,
  markActivity,
  seedSet,
  afterRest,
  nextOpen,
  variants,
  freeReps, setNote, target,
  cleanPlan,
  goalPoints,
} from './core.js'

let audio
function wake() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)()
    audio.resume().catch(() => {})
  } catch {}
}
function ring(sound, vibrate) {
  try {
    if (vibrate) navigator.vibrate?.([180, 90, 180])
    if (audio && sound)
      for (let i = 0; i < 2; i++) {
        const o = audio.createOscillator(),
          g = audio.createGain(),
          t = audio.currentTime + i * 0.22
        o.frequency.value = 790 + i * 175
        g.gain.setValueAtTime(0.12, t)
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
        o.connect(g)
        g.connect(audio.destination)
        o.start(t)
        o.stop(t + 0.18)
      }
  } catch {}
}
export function Stepper({ label, value, onChange, step = 1, min = 0, decimal = false }) {
  const adjust = (d) =>
    onChange(
      Math.max(
        min,
        Math.min(decimal ? 5000 : 9999, Math.round(((kg(value) || 0) + step * d) * 100) / 100),
      ),
    )
  return (
    <div className="stepper">
      <small>{label}</small>
      <div className="row tight">
        <Icon icon={Minus} label={'Diminuir ' + label} onClick={() => adjust(-1)} />
        <input
          className={String(value).length > 4 ? 'longNumber' : ''}
          aria-label={label}
          placeholder="0"
          inputMode={decimal ? 'decimal' : 'numeric'}
          maxLength={decimal ? 7 : 4}
          value={String(value).replace('.', ',')}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(e.target.value.replace(decimal ? /[^\d,.]/g : /[^\d]/g, ''))}
        />
        <Icon icon={Plus} label={'Aumentar ' + label} onClick={() => adjust(1)} />
      </div>
    </div>
  )
}
function Rest({ a, set, now }) {
  const { data, patch } = useApp()
  const r = a.rest,
    left = Math.min(r.total, Math.max(0, Math.ceil((r.end - Math.max(now, Date.now())) / 1000)))
  const next = nextOpen(a)
  const skip = () => set(afterRest(a))
  const ringing=useRef(false)
  useEffect(() => {
    if(left>0){ringing.current=false;return}
    if(!ringing.current){ringing.current=true;ring(data.sound,data.vibrate!==false);skip()}
  }, [left])
  return (
    <Modal title="Descanso" onClose={skip} lock>
      <div className="rest" style={{ '--p': Math.min(100, (left / r.total) * 100) + '%' }}>
        <div>
          <Timer />
          <strong>{clock(left)}</strong>
          <small>de {duration(r.total)}</small>
        </div>
      </div>
      <div className="center row">
        <button className="soft" onClick={() => set({ ...a, rest: { ...r, end: r.end - 15000 } })}>
          −15 s
        </button>
        <Icon
          label={data.sound ? 'Desativar som' : 'Ativar som'}
          icon={data.sound ? Volume2 : VolumeX}
          onClick={() => {
            wake()
            patch({ sound: !data.sound })
          }}
        />
        <button
          className="soft"
          onClick={() => set({ ...a, rest: { total: r.total + 15, end: r.end + 15000 } })}
        >
          +15 s
        </button>
      </div>
      <div className="next">
        {next ? (
          <>
            <small>
              Próxima série · {next.j + 1} de {a.items[next.i].sets.length}
            </small>
            <b>{a.items[next.i].name}</b>
          </>
        ) : (
          <b>Séries concluídas. Confira o resumo.</b>
        )}
      </div>
      <button className="primary" onClick={skip}>
        <SkipForward />
        Pular descanso
      </button>
    </Modal>
  )
}
export function Workout() {
  const { data, patch, root, notify, confirm, restart } = useApp()
  const a = data.active,
    [modal, open] = useState(''),
    [saveSwap, setSaveSwap] = useState(false),
    now = useNow(400)

  const { items, i, j } = a,
    x = items[i],
    s = x.sets[j],
    n = items.filter(complete).length,
    all = worksets(a),
    done = !nextOpen(a)
  const timed=isTimed(x)
  const loadOptional=x.body&&x.gear==='Peso corporal'&&!x.mode&&(s.weight===''||s.weight==null)
  const current = useRef(null)
  useEffect(()=>{if(!a.rest){const z=seedSet(a);if(z!==a)patch({active:z})}},[a.id])
  useEffect(() => {
    const el = current.current
    if (el) {
      const box = el.parentElement
      box.scrollLeft = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2
    }
  }, [i, j])
  const comparable=t=>isWarm(t)===isWarm(s)&&(!t.prefillIdentity||t.prefillIdentity===identity(x))
  const prev=performed({...x,sets:x.sets.slice(0,j)}).filter(comparable).at(-1)
  const past=findLast(data.history,x),
    last=past?.sets[j]?.done&&comparable(past.sets[j])?past.sets[j]:performed(past||{sets:[]}).filter(comparable).at(-1)
  const set = (z) => patch({ active: z })
  const change = (v) => set({ ...a, ...v })
  const edit = (xv) => change({ items: items.map((y, k) => (i === k ? { ...x, ...xv } : y)) })
  const log=v=>{
    const next={...s,...v,...(Object.hasOwn(v,'weight')?{autoWeight:false}:{}),...(Object.hasOwn(v,'reps')?{autoReps:false}:{})}
    const changed={...a,items:items.map((y,k)=>k===i?{...y,sets:y.sets.map((t,n)=>n===j?next:t)}:y)}
    set(Object.hasOwn(v,'warm')?seedSet(changed,i,j):changed)
  }
  const go = (k, l) => {
    const idx = items[k].sets.findIndex((t) => !t.done)
    const position={i:k,j:l??Math.max(0,idx)};const d=s.activityDraft;const paused=d?.startedAt?{...a,items:items.map((y,k)=>k===i?{...y,sets:y.sets.map((t,n)=>n===j?{...t,activityDraft:{...d,ms:d.ms+Math.max(0,Date.now()-d.startedAt),startedAt:null}}:t)}:y)}:a;set(seedSet({...paused,...position},position.i,position.j))
    open('')
    window.scrollTo(0, 0)
  }
  const marking=useRef(false)
  function mark() {
    if(marking.current)return
    marking.current=true
    try {
      if (data.sound) wake()
      const z = markSet(a, (s.weight === ''||s.weight==null) && x.body ? 0 : s.weight, s.reps)
      set(z)
      if (s.done) notify('Série atualizada')
    } catch (e) {
      notify(e.message)
    }finally{setTimeout(()=>{marking.current=false},300)}
  }
  const finishLock=useRef(false)
  function finish() {
    if (!all.length) return notify('Registre uma série antes de finalizar.')
    const missed = items.filter((y) => !complete(y) && !y.skipped)
    confirm(
      'Finalizar treino?',
      (missed.length
        ? missed.length +
          (missed.length === 1 ? ' exercício incompleto. ' : ' exercícios incompletos. ')
        : '') +
        (all.length === 1 ? 'Será salva 1 série.' : 'Serão salvas ' + all.length + ' séries.'),
      () => {
        if(finishLock.current)return
        finishLock.current=true
        const h = { ...a, end: Date.now(), rest: null }
        patch({ active: null, history: [h, ...data.history.filter(y=>y.id!==h.id)] })
        root('summary', { id: h.id, fresh: true })
      },
      'Finalizar',
    )
  }
  const saved=data.plans.find(p=>p.id===a.planId)
  const slot=planSlot(a,saved)
  const canSave=slot>=0
  function requestRemoval(permanent) {
    open('')
    const count=performed(x).length
    const loss=count ? 'Você perderá '+count+(count===1?' série registrada':' séries registradas')+' deste exercício hoje. ' :
      hasProgress(x)?'Os dados digitados neste exercício serão apagados. ':''
    confirm(permanent?'Excluir também da ficha?':'Excluir só de hoje?',
      'Remover “'+x.name+'” '+(permanent?'desta sessão e da ficha “'+saved.name+'” para os próximos treinos? ':'somente desta sessão? A ficha será mantida. ')+
      loss+'Treinos anteriores serão preservados.',
      ()=>{
        try {
          patch(removeExercise(a,data.plans,permanent))
          notify(permanent?'Excluído de hoje e da ficha':'Excluído só de hoje')
        } catch(error){notify(error.message)}
      },permanent?'Excluir de hoje e da ficha':'Excluir só de hoje')
  }
  function replace(item) {
    if(x.sets.some(t=>t.activityDraft?.startedAt))return notify('Pause o cronômetro da atividade antes de trocar.')
    const keep=hasProgress(x)
    if (keep&&items.length>=35) return notify('Limite de 35 exercícios na sessão.')
    const target=replacement(x,item)
    const next=begin({items:[target]}).items[0]
    if(keep)next.sets=next.sets.slice(Math.min(performed(x).length,next.sets.length-1))
    next.replaces=x.name
    const updated=items.slice()
    if(keep)updated.splice(i,1,{...x,skipped:true,replacedBy:item.name},next)
    else updated.splice(i,1,next)
    const persist=canSave&&saveSwap
    patch({active:{...a,items:updated,i:keep?i+1:i,j:0,rest:null},
      ...(persist?{plans:data.plans.map(p=>p===saved?{...p,items:p.items.map((old,k)=>k===slot?replacement(old,item):old)}:p)}:{})})
    open('')
    notify(persist?'Exercício trocado na sessão e na ficha':'Exercício trocado nesta sessão')
  }
  const resume = () =>
    change({ pausedAt: null, pauseMs: (a.pauseMs || 0) + Date.now() - a.pausedAt })
  const skip = () => {
    const updated = items.map((y, k) => (k === i ? { ...y, skipped: !y.skipped } : y))
    change({ items: updated, ...(!x.skipped && nextOpen({ ...a, items: updated })) })
  }
  return (
    <div className="session stack">
      <div className="row spread sessionHead">
        <Icon icon={ChevronLeft} label="Salvar e sair" onClick={() => root('home')} />
        <button className="link" onClick={() => open('list')}>
          <ListChecks />
          {n} de {items.length} {items.length === 1 ? 'exercício' : 'exercícios'}
        </button>
        <span className="row">
          <Timer size={18} />
          {clock(Math.max(0, Math.floor(elapsed(a, now) / 1000)))}
        </span>
        <Icon label="Opções" icon={MoreHorizontal} onClick={() => open('menu')} />
      </div>
      <div className="progress" aria-label={n + ' exercícios completos'}>
        {items.map((y, k) => (
          <button
            aria-label={y.name}
            key={k}
            onClick={() => go(k)}
            className={(k === i ? 'current ' : '') + (y.skipped ? 'skip' : '')}
          >
            <i style={{ width: (100 * performed(y).length) / y.sets.length + '%' }} />
          </button>
        ))}
      </div>

      <div className="sessionGrid">
        <div className="stack">
          <div className="workArt">
            <div>
              <span className="eyebrow">
                {pad(i + 1)} / {pad(items.length)} · {x.group}
              </span>
              <h1>{x.name}</h1>
              <small>
                {x.optional ? 'Opcional · ' : ''}
                {x.sets.length} {timed?'bloco(s)':x.sets.length === 1 ? 'série' : 'séries'} ·{' '}
                {duration(s.restOverride ?? x.rest)} de descanso
              </small>
            </div>
            <MapPic x={x} />
          </div>
          {variants[x.name] && (
            <Segments
              options={variants[x.name].map((v) => [v, v])}
              value={x.variant}
              onChange={(variant) =>
                performed(x).length
                  ? notify('Desmarque as séries feitas antes de trocar o aparelho.')
                  : edit({
                      variant,
                      mode: '',
                      station: '',
                      setup: '',
                      sets: x.sets.map((t) => ({ ...t, weight: '',reps:'',autoWeight:false,autoReps:false })),
                    })
              }
            />
          )}
          <React.Fragment key={i + ':' + x.name}>
            <MuscleDetail x={x} compact />
            <Execution x={x} />
          </React.Fragment>
          <div className="wrap">
            <button className="soft" onClick={() => open('settings')}>
              {timed?'Aparelho':modes[x.mode] || 'Tipo de carga'} · Ajuste
            </button>
            <button className="soft" onClick={() => {setSaveSwap(false);open('swap')}}>
              Trocar exercício
            </button>
          </div>
          <button type="button" className="link danger" onClick={()=>open('removeExercise')}>
            <Trash2 size={16}/> Excluir exercício
          </button>
          {x.replaces && <small>No lugar de {x.replaces}</small>}
          {(x.setup || x.station) && (
            <small>{[x.station, x.setup].filter(Boolean).join(' · ')}</small>
          )}
          {x.cue && <p>{x.cue}</p>}
          {reviewed && progress(data.history, x) && <small>{progress(data.history, x)}</small>}
          {(x.optional || x.skipped) && (
            <button className="link" onClick={skip}>
              {x.skipped ? 'Reincluir exercício' : 'Pular opcional'} <SkipForward />
            </button>
          )}
        </div>
        <div className="stack">
          <div className="row spread">
            <h2>
              {timed?'Bloco':'Série'} {j + 1} <span className="muted">/ {x.sets.length}</span>
            </h2>
            <small>
              {all.length} de {total(a)} {total(a) === 1 ? 'série' : 'séries'}
            </small>
          </div>
          <div className="setTabs">
            {x.sets.map((v, k) => (
              <button
                ref={j === k ? current : null}
                aria-pressed={j === k}
                key={k}
                className={v.done ? 'did' : ''}
                onClick={() => go(i, k)}
              >
                <small>{v.done ? <Check size={15} /> : pad(k + 1)}</small>
                <b>{v.done ? (timed?activityLabel(x,v):num(v.weight)+' kg') : target(v)}</b>
                <small>
                  {v.done&&!timed ? v.reps + ' ' : ''}
                  {!v.done&&freeReps(v)?'sem meta':!v.done||!timed?unit(x):''}
                </small>
              </button>
            ))}
          </div>
          <div className="guidance">
            <Target size={20} />
            <b>
              {freeReps(s) ? 'Repetições livres' : target(s)+' '+unit(x)}
              {setNote(s) ? ' · ' + setNote(s) : ''}
            </b>
          </div>
          {/até (?:a )?falha/i.test(s.note || '') && (
            <small>
              Orientação da ficha original. Combine o limite com o professor e pare se perder a
              técnica.
            </small>
          )}
          {timed?<><ActivityPanel key={i+"-"+j} x={x} s={s} now={now} log={log} commit={raw=>set(markActivity(a,raw))} notify={notify}/><label>Nota privada da atividade<input maxLength={240} value={s.comment||""} onChange={e=>log({comment:e.target.value})}/></label></>:<div className="card stack entry">
            <div className="reference">
              {[
                [prev, 'Série anterior'],
                [last, 'Último treino'],
              ].map(
                ([v, l]) =>
                  v && (
                    <button key={l} onClick={() => log({ weight: v.weight, reps: v.reps })} disabled={s.done}>
                      <small>{l}</small>
                      <b>
                        {x.unit==='rep'?num(v.weight)+' kg × '+v.reps:v.reps+' '+unit(x)}
                      </b>{' '}
                      {!s.done && <ArrowDownToLine size={14} />}
                    </button>
                  ),
              )}
              {!prev && !last && <small>{x.unit==='rep'?'Sem registro comparável. Use 0 kg se estiver sem peso.':'Sem tempo anterior comparável.'}</small>}
            </div>
            <fieldset disabled={s.done}>
              <div className="steppers">
                {!loadOptional?<Stepper
                  label={modes[x.mode] || 'Carga (kg)'}
                  step={data.step}
                  value={s.weight}
                  decimal
                  onChange={(weight) => log({ weight })}
                />:<button className="secondary" onClick={()=>log({weight:"0"})}>Adicionar carga extra (opcional)</button>}
                <Stepper
                  label={
                    x.unit === 'rep'
                      ? x.sides
                        ? 'Reps por lado'
                        : 'Reps feitas'
                      : x.unit === 's'
                        ? 'Segundos'
                        : 'Minutos'
                  }
                  min={1}
                  value={s.reps}
                  onChange={(reps) => log({ reps })}
                />
              </div>
            </fieldset>
            <details key={i + '-' + j}>
              <summary>{isWarm(s) ? 'Aquecimento' : 'Trabalho'} · RIR, nota e descanso</summary>
              <div className="stack">
                <label>
                  Tipo de série
                  <Choice
                    value={isWarm(s) ? 'warm' : 'work'}
                    onChange={(e) => log({ warm: e.target.value === 'warm' })}
                  >
                    <option value="work">Trabalho</option>
                    <option value="warm">Aquecimento</option>
                  </Choice>
                </label>
                <label>
                  Repetições em reserva (RIR)
                  <Choice value={s.rir ?? ''} onChange={(e) => log({ rir: e.target.value })}>
                    <option value="">Sem registro</option>
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </Choice>
                </label>
                <label>
                  Nota privada
                  <input
                    maxLength={240}
                    value={s.comment || ''}
                    onChange={(e) => log({ comment: e.target.value })}
                  />
                </label>
                <label>
                  Descanso desta série
                  <Choice
                    value={s.restOverride ?? ''}
                    onChange={(e) =>
                      log({ restOverride: e.target.value === '' ? null : +e.target.value })
                    }
                  >
                    <option value="">Do exercício · {x.rest} s</option>
                    {[0, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 600].map((t) => (
                      <option key={t} value={t}>
                        {t} s
                      </option>
                    ))}
                  </Choice>
                </label>
              </div>
            </details>
            {x.unit !== 'rep' && !s.done && (
              <Stopwatch
                key={'stopwatch-' + i + '-' + j}
                onUse={(t) => log({ reps: x.unit === 'min' ? Math.max(1, Math.round(t / 60)) : t })}
              />
            )}
            {!s.done ? (
              <button className="primary jumbo" onClick={mark}>
                <Check strokeWidth={3} />
                Concluir série
              </button>
            ) : (
              <button className="secondary" onClick={() => log({ done: false })}>
                <RotateCcw />
                Desmarcar e corrigir série
              </button>
            )}
          </div>}
          <div className="row even">
            <button className="secondary" disabled={i === 0} onClick={() => go(i - 1)}>
              <ArrowLeft />
              Anterior
            </button>
            {done ? (
              <button className="primary" onClick={finish}>
                <Flag />
                Finalizar
              </button>
            ) : (
              <button
                className="secondary"
                onClick={() =>
                  i < items.length - 1 ? go(i + 1) : go(nextOpen(a).i, nextOpen(a).j)
                }
              >
                {i < items.length - 1 ? 'Próximo' : 'Pendentes'}
                <ArrowRight />
              </button>
            )}
          </div>
          <button className="link" onClick={() => {const at=Date.now();const d=s.activityDraft;change({pausedAt:at,...(d?.startedAt?{items:items.map((y,k)=>k===i?{...y,sets:y.sets.map((t,n)=>n===j?{...t,activityDraft:{...d,ms:d.ms+Math.max(0,at-d.startedAt),startedAt:null}}:t)}:y)}:{})})}}>
            Pausar treino
          </button>
          {!done && !!all.length && (
            <button className="link muted center" onClick={finish}>
              Encerrar agora
            </button>
          )}
        </div>
      </div>
      {a.pausedAt && (
        <Modal title="Treino pausado" lock onClose={resume}>
          <b>{clock(Math.floor(elapsed(a) / 1000))}</b>
          <button className="primary" onClick={resume}>
            Retomar treino
          </button>
          <button className="secondary" onClick={() => root('home')}>
            Guardar e sair
          </button>
        </Modal>
      )}
      {modal === 'removeExercise' && (
        <Modal title="Excluir exercício" onClose={()=>open('')}>
          <b>{i+1}. {x.name}</b>
          <small>{performed(x).length} de {x.sets.length} séries registradas hoje</small>
          {items.length===1 ? <p>Este é o último exercício. Para descartar a sessão, use o menu do treino.</p> : <>
            <button className="secondary" onClick={()=>requestRemoval(false)}>Excluir só de hoje</button>
            {canSave && saved.items.length>1 ? <>
              <button className="secondary danger" onClick={()=>requestRemoval(true)}>Excluir de hoje e da ficha</button>
              <small>A exclusão definitiva também altera a ficha {saved.name}. O histórico anterior será preservado.</small>
            </> : <small>{canSave?'A ficha precisa de pelo menos um exercício.':'Sem correspondência segura na ficha. Você pode excluir só de hoje.'}</small>}
          </>}
          <button className="link" onClick={()=>open('')}>Cancelar</button>
        </Modal>
      )}
      {modal === 'swap' && (
        <Modal big title="Substituir exercício" onClose={() => open('')}>
          <small>
            As séries concluídas ficam no resumo. Confira as metas do novo exercício.
          </small>
          {canSave?<label className="prime-check"><input type="checkbox" checked={saveSwap} onChange={e=>setSaveSwap(e.target.checked)}/>Salvar troca também na ficha {saved.name}</label>:<small>Troca apenas para esta sessão.</small>}
          <Library initialGroup={x.group} onPick={replace} />
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal title={timed?"Aparelho":"Carga e aparelho"} onClose={() => open('')}>
          {!timed&&<><label>
            Como você conta a carga?
            <Choice
              disabled={!!performed(x).length}
              value={x.mode || ''}
              onChange={(e) => edit({ mode: e.target.value })}
            >
              <option value="">Kg sem tipo</option>
              {Object.entries(modes).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Choice>
          </label>
          <small>
            Por halter e por lado contam duas cargas. Para um peso só, escolha unilateral. Anote o
            peso da barra na carga total se quiser incluí-lo.
          </small></>}
          <label>
            Aparelho ou variante
            <input
              maxLength={55}
              placeholder="Ex. máquina 3"
              disabled={!!performed(x).length}
              value={x.station || ''}
              onChange={(e) => edit({ station: e.target.value })}
            />
          </label>
          <label>
            Ajuste privado
            <input
              maxLength={90}
              placeholder="Banco 4, encosto 2"
              value={x.setup || ''}
              onChange={(e) => edit({ setup: e.target.value })}
            />
          </label>
          <button className="secondary" onClick={() => open('rest')}>
            Descanso do exercício · {x.rest} s
          </button>
          <button className="primary" onClick={() => open('')}>
            Pronto
          </button>
        </Modal>
      )}
      {a.rest && <Rest a={a} now={now} set={set} />}
      {modal === 'list' && (
        <Modal title={a.name} onClose={() => open('')}>
          <div className="rows">
            {items.map((y, k) => (
              <ExerciseRow
                key={k}
                x={y}
                end={
                  complete(y) ? (
                    <Check className="lime" />
                  ) : (
                    <b>{y.skipped ? 'Pulado' : performed(y).length + '/' + y.sets.length}</b>
                  )
                }
                onClick={() => go(k)}
              />
            ))}
          </div>
        </Modal>
      )}
      {modal === 'menu' && (
        <Modal title="Opções do treino" onClose={() => open('')}>
          <button className="secondary" onClick={() => root('home')}>
            <Save />
            Guardar e sair
          </button>
          <button
            className="secondary"
            onClick={() => {
              open('')
              skip()
            }}
          >
            <SkipForward />
            {x.skipped ? 'Reincluir' : 'Pular'} exercício
          </button>
          <button className="secondary" onClick={() => open('rest')}>
            <Timer />
            Editar descanso
          </button>
          <button
            className="secondary"
            onClick={() => {
              open('')
              finish()
            }}
          >
            <Flag />
            Finalizar treino
          </button>
          <button className="secondary" onClick={()=>{open('');restart()}}>
            <RotateCcw/> Reiniciar treino
          </button>
          <button
            className="link danger"
            onClick={() => {
              open('')
              confirm('Descartar treino?', 'As séries desta sessão serão apagadas.', () => {
                patch({ active: null })
                root('home')
              })
            }}
          >
            <Trash2 />
            Descartar treino
          </button>
        </Modal>
      )}
      {modal === 'rest' && (
        <Modal title="Descanso neste exercício" onClose={() => open('')}>
          <div className="wrap">
            {[0, 30, 45, 60, 90, 120, 150, 180, 240].map((t) => (
              <button
                className={t === x.rest ? 'primary' : 'secondary'}
                key={t}
                onClick={() => {
                  edit({ rest: t })
                  open('')
                }}
              >
                {t ? duration(t) : 'Sem pausa'}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
export function Summary({ id, fresh }) {
  const { data, go, root, start, confirm, patch, pop, show } = useApp(),
    h = data.history.find((t) => t.id === id)
  const [fix, correct] = useState(null)
  const { notify } = useApp()
  if (!h)
    return (
      <button className="secondary" onClick={pop}>
        Treino indisponível · Voltar
      </button>
    )
  const cycle=fresh && rotation(data)
  const old = data.history.filter((t) => t.end < h.end)
  const plan = {
    ...(cleanPlan({ ...h, items: h.items.filter((t) => !t.replacedBy) },{privateTargets:true}) || cleanPlan(h)),
    id: h.planId,
  }
  const list = h.items.filter((x) => performed(x).length)
  const mins = Math.max(1, Math.round(elapsed(h) / 60000))
  const activities=h.items.filter(isTimed).flatMap(x=>performed(x).map(s=>activityTotals(x,s)))
  const activitySeconds=activities.reduce((a,s)=>a+s.seconds,0)
  const copy = () =>
    download(
      'PRIME-' + new Date(h.end).toISOString().slice(0, 10) + '.txt',
      [
        h.name,
        dateLabel(h.end, true),
        mins + ' min · '+completedWorksets(h).length+' séries de trabalho · '+completedWarmsets(h).length+' aquecimentos · '+num(workVolume(h))+' kg de trabalho · '+num(weight(h))+' kg total',
        ...list.map(
          (x) =>
            identity(x) +
            '\n' +
            x.sets
              .map(
                (t, i) =>
                  (isTimed(x)?'Bloco ':'Série ') +
                  (i + 1) +
                  ' · ' +
                  (t.done ? isTimed(x)?activityLabel(x,t)+'\n'+activityDetails(x,t):num(t.weight) + ' kg × ' + t.reps + ' ' + unit(x) : 'Sem registro'),
              )
              .join('\n'),
        ),
      ].join('\n\n'),
      'text/plain;charset=utf-8',
    )
  return (
    <div className="stack slim">
      <Head
        title={fresh ? 'Treino salvo' : 'Resumo do treino'}
        kicker={dateLabel(h.end, true)}
        back={fresh ? () => root('home') : pop}
        action={<Icon icon={ArrowDownToLine} label="Baixar resumo" onClick={copy} />}
      />
      <div className="card stack success">
        <Trophy className="lime" />
        <h2>{h.name}</h2>
        <div className="row spread">
          <div>
            <h3>{mins} min</h3>
            <small>Tempo</small>
          </div>
          <div>
            <h3>
              {worksets(h).length}/{total(h)}
            </h3>
            <small>Séries registradas</small>
          </div>
          <div>
            <h3>{num(workVolume(h))} kg</h3>
            <small>Volume de trabalho</small>
          </div>
        </div>
      </div>
      {cycle&&<button className="cycle-entry row left" onClick={()=>root('home')}>
        <b>Próximo treino · {cycle.letter}</b><ArrowRight/>
      </button>}
      {!!activities.length&&<div className="card row spread"><b>Atividades por tempo</b><strong>{clock(activitySeconds)}</strong></div>}
      <small>{completedWorksets(h).length} séries de trabalho · {completedWarmsets(h).length} de aquecimento · {num(weight(h))} kg total registrado</small>
      <div className="wrap even">
        <button
          className="secondary"
          onClick={() =>
            show('share', {
              text:
                'Completei ' +
                worksets(h).length +
                (worksets(h).length === 1 ? ' série em ' : ' séries em ') +
                mins +
                ' min no treino ' +
                h.name +
                '.',
            })
          }
        >
          <Share2 />
          Compartilhar
        </button>
        <button className="secondary" onClick={() => start(plan)}>
          <Repeat2 />
          Repetir ficha
        </button>
      </div>
      {h.items.map((x, i) => {
        const pts = goalPoints(old, identity(x))
        const pr =
          !isTimed(x) && pts.length > 0 &&
          Math.max(
            ...performed(x)
              .filter((t) => !isWarm(t))
              .map((t) => t.weight),
          ) > Math.max(...pts.map((t) => t.weight))
        return (
          <div className="card stack smallgap" key={i}>
            <div className="row">
              <span className="thumb">
                <MapPic x={x} />
              </span>
              <b className="grow">{identity(x)}</b>
              {pr && (
                <span className="pill">
                  <Trophy size={15} />
                  Recorde
                </span>
              )}
            </div>
            {x.replacedBy && <small>Substituído por {x.replacedBy}</small>}
            {x.setup && <small>{x.setup}</small>}
            {x.sets.map((t, j) => (
              <div className="wrap spread logRow" key={j}>
                <button className="link" onClick={() => correct({ i, j, ...t })}>
                  {isTimed(x)?'Bloco':isWarm(t) ? 'Aquec.' : 'Série'} {j + 1} · Editar
                </button>
                <b>{t.done ? isTimed(x)?activityLabel(x,t)+'\n'+activityDetails(x,t):num(t.weight) + ' kg × ' + t.reps + ' ' + unit(x) : 'Sem registro'}</b>
                {t.done && (
                  <small>
                    {[!isTimed(x)&&t.rir !== '' && t.rir != null ? 'RIR ' + t.rir : '', t.comment]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                )}
              </div>
            ))}
          </div>
        )
      })}
      <button className="primary" onClick={() => root('home')}>
        Voltar ao início
      </button>
      {fix && (
        <Modal title="Corrigir registro" onClose={() => correct(null)}>
          {isTimed(h.items[fix.i])?<ActivityPanel x={h.items[fix.i]} s={fix} now={Date.now()} editing log={v=>correct({...fix,...v})} notify={notify} commit={raw=>{const z=markActivity({...h,i:fix.i,j:fix.j},raw);patch({history:data.history.map(y=>y.id===h.id?{...h,items:z.items}:y)});correct(null);notify("Correção salva")}}/>:<><Stepper
            decimal
            label="Carga em kg"
            value={fix.weight}
            onChange={(weight) => correct({ ...fix, weight })}
          />
          <Stepper
            min={1}
            label={unit(h.items[fix.i])}
            value={fix.reps}
            onChange={(reps) => correct({ ...fix, reps })}
          />
          <label>
            Nota
            <input
              maxLength={240}
              value={fix.comment || ''}
              onChange={(e) => correct({ ...fix, comment: e.target.value })}
            />
          </label>
          <label>
            RIR
            <Choice
              value={fix.rir ?? ''}
              onChange={(e) => correct({ ...fix, rir: e.target.value })}
            >
              <option value="">Sem registro</option>
              {Array.from({ length: 11 }, (_, i) => (
                <option key={i}>{i}</option>
              ))}
            </Choice>
          </label>
          <button
            className="primary"
            onClick={() => {
              try {
                const z = markSet({ ...h, i: fix.i, j: fix.j }, fix.weight, fix.reps)
                const item = z.items[fix.i]
                Object.assign(item.sets[fix.j], { rir: fix.rir, comment: fix.comment })
                patch({
                  history: data.history.map((y) => (y.id === h.id ? { ...h, items: z.items } : y)),
                })
                correct(null)
                notify('Correção salva')
              } catch (e) {
                notify(e.message)
              }
            }}
          >
            Salvar correção
          </button></>}
        </Modal>
      )}
      <button
        className="link danger center"
        onClick={() =>
          confirm('Excluir registro?', 'Essa sessão sairá das suas estatísticas.', () => {
            patch({ history: data.history.filter((t) => t.id !== id) })
            root('stats')
          })
        }
      >
        Excluir do histórico
      </button>
    </div>
  )
}

