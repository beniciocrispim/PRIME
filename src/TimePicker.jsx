import React,{useEffect,useId,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Clock,Check,X} from 'lucide-react'

import { parseClock } from './circle.js'
const favourites=['05:00','06:00','07:00','12:00','16:30','17:00','18:00','19:00','20:00','21:00']
export function TimePicker({value='',onChange,disabled=false,allowClear=false,label='Horário',className=''}) {
 const [open,setOpen]=useState(false),[draft,setDraft]=useState('')
 const button=useRef(null),dialog=useRef(null),input=useRef(null),id=useId(),errId=useId()
 const parsed=parseClock(draft)
 function adjust(minutes){
  const [hour,minute]=parsed.split(':').map(Number)
  const total=(hour*60+minute+minutes+1440)%1440
  setDraft([Math.floor(total/60),total%60].map(n=>String(n).padStart(2,'0')).join(':'))
 }
 function start(){setDraft(value||'');setOpen(true)}
 function close(){setOpen(false);requestAnimationFrame(()=>button.current?.focus({preventScroll:true}))}
 function save(next=parsed){if(next){onChange(next);close()}}
 useEffect(()=>{if(!open)return;const d=dialog.current;d.showModal();return()=>{if(d.open)d.close()}},[open])
 return <>
  <button type="button" ref={button} className={'timeTrigger '+className} aria-label={label+': '+(value||'Definir')} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={start}><span>{value||'Definir'}</span><Clock size={17}/></button>
  {open&&createPortal(<dialog className="timeSheet" ref={dialog} aria-labelledby={id} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===dialog.current)close()}}>
    <div className="timeSheetBody">
      <div className="row spread"><h2 id={id}>{label}</h2><button type="button" className="icon" aria-label="Fechar horário" onClick={close}><X/></button></div>
      <form className="stack" onSubmit={e=>{e.preventDefault();save()}}>
        <label>Digite a hora (24 h)
          <input ref={input} aria-label={label+' em horas e minutos'} inputMode="numeric" autoComplete="off" maxLength={5} value={draft}
            aria-describedby={errId} aria-invalid={!!draft&&!parsed} placeholder="16:30 ou 1630" onFocus={e=>e.target.select()} onChange={e=>setDraft(e.target.value.replace(/[^0-9:hH]/g,''))}/>
        </label>
        <small id={errId} role="status">{draft&&!parsed?'Use um horário entre 00:00 e 23:59.':'Ex.: 1937 para 19:37.'}</small>
        <div className="timeSteps" role="group" aria-label="Ajustar horário">
          {[-15,-5,5,15].map(delta=><button className="soft" key={delta} type="button" disabled={!parsed} onClick={()=>adjust(delta)}>{delta>0?'+':''}{delta} min</button>)}
        </div>
        <button type="submit" className="primary" disabled={!parsed}><Check/> Confirmar {parsed||'horário'}</button>
      </form>
      <div><span className="timeCaption">Horários rápidos</span>
      <div className="wrap">{favourites.map(t=><button type="button" key={t} className={'soft '+(parsed===t?'chosen':'')} aria-pressed={parsed===t} onClick={()=>save(t)}>{t}</button>)}</div></div>
      {allowClear&&<button className="link" type="button" onClick={()=>{onChange('');close()}}>Sem horário fixo</button>}
    </div></dialog>,document.body)}
 </>
}
