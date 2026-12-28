import { ImportPlansFile } from './PlanFiles.jsx'
import React, { useEffect, useState } from 'react'
import { PromptBuilder } from './PromptBuilder.jsx'
import { Choice } from './Choice.jsx'
import { Plus, ClipboardList } from 'lucide-react'
import {
  useApp,
  Head,
  Empty,
  Finder,
  Modal,
  Segments,
  ExerciseRow,
  download,
} from './ui.jsx'
import { demo } from './store.js'
import { catalog, groups, norm, num, estimates, cleanPlan, uid, setLabel, duration } from './core.js'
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
  const {data,go,plans,show}=useApp()
  const [q,set]=useState(''),[type,choose]=useState('all'),[limit,more]=useState(30)
  const term=norm(q.trim())
  const xs=[...data.custom,...catalog].filter(x=>norm([x.name,x.gear,x.group].join(' ')).includes(term))
  const list=plans.filter(p=>norm([p.name,...p.items.map(x=>x.name)].join(' ')).includes(term))
  return <div className="stack slim">
    <Head back title="Pesquisar treinos"/>
    <Finder value={q} onChange={v=>{set(v);more(30)}} placeholder="Exercício, ficha ou aparelho"/>
    <Segments options={[['all','Tudo'],['plans','Fichas'],['exercise','Exercícios']]} value={type} onChange={t=>{choose(t);more(30)}}/>
    {term.length<2?<Empty>Digite duas letras para buscar fichas, máquinas e exercícios.</Empty>:<>
      {type!=='exercise'&&<section className="stack"><h2>Fichas · {list.length}</h2>{list.length?list.slice(0,limit).map(p=><button className="secondary" key={p.id} onClick={()=>go('detail',{plan:p})}>{p.name}</button>):<small>Nenhuma ficha encontrada.</small>}</section>}
      {type!=='plans'&&<section className="stack"><h2>Exercícios · {xs.length}</h2>{xs.length?<div className="card rows">{xs.slice(0,limit).map((x,i)=><ExerciseRow key={x.name+'-'+i} x={x} onClick={()=>show('exercise',{x})}/>)}</div>:<small>Nenhum exercício encontrado. Tente outro nome ou aparelho.</small>}</section>}
      {(type!=='plans'&&xs.length>limit||type!=='exercise'&&list.length>limit)&&<button className="secondary" onClick={()=>more(l=>l+30)}>Ver mais</button>}
    </>}
    <button className="link" onClick={()=>go('social',{tab:'people'})}>Pesquisar pessoas na comunidade</button>
  </div>
}
export function Import() {
  const { data, go, patch, notify, confirm } = useApp(),
    [open, set] = useState(false),
    [text, write] = useState(''),
    [partial, setPartial] = useState(false),
    [mode,setMode]=useState('choose'),
    [customRow, setCustomRow]=useState(null),
    [customGroup, setCustomGroup]=useState(''),
    [customGear, setCustomGear]=useState(''),
    [customUnit, setCustomUnit]=useState('rep'),
    [assignWeek, setAssignWeek]=useState(false)
  const { items, errors, plans, rows, recovery } = parseWorkout(text, data.custom)
  const recognized = plans.filter(p=>p.items.length)
  const ready=items.length>0 && (!errors.length||partial)
  function createPersonal(row) {
    setCustomRow(row);setCustomGroup('');setCustomGear('');setCustomUnit('rep')
  }
  function savePersonal() {
    if(!customRow?.name || !customGroup || !customGear.trim())return
    if(customRow.name.trim().length>80){notify('Use um nome de até 80 caracteres no texto da ficha.');return}
    if([...catalog,...data.custom].some(x=>norm(x.name.trim())===norm(customRow.name.trim()))) {
      notify('Já existe um exercício com este nome. Escolha a variante existente.');return
    }
    const x={name:customRow.name.trim().slice(0,80),group:customGroup,gear:customGear.trim().slice(0,30),unit:customUnit,body:customGear.toLowerCase()==='peso corporal'}
    patch({custom:[...data.custom,x]});setCustomRow(null);setPartial(false)
    notify('Exercício salvo na sua biblioteca pessoal.')
  }
  function replaceName(row, name, same=false) {
    // Replace only the original name, preserving the rest of the text for review.
    const lines=text.split(/\r?\n/), targets=same?rows.filter(r=>r.name===row.name&&r.error===row.error):[row]
    for(const candidate of targets) {
      const raw=lines[candidate.index]
      if(raw.includes('|')){
        const cells=raw.split('|'),first=candidate.nameColumn==null?-1:candidate.nameColumn+(raw.trim().startsWith('|')?1:0)
        if(first>=0)cells[first]=' '+name+' '
        lines[candidate.index]=cells.join('|')
      }else{
        const m=raw.match(/^(\s*(?:(?:[-*•▪]|\d+[.)])\s+)?)(.*?)(\s*[:–—-]\s*|\s+)(\d+\s*(?:[x×✕]|s[eé]ries?|min(?:utos?)?|m\b|seg(?:undos?)?|s\b).*)$/i)
        if(!m)continue
        lines[candidate.index]=m[1]+name+m[3]+m[4]
      }
    }
    write(lines.join('\n'));setPartial(false)
  }
  function saveAll() {
    const clean=recognized.map(p=>cleanPlan(p))
    if(!ready || (assignWeek&&errors.length)){notify('Resolva as linhas pendentes antes de atualizar a semana.');return}
    if(clean.some(p=>!p))return notify('Revise os nomes e as metas antes de salvar.')
    confirm('Salvar '+clean.length+' fichas?', (errors.length?errors.length+' linhas não reconhecidas serão deixadas de fora. ':'')+'Os treinos existentes não serão alterados. '+(assignWeek?'A rotina semanal será atualizada nos dias identificados.':'Organize os dias na agenda depois.'),()=>{
      const prepared=clean.map(p=>({...p,id:uid()}))
      const week=[...data.week]
      if(assignWeek) {
        const dayNames=['segunda','terca','quarta','quinta','sexta','sabado','domingo']
        for(const p of prepared) {
          const key=norm(p.name).split(/[\s:–—-]/)[0],idx=dayNames.indexOf(key)
          if(idx>=0)week[idx]=p.id
        }
        for (const section of recovery){
          const title=norm(section.name)
          for(const [idx,key] of dayNames.entries()) if(new RegExp('\\b'+key+'\\b').test(title)&&!prepared.some(p=>norm(p.name).startsWith(key)))week[idx]=''
        }
      }
      patch({plans:[...prepared,...data.plans],...(assignWeek?{week}:{})})
      set(false);write('');setPartial(false);notify(clean.length+' fichas salvas em Meus treinos')
    })
  }
  return <>
      <button className="secondary" onClick={() => {setMode(text.trim()?'paste':'choose');set(true)}}><ClipboardList/> Importar</button>
      {open && <Modal big title="Importar treino" onClose={() => set(false)}>
          {mode==='choose'?<div className="stack importChoices">
            <ImportPlansFile onClose={()=>set(false)}/>
            <button className="importOption" onClick={()=>setMode('prompt')}><Plus/><span><b>Criar treino com o ChatGPT</b><small>Informe seu objetivo e sua rotina. Copie um prompt compatível com o PRIME.</small></span></button>
            <button className="importOption" onClick={()=>setMode('paste')}><ClipboardList/><span><b>Já tenho um treino</b><small>Cole e revise a ficha antes de salvar.</small></span></button>
          </div>:mode==='prompt'?<PromptBuilder onBack={()=>setMode('paste')}/>:<>
          <button className="link" onClick={()=>setMode('choose')}>Opções de importação</button><div className="row spread"><b>Colar ficha</b><button className="link" onClick={()=>setMode('prompt')}>Criar prompt</button></div>
          <p>Cole uma ficha ou vários dias. Confira os exercícios e as metas antes de salvar.</p>
          <label>Texto do treino<textarea maxLength={18000} rows={7}
            placeholder={'Segunda: Peito\n- Supino reto 3×12 (90 s)\nTerça: Pernas\n| Exercício | Séries | Reps | Descanso |\n| Leg press horizontal | 3 | 8–12 | 2 min |'}
            value={text} onChange={e=>{write(e.target.value);setPartial(false);setAssignWeek(false);setCustomRow(null)}}/></label>
          {text.trim() && <>
            <div className="row spread"><b>{items.length} exercícios · {items.reduce((n,x)=>n+x.sets.length,0)} séries</b><small>{errors.length} para conferir</small></div>
            {recovery.map(r=><section className="import-preview" key={'recovery-'+r.index}><h3>{r.name}</h3><small>Dia(s) de recuperação, sem ficha obrigatória.</small>{r.lines.map((line,i)=><p key={i}>{line}</p>)}</section>)}
            {rows.some(r=>r.defaultRest)&&<small>Descanso não informado: 90 s para musculação, sem pausa automática no cardio. Confira a prévia.</small>}
            {plans.map((p,i)=><section className="import-preview" key={i}>
              <h3>{p.name}</h3>
              {p.rows.map(r=>r.item?<div key={r.index} className="import-row">
                <div><b>{r.item.name}</b><small>{setLabel(r.item)} · {duration(r.item.rest)} de descanso{r.defaultRest?' (padrão)':''}{r.alias?' · nome normalizado':''}</small>
                  {r.item.sets.map((s,i)=>s.note&&<small key={i}>Série {i+1}: {s.note}</small>)}</div>
              </div>:<div key={r.index} className="import-row import-error"><b>Linha {r.index+1}: {r.raw}</b><small className="danger">{r.error}</small>
                  {!!r.suggestions?.length&&<div className="stack">{r.suggestions.map(name=><div className="wrap" key={name}><button type="button" className="soft" onClick={()=>replaceName(r,name)}>{name}</button>{rows.filter(x=>x.error&&x.name===r.name).length>1&&<button type="button" className="link" onClick={()=>replaceName(r,name,true)}>Usar em todas as ocorrências</button>}</div>)}</div>}
                  {r.name&&!([...catalog,...data.custom].some(x=>norm(x.name)===norm(r.name)))&&<button type="button" className="link" onClick={()=>createPersonal(r)}><Plus/> Cadastrar exercício pessoal</button>}
                  {customRow?.index===r.index&&<div className="stack"><small>Disponível somente na sua conta. Confirme o aparelho e o grupo antes de salvar.</small>
                    <label>Grupo muscular<Choice value={customGroup} onChange={e=>setCustomGroup(e.target.value)}><option value="">Escolher grupo</option>{groups.map(g=><option key={g}>{g}</option>)}</Choice></label>
                    <label>Equipamento<input value={customGear} maxLength={30} onChange={e=>setCustomGear(e.target.value)} placeholder="Ex.: Máquina articulada"/></label>
                    <label>Meta<Choice value={customUnit} onChange={e=>setCustomUnit(e.target.value)}><option value="rep">Repetições</option><option value="s">Segundos</option><option value="min">Minutos</option></Choice></label>
                    <button className="primary" type="button" disabled={!customGroup||!customGear.trim()} onClick={savePersonal}>Salvar na minha biblioteca</button><button className="link" type="button" onClick={()=>setCustomRow(null)}>Cancelar</button>
                  </div>}
                </div>)}
            </section>)}
            {recognized.length>1&&<label className="prime-check"><input type="checkbox" disabled={!!errors.length} checked={assignWeek&&!errors.length} onChange={e=>setAssignWeek(e.target.checked)}/><span>Atualizar também minha semana com os dias reconhecidos (incluindo recuperação).</span></label>}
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

