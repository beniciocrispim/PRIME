import React from 'react'
import {Choice} from './Choice.jsx'
import { measure,cleanMetrics,cleanActivity,activityTotals,cardioRecord } from './cardio.js'
import { clock } from './core.js'
export function MetricInputs({x,value={},onChange,disabled=false}){
 const m=measure(x)
 return <fieldset disabled={disabled} className="stack smallgap">{m.mode&&<label>Modalidade<Choice value={value.mode||''} onChange={e=>onChange({...value,mode:e.target.value})}><option value="">Não informada</option><option value="walk">Caminhada</option><option value="run">Corrida</option><option value="mixed">Misto</option></Choice></label>}{m.fields.map(f=><label key={f.key}>{f.label} ({f.unit})<input type="number" inputMode="decimal" min={f.min} max={f.max} step={f.step} value={value[f.key]??''} onChange={e=>onChange({...value,[f.key]:e.target.value})} placeholder="Opcional"/></label>)}</fieldset>
}
const empty=(metrics={})=>({metrics,segments:[],ms:0,startedAt:null,actualDistance:''})
export function ActivityPanel({x,s,now,log,commit,notify,editing=false}){
 const m=measure(x),existing=s.done||editing?cardioRecord(x,s):null
 const draft=s.activityDraft|| (existing?.segments.length?{...empty(existing.segments.at(-1).metrics),segments:existing.segments,actualDistance:existing.actualDistance??''}:empty(s.metrics||{}))
 const update=v=>log({activityDraft:{...draft,...v}})
 const runtime=draft.ms+(draft.startedAt?Math.max(0,Math.max(now,Date.now())-draft.startedAt):0)
 const seconds=Math.floor(runtime/1000)
 const report=fn=>{try{fn()}catch(e){notify(e.message)}}
 const saveStage=(resume=false)=>{const metrics=cleanMetrics(x,draft.metrics);if(seconds<1)throw Error('Registre ao menos 1 segundo nesta etapa.');if(draft.segments.length>=100)throw Error('Limite de 100 etapas.');update({segments:[...draft.segments,{seconds,metrics}],ms:0,manual:false,startedAt:resume?Date.now():null})}
 const finalize=()=>report(()=>{const segments=[...draft.segments];if(seconds>0)segments.push({seconds,metrics:cleanMetrics(x,draft.metrics)});commit(cleanActivity(x,{segments,actualDistance:draft.actualDistance}))})
 const preview={activity:{segments:[...draft.segments,...(seconds?[{seconds,metrics:(()=>{try{return cleanMetrics(x,draft.metrics)}catch{return {}}})()}]:[])],...(draft.actualDistance!==''&&Number.isFinite(Number(draft.actualDistance))?{actualDistance:Number(draft.actualDistance)}:{})}}
 const t=activityTotals(x,preview)
 return <div className="card stack activity-panel">
  <div className="row spread"><h2>{m.kind==='timed'?'Tempo registrado':'Atividade'}</h2><span className="pill">{clock(t.seconds)}</span></div>
  {m.distance&&<small>Distância {t.distance==null?'não calculada':Number(t.distance.toFixed(3)).toLocaleString('pt-BR')+' km'+(t.estimated?' · estimativa':' · informada')}</small>}
  <div className="stack smallgap">
   {draft.segments.map((v,i)=><div key={i} className="inset stack smallgap"><b>Etapa {i+1} · {clock(v.seconds)}</b><small>{m.fields.filter(f=>v.metrics?.[f.key]!=null).map(f=>f.label+': '+v.metrics[f.key]+' '+f.unit).join(' · ')}</small>{(!s.done||editing)&&<div className="row"><label>Segundos<input type="number" min="1" max="359999" value={v.seconds} onChange={e=>update({segments:draft.segments.map((a,j)=>i===j?{...a,seconds:+e.target.value}:a)})}/></label><button className="link danger" onClick={()=>update({segments:draft.segments.filter((_,j)=>i!==j)})}>Remover etapa</button></div>}{editing&&<MetricInputs x={x} value={v.metrics} onChange={metrics=>update({segments:draft.segments.map((a,j)=>i===j?{...a,metrics}:a)})}/>}</div>)}
  </div>
  {(!s.done||editing)&&<>
   <h3>{draft.segments.length?'Nova etapa':'Primeira etapa'}</h3>
   <MetricInputs x={x} value={draft.metrics} disabled={!!draft.startedAt||seconds>0&&draft.manual!==true} onChange={metrics=>update({metrics})}/>
   <div className="row spread"><strong className="clock">{clock(seconds)}</strong><button className="secondary" onClick={()=>report(()=>{cleanMetrics(x,draft.metrics);update(draft.startedAt?{ms:draft.ms+Math.max(0,Date.now()-draft.startedAt),startedAt:null}:{startedAt:Date.now(),manual:false})})}>{draft.startedAt?'Pausar':'Cronometrar etapa'}</button></div>
   {!draft.startedAt&&<label>Tempo manual (segundos)<input type="number" min="0" max="359999" inputMode="numeric" value={seconds||''} onChange={e=>update({ms:Number(e.target.value)*1000||0,manual:true})}/></label>}
   <div className="wrap"><button className="secondary" onClick={()=>report(()=>saveStage())} disabled={!seconds}>Registrar etapa / mudar intensidade</button>{seconds>0&&<button className="link" onClick={()=>update({startedAt:null,ms:0})}>Zerar etapa atual</button>}</div>
   {m.distance&&<label>Distância real total (km)<input type="number" min="0" max="1000" step=".001" placeholder="Opcional, substitui a estimativa" value={draft.actualDistance} onChange={e=>update({actualDistance:e.target.value})}/></label>}
   <button className="primary jumbo" onClick={finalize}>{editing?'Salvar mudança':'Concluir atividade'}</button>
  </>}
  {s.done&&!editing&&<button className="secondary" onClick={()=>log({done:false,activityDraft:draft})}>Desmarcar e corrigir atividade</button>}
 </div>
}
