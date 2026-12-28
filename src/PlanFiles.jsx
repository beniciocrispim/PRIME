import React,{useState,useRef} from 'react'
import {Copy,Download,FileUp,FileText} from 'lucide-react'
import {Modal,useApp,download} from './ui.jsx'
import {rotation} from './rotation.js'
import {uid,setLabel} from './core.js'
import {planText,encodePlans,decodePlans,maxBytes} from './planFiles.js'

export function ExportPlans({plan}) {
  const {data,plans}=useApp()
  const [open,show]=useState(false)
  const [ids,select]=useState([])
  const [message,say]=useState('')
  const preview=useRef(null)
  const cycle=rotation(data)
  const abc=cycle?.ids.map(id=>plans.find(p=>p.id===id)).filter(Boolean)||[]
  const options=plan?[plan]:[...abc,...data.plans.filter(p=>!abc.some(x=>x.id===p.id))]
  const chosen=options.filter(p=>ids.includes(p.id))
  let text='',error=''
  if(open&&chosen.length){
    try{text=planText(chosen)}catch(e){error=e.message}
  }
  const name=chosen.length===1?chosen[0].name:abc.length===3&&chosen.length===3&&abc.every(p=>ids.includes(p.id))?'ABC':'fichas'
  const filename='PRIME-'+name.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,60)
  function choose(list){select(list);say('')}
  async function copy(){
    try{await navigator.clipboard.writeText(text);say('Texto copiado.')}
    catch{preview.current?.select();say('Selecione Copiar no menu do aparelho.')}
  }
  function save(json){
    try{
      if(json)download(filename+'.json',encodePlans(chosen))
      else download(filename+'.txt',text,'text/plain;charset=utf-8')
      say('Download solicitado.')
    }catch(e){say(e.message)}
  }
  return <>
    <button className="secondary" onClick={()=>{choose(plan?[plan.id]:abc.length===3?cycle.ids:options.length===1?[options[0].id]:[]);show(true)}}><Download/> Exportar</button>
    {open&&<Modal title="Exportar treinos" onClose={()=>show(false)}>
      {!plan&&options.length>0&&<>
        <div className="wrap">
          {abc.length===3&&<button className="soft" onClick={()=>choose(cycle.ids)}>Sequência ABC</button>}
          <button className="soft" onClick={()=>choose(options.map(p=>p.id))}>Todas</button>
          <button className="link" onClick={()=>choose([])}>Limpar</button>
        </div>
        <div style={{maxHeight:'28dvh',overflowY:'auto'}}>{options.map(p=>
          <label className="prime-check" key={p.id} style={{minHeight:44}}>
            <input type="checkbox" checked={ids.includes(p.id)} onChange={e=>choose(e.target.checked?[...ids,p.id]:ids.filter(id=>id!==p.id))}/>
            <span>{cycle?.ids.includes(p.id)?'ABC'[cycle.ids.indexOf(p.id)]+' · ':''}{p.name}{p.archived?' (arquivada)':''}</span>
          </label>)}</div>
      </>}
      {!text?<p role="status">{error||(options.length?'Escolha as fichas para exportar.':'Crie ou importe uma ficha para exportar. Também é possível exportar pela própria ficha.')}</p>:<>
        <label>Prévia · {chosen.length} {chosen.length===1?'ficha':'fichas'}
          <textarea ref={preview} readOnly rows={5} value={text} onFocus={e=>e.target.select()}/>
        </label>
        <small>Inclui as observações das séries. Seu histórico e perfil ficam de fora.</small>
        <div className="wrap even">
          <button className="secondary" onClick={copy}><Copy/> Copiar texto</button>
          <button className="secondary" onClick={()=>save(false)}><FileText/> Baixar TXT</button>
        </div>
        <button className="primary" onClick={()=>save(true)}><Download/> Baixar arquivo PRIME (.json)</button>
        <small>Use o arquivo PRIME para importar as fichas completas, inclusive metas de cardio. A rotina ativa não muda.</small>
      </>}
      {message&&<p role="status">{message}</p>}
    </Modal>}
  </>
}

export function ImportPlansFile({onClose}){
  const {data,patch,notify}=useApp()
  const [incoming,set]=useState([])
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  const input=useRef(null)
  async function read(e){
    const file=e.target.files[0]
    if(!file)return
    e.target.value=''
    wait(true);fail('');set([])
    try{
      if(file.size>maxBytes)throw Error('O limite por arquivo é 4 MB.')
      set(decodePlans(await file.text()))
    }catch(err){fail(err.message)}finally{wait(false)}
  }
  function save(){
    const copies=incoming.map(p=>({...p,id:uid()}))
    patch({plans:[...copies,...data.plans]})
    onClose()
    notify(copies.length===1?'Ficha importada':'Fichas importadas')
  }
  return <>
    <input hidden type="file" ref={input} accept=".json,application/json" onChange={read}/>
    <button className="importOption" disabled={busy} onClick={()=>input.current.click()}><FileUp/><span><b>{busy?'Lendo arquivo…':'Abrir arquivo PRIME'}</b><small>Fichas exportadas em .json</small></span></button>
    {error&&<p role="alert" className="danger">{error}</p>}
    {!!incoming.length&&<>
      {incoming.map((p,i)=><details key={i}><summary>{p.name} · {p.items.length} exercícios</summary>
        {p.items.map((x,k)=><p key={k}>{x.name} · {setLabel(x)} · {x.rest} s de descanso</p>)}
      </details>)}
      <small>As fichas serão adicionadas como cópias. Suas fichas e sua sequência atual serão mantidas.</small>
      <button className="primary" onClick={save}>Importar {incoming.length} {incoming.length===1?'ficha':'fichas'}</button>
    </>}
  </>
}
