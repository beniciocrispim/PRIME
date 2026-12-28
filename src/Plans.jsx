import QuickSets from './QuickSets.jsx'
import {supportsProgression,applyProgression} from './quickSets.js'
import { Execution } from './Execution.jsx'
import { replacement, refreshSession, reorderExercises } from './sessionPlan.js'
import { ExportPlans } from './PlanFiles.jsx'
import { rotation } from './rotation.js'
import { Repeat2 } from 'lucide-react'
import {isTimed,activityLabel} from './cardio.js'
import {MetricInputs} from './Activity.jsx'
import { Choice } from './Choice.jsx'
import { reviewed, Import, traits } from './Extras.jsx'
import { guidance, objective } from './training.js'
import React, { useState, useEffect } from 'react'
import {
  BookOpen,
  Star,
  Plus,
  Play,
  Trash2,
  PenLine,
  CalendarDays,
  Copy,
  Share2,
  ChevronDown,
  ChevronUp,
  Check,
  Save,
  ArrowUp,
  ArrowDown,
  X,
  Archive,
  GripVertical,
} from 'lucide-react'
import {
  useApp,
  Head,
  Modal,
  Icon,
  Segments,
  Empty,
  ExerciseRow,
  MapPic, MuscleDetail,
  Finder,
  Toggle,
} from './ui.jsx'
import { Hero, PlanCard, Schedule } from './Home.jsx'
import {
  groups,
  presets,
  catalog,
  norm,
  uid,
  exercise,
  variants,
  setLabel,
  dayIndex,
  cleanPlan,
  findLast,
  num,
  performed,
  unit,
  freeReps, setNote,
  duration,
  isWarm,
} from './core.js'
export function Plans({ tab: initial }) {
  const { data, go, plans } = useApp()
  const [editingCycle,editCycle]=useState(false)
  const cycle=rotation(data)
  const [tab, set] = useState(['favorites','archived'].includes(initial)?initial:reviewed&&initial==='presets'?'presets':'mine'),
    [q, filter] = useState(''),
    [tag, category] = useState('')
  const list = (
    tab === 'presets'
      ? (reviewed ? presets : []).filter((p) => !tag || traits(p).includes(tag))
      : tab==='archived' ? data.plans.filter(p=>p.archived) : tab==='favorites' ? data.plans.filter(p=>!p.archived&&data.favoritePlans?.includes(p.id)) : data.plans.filter(p=>!p.archived)
  ).filter((p) =>
    norm([p.name, p.tag, ...p.items.map((x) => x.name + ' ' + x.group)].join(' ')).includes(
      norm(q),
    ),
  )
  return (
    <div className="stack workoutList">
      <Head
        title="Treinos"
                action={
          <button className="primary" onClick={() => go('editor')}>
            <Plus />
            Criar treino
          </button>
        }
      />
      <button className="cycle-entry row left" onClick={()=>editCycle(true)}>
        <Repeat2 className="lime"/><span className="grow"><b>Sequência ABC</b>
        <small>{cycle?'Próximo · '+cycle.letter+' · '+(plans.find(p=>p.id===cycle.id)?.name||'Escolher ficha'):'A → B → C → A, sem dias fixos'}</small></span>
        <span className="lime">{cycle?'Editar':'Configurar'}</span>
      </button>
      {editingCycle&&<Schedule abc day={dayIndex(Date.now())} onClose={()=>editCycle(false)}/>}
      <div className="wrap controls">
        <Segments options={[['mine','Minhas fichas'],['favorites','Favoritas'],['archived','Arquivo'],...(reviewed?[['presets','Prontas']]:[])]} value={tab} onChange={set}/>
        <Import />
        <ExportPlans />
        <button className="secondary" onClick={() => go('library')}>
          <BookOpen />
          Biblioteca
        </button>
      </div>
      <Finder value={q} onChange={filter} placeholder="Buscar treino, exercício ou músculo" />
      {tab === 'presets' &&
        (reviewed ? (
          <Choice aria-label="Categoria" value={tag} onChange={(e) => category(e.target.value)}>
            <option value="">Todas as categorias</option>
            {[...new Set(presets.flatMap(traits))].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Choice>
        ) : (
          <small>Modelos em revisão. Crie sua própria ficha ou importe um treino.</small>
        ))}
      {list.length ? (
        <div className="grid2">
          {list.map((p) => (
            <PlanCard p={p} key={p.id} onClick={() => go('detail', { plan: p })} />
          ))}
        </div>
      ) : (
        <Empty>
          {q
            ? 'Nenhuma ficha encontrada.'
            : reviewed ? 'Crie uma ficha ou personalize um dos treinos prontos.' : 'Crie sua primeira ficha ou importe o treino que já recebeu.'}
        </Empty>
      )}
    </div>
  )
}
export function Detail({ plan }) {
  const { data, go, patch, root, show, start, confirm, notify } = useApp(),
    [cal, setCal] = useState(false)
  const mine = data.plans.find((p) => p.id === plan.id)
  const p = mine || plan
  return (
    <div className="stack slim">
      <Head title="Ficha de treino" back />
      <Hero p={p} label={p.tag || 'Minha ficha'}>
        <button className="primary" disabled={!!p.archived} onClick={() => start(p)}>
          <Play fill="currentColor" />
          {p.archived?'Restaure a ficha para treinar':'Iniciar treino'}
        </button>
      </Hero>
      {p.tag && <small>{traits(p).join(' · ')}</small>}
      <div className="wrap even planTools">
        <ExportPlans plan={p} />
        <button className="secondary" onClick={() => go('editor', { plan: p })}>
          <PenLine />
          {mine ? 'Editar' : 'Personalizar'}
        </button>
        <button className="secondary" disabled={!!p.archived} onClick={() => go('agenda', { plan: p, create: true })}>
          <CalendarDays />
          Marcar treino
        </button>
        <button className="secondary" disabled={!!p.archived} onClick={() => setCal(true)}>
          <CalendarDays />
          Na semana
        </button>
        <button className="secondary" onClick={() => show('share', { plan: p })}>
          <Share2 />
          Compartilhar
        </button>
        {mine && (
          <>
            <button className="secondary" aria-pressed={data.favoritePlans?.includes(p.id)||false} onClick={()=>patch({favoritePlans:data.favoritePlans?.includes(p.id)?data.favoritePlans.filter(k=>k!==p.id):[...(data.favoritePlans||[]),p.id]})}><Star fill={data.favoritePlans?.includes(p.id)?'currentColor':'none'}/> {data.favoritePlans?.includes(p.id)?'Favorita':'Favoritar'}</button>
            <button className="secondary" onClick={()=>confirm(p.archived?'Restaurar ficha?':'Arquivar ficha?',p.archived?'Ela volta à lista de fichas.':'A ficha continuará salva, mas será removida da sua rotina semanal.',()=>{
              patch({plans:data.plans.map(t=>t.id===p.id?{...t,archived:!p.archived}:t),...(p.archived?{}:{week:data.week.map(k=>k===p.id?'':k)})})
              root('plans',{tab:p.archived?'mine':'archived'})
            })}><Archive/> {p.archived?'Restaurar':'Arquivar'}</button>
            <button
              className="secondary"
              onClick={() =>
                go('editor', { plan: { ...p, id: '', name: (p.name + ' (cópia)').slice(0, 60) } })
              }
            >
              <Copy />
              Duplicar
            </button>
            <Icon
              cls="danger"
              icon={Trash2}
              label="Excluir ficha"
              onClick={() =>
                confirm(
                  'Excluir esta ficha?',
                  'Os treinos já registrados ficam no histórico.',
                  () => {
                    patch({
                      plans: data.plans.filter((t) => t.id !== p.id),
                      week: data.week.map((id) => (id === p.id ? '' : id)),
                    })
                    root('plans', { tab: 'mine' })
                  },
                )
              }
            />
          </>
        )}
      </div>
      <div className="card rows">
        {p.items.map((x, i) => (
          <ExerciseRow x={x} key={i} number={i + 1} onClick={() => show('exercise', { x })} />
        ))}
      </div>
      {cal && <Schedule day={dayIndex(Date.now())} initial={p.id} onClose={() => setCal(false)} />}
    </div>
  )
}
export function ExerciseInfo({ x, close }) {
  const { data, patch, go, show } = useApp()
  const fav = data.favorites.includes(x.name),
    last = findLast(data.history, x),
    { active } = data
  return (
    <Modal title={x.name} onClose={close}>
      <Execution key={x.name} x={x} library />
      {catalog.some(item=>item.name===x.name)?<MuscleDetail x={x}/>:<div className="mapBox"><MapPic x={x}/></div>}
      <div className="row spread">
        <div>
          <b>{x.group}</b>
          <small>{Object.hasOwn(variants, x.name) ? variants[x.name].join(' · ') : x.gear}</small>
        </div>
        <Icon
          icon={Star}
          cls={fav ? 'filled' : ''}
          label={fav ? 'Remover favorito' : 'Favoritar'}
          onClick={() =>
            patch({
              favorites: fav
                ? data.favorites.filter((y) => y !== x.name)
                : [x.name, ...data.favorites],
            })
          }
        />
      </div>
      {!!data.unitEquipment?.length && (
        <small>
          {data.unitEquipment.some(
            (y) => norm(y).includes(norm(x.gear)) || norm(x.name).includes(norm(y)),
          )
            ? 'Equipamento relacionado na unidade'
            : 'Equipamento sem confirmação na unidade. Veja outras opções para a região.'}
        </small>
      )}

      {reviewed && (
        <>
          {!catalog.some(item=>item.name===x.name)&&<small>Participação secundária · {guidance(x).secondary}</small>}
          <p>{guidance(x).note}</p>
          <details>
            <summary>Outras opções para a região</summary>
            {catalog
              .filter((t) => t.group === x.group && t.name !== x.name && x.gear !== t.gear)
              .slice(0, 5)
              .map((t) => (
                <button
                  key={t.name}
                  className="secondary"
                  onClick={() => show('exercise', { x: t })}
                >
                  {t.name} · {t.gear}
                </button>
              ))}
          </details>
        </>
      )}
      {x.cue && <p>{x.cue}</p>}
      {x.sets && (
        <section className="stack tight">
          <b>
            {setLabel(x)} · {duration(x.rest)} de descanso
          </b>
          {x.sets.map(
            (s, i) =>
              s.note && (
                <small key={i}>
                  Série {i + 1} · {s.note}
                </small>
              ),
          )}
        </section>
      )}
      {last && (
        <div>
          <small>Último registro</small>
          <b>
            {performed(last)
              .map((s) => isTimed(last)?activityLabel(last,s):num(s.weight) + ' kg × ' + s.reps)
              .join(' · ')}
          </b>
        </div>
      )}
      <button
        className="primary"
        onClick={() => {
          close()
          go('editor', { plan: { name: '', items: [x.sets ? x : exercise(x)] } })
        }}
      >
        <Plus />
        Criar treino com este exercício
      </button>
      {data.plans.length > 0 && (
        <Choice
          defaultValue=""
          onChange={(e) => {
            const plan = data.plans.find((y) => y.id === e.target.value)
            if (plan) {
              close()
              go('editor', { plan: { ...plan, items: [...plan.items, x.sets ? x : exercise(x)] } })
            }
          }}
        >
          <option value="">Adicionar a uma ficha</option>
          {data.plans
            .filter((t) => t.items.length < 35)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
        </Choice>
      )}
    </Modal>
  )
}
function NewExercise({ onSave, back }) {
  const { data, patch } = useApp()
  const [name, setName] = useState(''),
    [group, setGroup] = useState('Peito'),
    [gear, setGear] = useState(''),
    [u, setUnit] = useState('rep'),
    [error, err] = useState('')
  const existing=[...data.custom,...catalog].find(x=>norm(x.name.trim())===norm(name.trim()))
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return err('Dê um nome ao exercício.')
        if(existing){return onSave(existing)}
        const x = { name: name.trim(), group, gear: gear.trim() || 'Livre', unit: u }
        patch({ custom: [x, ...data.custom] })
        onSave(x)
      }}
    >
      <small>Exercícios novos ficam exclusivamente na sua biblioteca pessoal, sincronizada entre os seus aparelhos. Não alteram o catálogo de outras pessoas.</small>
      <label>
        Nome do exercício
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
      </label>
      <label>
        Grupo muscular
        <Choice value={group} onChange={(e) => setGroup(e.target.value)}>
          {groups.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </Choice>
      </label>
      <label>
        Equipamento
        <input
          maxLength={30}
          value={gear}
          placeholder="Ex. Máquina"
          onChange={(e) => setGear(e.target.value)}
        />
      </label>
      <label>
        Meta por série
        <Choice value={u} onChange={(e) => setUnit(e.target.value)}>
          <option value="rep">Repetições</option>
          <option value="s">Segundos</option>
          <option value="min">Minutos</option>
        </Choice>
      </label>
      {existing&&<p className="attention">Esse exercício já existe na biblioteca. Confira o aparelho e o grupo antes de selecionar; use outro nome para uma variante pessoal distinta.</p>}
      {error && <p className="danger">{error}</p>}
      <button className="primary">
        <Save />
        {existing?'Usar exercício existente':'Salvar na minha biblioteca'}
      </button>
      <button type="button" className="secondary" onClick={back}>
        Cancelar
      </button>
    </form>
  )
}
export function Library({ onPick, initialGroup = '' }) {
  const { data, show } = useApp()
  const [q, setQ] = useState(''),
    [group, groupBy] = useState(initialGroup),
    [goal, setGoal] = useState(''),
    [gear, gearBy] = useState(''),
    [f, fav] = useState(false),
    [newItem, create] = useState(false),
    [count, more] = useState(30)
  const all = [...data.custom, ...catalog]
  const list = all.filter(
    (x) =>
      (!goal || objective(x) === goal) &&
      (!group || x.group === group) &&
      (!gear || gear === x.gear) &&
      (!f || data.favorites.includes(x.name)) &&
      norm(q)
        .split(/\s+/)
        .every((k) => norm([x.name, x.gear, x.group].join(' ')).includes(k)),
  )
  const pick = (x) => (onPick ? onPick(x) : show('exercise', { x }))
  if (newItem)
    return (
      <div className="slim stack">
        <h2>Novo exercício</h2>
        <NewExercise
          back={() => create(false)}
          onSave={(x) => {
            create(false)
            setQ(x.name)
            groupBy('')
            gearBy('')
            fav(false)
            setGoal('')
            pick(x)
          }}
        />
      </div>
    )
  return (
    <div className="stack">
      {!onPick && <Head title="Biblioteca" kicker={all.length + ' exercícios'} back />}
      <Finder value={q} onChange={setQ} placeholder="Buscar exercício" />
      <Choice
        aria-label="Objetivo do exercício"
        value={goal}
        onChange={(e) => setGoal(e.target.value)}
      >
        <option value="">Todos os objetivos</option>
        {[...new Set(all.map(objective))].map((t) => (
          <option key={t}>{t}</option>
        ))}
      </Choice>
      <div className="row filters">
        <Choice aria-label="Grupo" value={group} onChange={(e) => groupBy(e.target.value)}>
          <option value="">Músculo</option>
          {groups.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </Choice>
        <Choice aria-label="Equipamento" value={gear} onChange={(e) => gearBy(e.target.value)}>
          <option value="">Aparelho</option>
          {[...new Set(all.map((x) => x.gear))].map((g) => (
            <option key={g}>{g}</option>
          ))}
        </Choice>
        <Icon
          label="Favoritos"
          icon={Star}
          cls={f ? 'filled' : ''}
          aria-pressed={f}
          onClick={() => fav(!f)}
        />
      </div>
      <div className="row spread">
        <small>{list.length} resultados</small>
        <button className="link" onClick={() => create(true)}>
          <Plus />
          Novo exercício
        </button>
      </div>
      <div className={'card rows ' + (!onPick ? 'double' : '')}>
        {list.slice(0, count).map((x) => (
          <ExerciseRow
            key={x.name}
            x={x}
            onClick={() => pick(x)}
            end={onPick ? <Plus className="lime" /> : null}
          />
        ))}
      </div>
      {!list.length && <Empty>Tente outro nome ou filtro.</Empty>}
      {list.length > count && (
        <button className="secondary" onClick={() => more(count + 30)}>
          Ver mais
        </button>
      )}
    </div>
  )
}
function EditItem({ x, change, remove }) {
  const set = (i, s) => change({ sets: x.sets.map((v, k) => (i === k ? { ...v, ...s } : v)) })
  return (
    <div className="stack smallgap inset">
      {Object.hasOwn(variants, x.name) && (
        <Segments
          value={x.variant || variants[x.name][0]}
          options={variants[x.name].map((s) => [s, s])}
          onChange={(variant) => change({ variant })}
        />
      )}
      <div className="row spread">
        <b>Meta em {unit(x)}</b>
        <button
          className="link"
          onClick={() => change({ sets: x.sets.map(() => ({ ...x.sets[0] })) })}
        >
          Repetir 1ª
        </button>
      </div>
      <div className="editSet">
        <small>Nº</small>
        <small>Mín.</small>
        <small>Máx.</small>
        <small>Observação</small>
      </div>
      {x.sets.map((v, i) => (
        <React.Fragment key={i}><div className="editSet">
          <b>{i + 1}</b>
          {freeReps(v) ? <button type="button" className="link" style={{gridColumn:'span 2'}}
            aria-label={'Livre · definir meta da série '+(i+1)}
            onClick={()=>set(i,{min:'',max:'',note:setNote(v)})}>Livre ✎</button> : ['min', 'max'].map((k) => (
            <input
              key={k}
              aria-label={(k === 'min' ? 'Mínimo' : 'Máximo') + ' série ' + (i + 1)}
              type="number"
              inputMode="numeric"
              min="1"
              max="9999"
              value={v[k]}
              onChange={(e) => {
                const val = e.target.value === '' ? '' : +e.target.value
                set(
                  i,
                  k === 'min' && (v.min === v.max || val > v.max)
                    ? { min: val, max: val }
                    : { [k]: val },
                )
              }}
            />
          ))}
          <input
            aria-label={'Observação da série ' + (i + 1)}
            placeholder="Opcional"
            value={setNote(v)}
            maxLength={freeReps(v)?112:120}
            onChange={(e) => set(i, { note: (freeReps(v)?'[Livre] ':'')+e.target.value })}
          />
          <Icon
            icon={X}
            label="Remover série"
            disabled={x.sets.length === 1}
            onClick={() => change({ sets: x.sets.filter((_, k) => k !== i) })}
          />
        </div>{isTimed(x)?<MetricInputs x={x} value={v.metrics||{}} onChange={metrics=>set(i,{metrics})}/>:<label className="prime-check"><input type="checkbox" checked={isWarm(v)} disabled={freeReps(v)} onChange={e=>set(i,{warm:e.target.checked})}/><span>Série {i+1} de aquecimento</span></label>}</React.Fragment>
      ))}
      <button
        className="secondary"
        disabled={x.sets.length >= 15}
        onClick={() => change({ sets: [...x.sets, { ...x.sets.at(-1) }] })}
      >
        <Plus />
        {isTimed(x)?"Adicionar bloco / intervalo":"Adicionar série"}
      </button>
      <label className="row spread">
        Descanso em segundos
        <input
          style={{ maxWidth: 100 }}
          aria-label="Descanso"
          type="number"
          min="0"
          max="600"
          inputMode="numeric"
          value={x.rest}
          onChange={(e) => change({ rest: e.target.value === '' ? '' : +e.target.value })}
        />
      </label>
      {x.unit === 'rep' && (
        <Toggle
          label="Repetições por lado"
          value={x.sides}
          onChange={(sides) => change({ sides })}
        />
      )}
      <Toggle
        label="Exercício opcional"
        value={x.optional}
        onChange={(optional) => change({ optional })}
      />
      <label>
        Instruções
        <textarea
          maxLength={210}
          value={x.cue || ''}
          placeholder="Anote ajustes e dicas"
          onChange={(e) => change({ cue: e.target.value })}
        />
      </label>
      <button className="danger link" onClick={remove}>
        <Trash2 />
        Remover exercício
      </button>
    </div>
  )
}
export function Editor({ plan }) {
  const { data, patch, notify, root, confirm, pop,id } = useApp()
  const [quick,openQuick]=useState(null)
  const [template,remember]=useState({targets:['15','8–10','6–8'],warm:true,note:''})
  const [undo,keep]=useState(null)
  const mine = data.plans.some((p) => p.id === plan?.id)
  // Local drafts are account-specific and never overwrite the saved ficha by themselves.
  const key='prime.plan-draft.v1.'+id+'.'+(plan?.id||plan?.name||'new')
  const [draft]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(key)||'null')}catch{return null}})
  const [name, setName] = useState(draft?.name ?? plan?.name ?? ''),
    [items, set] = useState(draft?.items ?? plan?.items ?? []),
    [picker, pick] = useState(false),
    [swap, setSwap] = useState(null),
    [idx, expand] = useState(plan?.items.length === 1 ? 0 : -1),
    [dragging,setDragging]=useState(-1)
  useEffect(()=>{try{sessionStorage.setItem(key,JSON.stringify({name,items}))}catch{}},[name,items,key])
  function forgetDraft(){try{sessionStorage.removeItem(key)}catch{}}
  const edit = (i, v) => set(items.map((x, k) => (i === k ? { ...x, ...v } : x)))
  const move = (i, d) => reorder(i, i+d)
  function reorder(from,to) {
    if(from<0||to<0||from>=items.length||to>=items.length||from===to)return
    const next = reorderExercises(items,from,to)
    set(next)
    expand(to)
    if (next.some(x => !items.includes(x))) notify('Aquecimento transferido para o primeiro exercício de '+items[from].group)
  }
  function store() {
    if (!name.trim()) return notify('Dê um nome ao treino.')
    if (!items.length) return notify('Inclua pelo menos um exercício.')
    const p = cleanPlan({ name, items },{privateTargets:true})
    if (!p)
      return notify(
        'Use metas de 1 a 9999, máximo igual ou maior que o mínimo e descanso de 0 a 600 segundos.',
      )
    p.id = mine ? plan.id : uid()
    if(mine && plan.archived)p.archived=true
    forgetDraft()
    const current=mine && data.active?.planId===p.id
    const active=current?refreshSession(data.active,p):null
    patch({ plans: [p, ...data.plans.filter((t) => t.id !== p.id)], ...(active?{active}:{}) })
    root('detail', { plan: p })
    notify(active?'Ficha e treino em andamento atualizados':current?'Ficha salva. Há dados em edição no treino aberto. Use Atualizar treino de hoje após concluir a série.':'Ficha salva em Meus treinos')
  }
  return (
    <div className="slim stack">
      <Head
        title={mine ? 'Editar treino' : 'Criar treino'}
        back={() =>
          confirm('Sair da edição?', 'O rascunho permanece nesta aba para retomar depois.', pop)
        }
        action={
          <button className="primary" onClick={store}>
            <Check />
            Salvar
          </button>
        }
      />
      {draft&&<div className="row spread"><small>Rascunho recuperado desta aba.</small><button className="link danger" onClick={()=>confirm('Descartar rascunho?','A ficha salva não será alterada.',()=>{forgetDraft();setName(plan?.name||'');set(plan?.items||[]);notify('Rascunho descartado')})}>Descartar</button></div>}
      <label>
        Nome do treino
        <input
          value={name}
          maxLength={60}
          placeholder="Ex. Pernas A"
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <div className="row spread">
        <h2>Exercícios ({items.length})</h2>
        <button className="link" disabled={items.length >= 35} onClick={() => pick(true)}>
          <Plus />
          Adicionar
        </button>
      </div>
      {items.filter(supportsProgression).length>1 && <button type="button" className="secondary" onClick={()=>openQuick(-1)}>Preencher séries em grupo</button>}
      {undo?.after===items && <div className="row spread" role="status"><small>Séries preenchidas</small><button type="button" className="link" onClick={()=>{set(undo.before);keep(null)}}>Desfazer</button></div>}
      {quick!==null&&<QuickSets items={items} index={quick} template={template} onClose={()=>openQuick(null)} onApply={(indices,sets,next)=>{
        const after=applyProgression(items,indices,sets)
        keep({before:items,after})
        remember(next)
        set(after)
        openQuick(null)
        if(indices.length===1)expand(indices[0])
        notify('Séries preenchidas. Salve o treino para confirmar.')
      }}/>}
      {items.map((x, i) => (
        <div key={i} id={'item-' + i} className="card editCard" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();reorder(dragging,i);setDragging(-1)}}>
          <div className="row">
            <button className="row grow left" onClick={() => expand(idx === i ? -1 : i)}>
              <span className="thumb">
                <MapPic x={x} />
              </span>
              <span className="grow">
                <b>{x.name}</b>
                <small>{setLabel(x)}</small>
              </span>
              {idx === i ? <ChevronUp /> : <ChevronDown />}
            </button>
            <div className="row tight">
              <span draggable onDragStart={e=>{setDragging(i);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i))}} onDragEnd={()=>setDragging(-1)} title="Arraste para reorganizar" aria-hidden="true" style={{cursor:'grab',display:'inline-flex'}}><GripVertical size={18}/></span>
              <Icon icon={ArrowUp} disabled={!i} label="Subir" onClick={() => move(i, -1)} />
              <Icon
                icon={ArrowDown}
                disabled={i === items.length - 1}
                label="Descer"
                onClick={() => move(i, 1)}
              />
            </div>
          </div>
          {idx===i&&supportsProgression(x)&&<button type="button" className="secondary" onClick={()=>openQuick(i)}>Preencher séries · Leve, moderada e pesada</button>}
          {idx===i&&<button className="secondary" onClick={()=>setSwap(i)}><Repeat2/> Trocar exercício</button>}
          {idx === i && (
            <EditItem
              x={x}
              change={(v) => edit(i, v)}
              remove={() => {
                set(items.filter((_, k) => k !== i))
                expand(-1)
              }}
            />
          )}
        </div>
      ))}
      {!items.length && (
        <Empty>Escolha um exercício e ajuste as séries, as metas e o descanso.</Empty>
      )}
      <button className="secondary" disabled={items.length >= 35} onClick={() => pick(true)}>
        <Plus />
        Adicionar exercício
      </button>
      {!!items.length && (
        <button className="primary" onClick={store}>
          Salvar treino
        </button>
      )}
      {swap!==null&&<Modal big title="Trocar exercício" onClose={()=>setSwap(null)}>
        <p>Substituir {items[swap].name}. Confira as metas antes de salvar.</p>
        <Library onPick={item=>{
          set(items.map((x,k)=>k===swap?replacement(x,item):x))
          setSwap(null)
        }}/>
      </Modal>}
      {picker && (
        <Modal big title="Adicionar exercício" onClose={() => pick(false)}>
          <Library
            onPick={(x) => {
              set([...items, exercise(x)])
              expand(items.length)
              pick(false)
              setTimeout(
                () =>
                  document
                    .getElementById('item-' + items.length)
                    ?.scrollIntoView({ block: 'start' }),
                60,
              )
            }}
          />
        </Modal>
      )}
    </div>
  )
}

