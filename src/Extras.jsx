import React, { useEffect, useState } from 'react'
import {NewExercise} from './Plans.jsx'
import { PromptBuilder } from './PromptBuilder.jsx'
import { Plus, ClipboardList } from 'lucide-react'
import {
  useApp,
  Head,
  Empty,
  Finder,
  Modal,
  Segments,
  ExerciseRow,
  Avatar,
  download,
} from './ui.jsx'
import { demo, network, reason } from './store.js'
import { catalog, norm, num, estimates, cleanPlan, uid, setLabel, duration } from './core.js'
import { parseWorkout, compare } from './training.js'
export const reviewed = demo || import.meta.env.VITE_CONTENT_REVIEWED === 'yes'
export function Updates() {
  const { page, data, status } = useApp()
  const [next, set] = useState(false)
  useEffect(() => {
    const change = () => set(true)
    window.addEventListener('prime-upgrade', change)
    if (!demo)
      navigator.serviceWorker
        ?.getRegistration()
        .then((r) => r?.waiting && change())
        .catch(() => {})
    return () => window.removeEventListener('prime-upgrade', change)
  }, [])
  if (!next || page === 'active' || page === 'editor' || data.active || status !== 'Sincronizado')
    return null
  return (
    <button
      className="warning"
      onClick={async () => {
        const r = await navigator.serviceWorker.getRegistration()
        if (!r?.waiting) return location.reload()
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
          once: true,
        })
        r.waiting.postMessage('prime-upgrade')
      }}
    >
      Nova versão disponível · Atualizar agora
    </button>
  )
}
export function SearchAll() {
  const { data, id, go, plans, show } = useApp(),
    [q, set] = useState(''),
    [people, load] = useState([]),
    [state, say] = useState('')
  const term = norm(q)
  useEffect(() => {
    let live = true
    load([])
    say('')
    if (term.length < 2) return
    say('Buscando pessoas…')
    const t = setTimeout(
      () =>
        network(id, 'people', term)
          .then((x) => {
            if (live) {
              load(x.people)
              say('')
            }
          })
          .catch((e) => live && say(reason(e))),
      320,
    )
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [term])
  const xs = [...catalog, ...data.custom].filter((x) =>
    norm([x.name, x.gear, x.group].join(' ')).includes(term),
  )
  const list = plans.filter((p) =>
    norm([p.name, ...p.items.map((x) => x.name)].join(' ')).includes(term),
  )
  return (
    <div className="stack slim">
      <Head back title="Pesquisar" />
      <Finder value={q} onChange={set} placeholder="Exercício, ficha ou pessoa" />
      {term.length < 2 ? (
        <Empty>Digite pelo menos duas letras.</Empty>
      ) : (
        <>
          <h2>Fichas · {list.length}</h2>
          {list.map((p) => (
            <button className="secondary" key={p.id} onClick={() => go('detail', { plan: p })}>
              {p.name}
            </button>
          ))}
          <h2>Pessoas · {people.length}</h2>
          {state && <small>{state}</small>}
          {people.map((p) => (
            <button
              key={p.id}
              className="row card"
              onClick={() => go('social', { tab: 'people', initialQuery: p.handle })}
            >
              <Avatar p={p} />
              {p.name}
            </button>
          ))}
          <h2>Exercícios · {xs.length}</h2>
          <div className="card rows">
            {xs.map((x) => (
              <ExerciseRow key={x.name} x={x} onClick={() => show('exercise', { x })} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
export function Import() {
  const { data, go, patch, notify, confirm } = useApp(),
    [open, set] = useState(false),
    [text, write] = useState(''),
    [partial, setPartial] = useState(false),
    [mode,setMode]=useState('choose')
  const [custom,setCustom]=useState(null)
  const { items, errors, plans, rows, recovery } = parseWorkout(text, data.custom)
  const recognized = plans.filter(p=>p.items.length)
  const ready=items.length>0 && (!errors.length||partial)
  function replaceName(row, name) {
    // Replace only the original name, preserving the rest of the text for review.
    const lines=text.split(/\r?\n/),raw=lines[row.index]
    if(raw.includes('|')){
      const cells=raw.split('|'),first=row.nameColumn==null?-1:row.nameColumn+(raw.trim().startsWith('|')?1:0)
      if(first>=0)cells[first]=' '+name+' '
      lines[row.index]=cells.join('|')
    }else{
      const m=raw.match(/^(\s*(?:(?:[-*•▪]|\d+[.)])\s+)?)(.*?)(\s*[:–—-]\s*|\s+)(\d+\s*(?:[x×✕]|s[eé]ries?|min(?:utos?)?|m\b|seg(?:undos?)?|s\b).*)$/i)
      if(!m)return
      lines[row.index]=m[1]+name+m[3]+m[4]
    }
    write(lines.join('\n'));setPartial(false)
  }
  function saveAll() {
    const clean=recognized.map(p=>cleanPlan(p))
    if(clean.some(p=>!p))return notify('Revise os nomes e as metas antes de salvar.')
    confirm('Salvar '+clean.length+' fichas?', (errors.length?errors.length+' linhas não reconhecidas serão deixadas de fora. ':'')+'Os treinos existentes não serão alterados. Organize os dias na agenda depois.',()=>{
      patch({plans:[...clean.map(p=>({...p,id:uid()})),...data.plans]})
      set(false);write('');setPartial(false);notify(clean.length+' fichas salvas em Meus treinos')
    })
  }
  return <>
      <button className="secondary" onClick={() => {setMode(text.trim()?'paste':'choose');set(true)}}><ClipboardList/> Importar texto</button>
      {custom&&<Modal title="Novo exercício" onClose={()=>setCustom(null)}><NewExercise initialName={custom.unknown} back={()=>setCustom(null)} onSave={x=>{replaceName(custom,x.name);setCustom(null)}}/></Modal>}
      {open && !custom && <Modal big title="Importar treino" onClose={() => set(false)}>
          {mode==='choose'?<div className="stack importChoices">
            <button className="importOption" onClick={()=>setMode('prompt')}><Plus/><span><b>Criar treino com o ChatGPT</b><small>Informe seu objetivo e sua rotina. Copie um prompt compatível com o PRIME.</small></span></button>
            <button className="importOption" onClick={()=>setMode('paste')}><ClipboardList/><span><b>Já tenho um treino</b><small>Cole e revise a ficha antes de salvar.</small></span></button>
          </div>:mode==='prompt'?<PromptBuilder onBack={()=>setMode('paste')}/>:<>
          <div className="row spread"><b>Colar ficha</b><button className="link" onClick={()=>setMode('prompt')}>Criar prompt</button></div>
          <p>Cole uma ficha ou vários dias. Confira os exercícios e as metas antes de salvar.</p>
          <label>Texto do treino<textarea maxLength={18000} rows={7}
            placeholder={'Segunda: Peito\n- Supino reto 3×12 (90 s)\nTerça: Pernas\n| Exercício | Séries | Reps | Descanso |\n| Leg press horizontal | 3 | 8–12 | 2 min |'}
            value={text} onChange={e=>{write(e.target.value);setPartial(false)}}/></label>
          {text.trim() && <>
            <div className="row spread"><b>{items.length} exercícios reconhecidos</b><small>{errors.length} para conferir</small></div>
            {recovery.map((day,i)=><p key={i}><b>{day.name}</b> {day.notes.join(' ')} <small>Fica fora das fichas.</small></p>)}
            {rows.some(r=>r.item?.sets.some(s=>/falha/i.test(s.note)))&&<p>“Até a falha” foi mantido como anotação da ficha. Confirme o esforço com quem orienta seu treino.</p>}
            {rows.some(r=>r.defaultRest)&&<small>Descanso não informado: 90 s (padrão PRIME), marcado na prévia para você revisar.</small>}
            {plans.map((p,i)=><section className="import-preview" key={i}>
              <h3>{p.name}</h3>
              {p.rows.map(r=>r.item?<div key={r.index} className="import-row">
                <div><b>{r.item.name}</b><small>{setLabel(r.item)} · {duration(r.item.rest)} de descanso{r.defaultRest?' (padrão)':''}{r.alias?' · nome normalizado':''}</small>
                  {r.item.sets.map((s,i)=>s.note&&<small key={i}>Série {i+1}: {s.note}</small>)}</div>
              </div>:<div key={r.index} className="import-row import-error"><b>Linha {r.index+1}: {r.raw}</b><small className="danger">{r.error}</small>
                  {r.unknown&&<button className="link" onClick={()=>setCustom(r)}>Cadastrar na minha biblioteca</button>}
                  {!!r.suggestions?.length&&<div className="wrap">{r.suggestions.map(name=><button type="button" key={name} className="soft" onClick={()=>replaceName(r,name)}>{name}</button>)}</div>}
                </div>)}
            </section>)}
            {!!errors.length&&!!items.length&&<label className="prime-check"><input type="checkbox" checked={partial} onChange={e=>setPartial(e.target.checked)}/><span>Importar apenas os exercícios reconhecidos ({errors.length} linhas ficarão de fora).</span></label>}
          </>}
          {recognized.length===1?<button className="primary" disabled={!ready} onClick={()=>{set(false);go('editor',{plan:{name:recognized[0].name,items:recognized[0].items}})}}>Revisar ficha</button>
           : <button className="primary" disabled={!ready} onClick={saveAll}>Salvar {recognized.length||''} fichas</button>}
          </>}
        </Modal>}
    </>
}
export function Comparison() {
  const { data } = useApp(),
    [days, change] = useState(7)
  const [a, b] = compare(data.history, days)
  return (
    <details className="card">
      <summary>Comparar períodos</summary>
      <div className="stack">
        <Segments
          value={days}
          options={[
            [7, '7 dias'],
            [30, '30 dias'],
          ]}
          onChange={change}
        />
        <small>
          Últimos {days} dias e {days} dias anteriores. Volume externo ajustado por tipo de carga,
          sem aquecimento.
        </small>
        <div className="report">
          <b>Medida</b>
          <b>Atual</b>
          <b>Anterior</b>
          {[...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => (
            <React.Fragment key={k}>
              <span>{k}</span>
              <b>{num(a[k] || 0)}</b>
              <span>{num(b[k] || 0)}</span>
            </React.Fragment>
          ))}
        </div>
        <button
          className="secondary"
          onClick={() =>
            download(
              'PRIME-periodos.json',
              JSON.stringify({ dias: days, atual: a, anterior: b }, null, 2),
            )
          }
        >
          Exportar comparação
        </button>
      </div>
    </details>
  )
}
export function traits(p) {
  return [
    p.tag === 'Em casa' ? 'Em casa' : 'Academia',
    ['A', 'B', 'I'].includes(p.id) ? 'Intermediário' : 'Básico',
    p.id === 'J' ? 'Condicionamento' : p.id === 'H' ? 'Resistência' : 'Força',
    estimates(p) < 30 ? 'Menos de 30 min' : '30 min ou mais',
  ]
}
