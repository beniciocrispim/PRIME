import React,{useState,useRef} from 'react'
import {Copy,ExternalLink,ArrowLeft,Check} from 'lucide-react'
import {Choice} from './Choice.jsx'
import {useApp} from './ui.jsx'
import {buildWorkoutPrompt,weekdays} from './workoutPrompt.js'
export function PromptBuilder({onBack}){
 const {data,notify}=useApp()
 const [goal,setGoal]=useState(data.focus||'Massa e força')
 const [experience,setExperience]=useState(data.experience||'Começando')
 const [age,setAge]=useState('Não informada')
 const [frequency,setFrequency]=useState(Math.max(1,Math.min(7,Number(data.goal)||3)))
 const [days,setDays]=useState([])
 const [minutes,setMinutes]=useState(60)
 const [equipment,setEquipment]=useState(data.equipment||'Academia')
 const [machines,setMachines]=useState('')
 const [notes,setNotes]=useState('')
 const [prompt,setPrompt]=useState('')
 const [copied,setCopied]=useState(false)
 const output=useRef(null)
 const edit=(fn,value)=>{fn(value);setPrompt('');setCopied(false)}
 const opts=(values,current,update,label)=><Choice aria-label={label} value={String(current)} onChange={e=>edit(update,e.target.value)}>{[...new Set([current,...values])].map(x=><option key={x} value={x}>{x}</option>)}</Choice>
 async function copy(){try{await navigator.clipboard.writeText(prompt);setCopied(true);notify('Prompt copiado')}catch{output.current?.focus();output.current?.select();notify('Selecione e copie o texto.')}} 
 return <div className="stack promptBuilder">
  <div className="row spread"><button className="link" onClick={onBack}><ArrowLeft/> Voltar à importação</button></div>
  <h3>Montar prompt de treino</h3>
  <p>Preencha o que for relevante. O PRIME inclui os nomes exatos dos exercícios para facilitar a importação.</p>
  <div><b>Seu objetivo</b><div className="grid2" role="group" aria-label="Objetivo do treino">{['Massa e força','Força','Condicionamento','Mobilidade','Saúde e consistência',...(!['Massa e força','Força','Condicionamento','Mobilidade','Saúde e consistência'].includes(goal)?[goal]:[])].map(g=><button type="button" key={g} aria-pressed={g===goal} className={g===goal?'primary':'secondary'} onClick={()=>edit(setGoal,g)}>{g===goal&&<Check size={16}/>} {g}</button>)}</div></div>
  <div className="grid2 promptGrid"><label>Experiência{opts(['Começando','Intermediária','Avançada'],experience,setExperience,'Experiência')}</label>
  <label>Faixa etária{opts(['Não informada','Até 17 anos','18 a 39 anos','40 a 59 anos','60 anos ou mais'],age,setAge,'Faixa etária')}</label></div>
  <div className="grid2 promptGrid"><label>Treinos por semana<Choice value={String(frequency)} aria-label="Treinos por semana" onChange={e=>{edit(setFrequency,+e.target.value);setDays([])}}>{[1,2,3,4,5,6,7].map(n=><option value={n} key={n}>{n} {n===1?'dia':'dias'}</option>)}</Choice></label>
   <label>Minutos por treino<Choice value={String(minutes)} aria-label="Minutos por treino" onChange={e=>edit(setMinutes,+e.target.value)}>{[20,30,40,45,60,75,90,120].map(n=><option key={n} value={n}>{n} min</option>)}</Choice></label></div>
  <div><b>Dias disponíveis (opcional)</b><div className="promptDays">{weekdays.map(d=><button type="button" key={d} aria-pressed={days.includes(d)} onClick={()=>{const next=days.includes(d)?days.filter(v=>v!==d):[...days,d];edit(setDays,next);if(next.length)setFrequency(next.length)}}>{d.slice(0,3)}</button>)}</div></div>
  <label>Onde você treina?{opts(['Academia','Só halteres','Peso corporal','Barra e anilhas','Polia','Máquinas','Em casa'],equipment,setEquipment,'Equipamento')}</label>
  <label>Equipamentos disponíveis (opcional)<textarea rows={3} maxLength={1000} placeholder="Ex.: Smith, leg press horizontal, halteres, cadeira extensora" value={machines} onChange={e=>edit(setMachines,e.target.value)}/></label>
  <label>Preferências ou movimentos a evitar (opcional)<textarea rows={3} maxLength={800} placeholder="Ex.: prefiro máquinas, tenho pouco tempo na quarta" value={notes} onChange={e=>edit(setNotes,e.target.value)}/></label>
  <small>Não inclua endereço, nome completo, contatos ou informações médicas. O prompt é gerado no aparelho e só será compartilhado se você copiar.</small>
  <button className="primary" onClick={()=>{setPrompt(buildWorkoutPrompt({goal,age,experience,frequency,days:weekdays.filter(d=>days.includes(d)),minutes,equipment,machines,notes},data.custom));setCopied(false)}}>Gerar prompt</button>
  {prompt&&<section className="stack promptResult"><h3>Seu prompt</h3><textarea ref={output} readOnly rows={8} aria-label="Prompt gerado" value={prompt} onFocus={e=>e.target.select()}/>
   <button className="primary" onClick={copy}>{copied?<Check/>:<Copy/>}{copied?'Copiado':'Copiar prompt'}</button>
   <a className="secondary googleCalendarButton" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer"><ExternalLink/> Abrir ChatGPT</a>
   <p>Envie o prompt ao ChatGPT. Depois volte aqui, cole a resposta em Importar → Já tenho um treino e revise a ficha antes de salvar.</p>
   <button className="secondary" onClick={onBack}>Colar resposta do ChatGPT</button></section>}
 </div>
}

