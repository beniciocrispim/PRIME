import React,{useEffect,useId,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Clock,Check,X} from 'lucide-react'
const pad=n=>String(n).padStart(2,'0')
const valid=(h,m)=>/^\d{1,2}$/.test(h)&&/^\d{1,2}$/.test(m)&&+h<24&&+m<60
export function TimePicker({value='',onChange,disabled=false,allowClear=false,label='Horário',className=''}) {
 const [open,setOpen]=useState(false),[hour,setHour]=useState(''),[minute,setMinute]=useState('')
 const button=useRef(null),dialog=useRef(null),id=useId()
 function start(){const [h,m]=(value||'18:00').split(':');setHour(h);setMinute(m);setOpen(true)}
 function close(){setOpen(false);requestAnimationFrame(()=>button.current?.focus({preventScroll:true}))}
 function save(){if(valid(hour,minute)){onChange(pad(+hour)+':'+pad(+minute));close()}}
 useEffect(()=>{if(!open)return;const d=dialog.current;d.showModal();return()=>{if(d.open)d.close()}},[open])
 return <>
  <button type="button" ref={button} className={'timeTrigger '+className} aria-label={label+': '+(value||'Definir')} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={start}><span>{value||'Definir'}</span><Clock size={17}/></button>
  {open&&createPortal(<dialog className="timeSheet" ref={dialog} aria-labelledby={id} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===dialog.current)close()}}>
    <div className="timeSheetBody"><div className="row spread"><h2 id={id}>{label}</h2><button type="button" className="icon" aria-label="Fechar horário" onClick={close}><X/></button></div>
    <div className="wrap">{['05:00','07:00','16:30','18:00','20:00'].map(t=><button className="soft" key={t} type="button" onClick={()=>{onChange(t);close()}}>{t}</button>)}</div>
    <div className="timeDigits"><label>Hora<input aria-label="Hora" inputMode="numeric" maxLength={2} value={hour} onFocus={e=>e.target.select()} onChange={e=>setHour(e.target.value.replace(/\D/g,''))}/></label><b>:</b><label>Minuto<input aria-label="Minuto" inputMode="numeric" maxLength={2} value={minute} onFocus={e=>e.target.select()} onChange={e=>setMinute(e.target.value.replace(/\D/g,''))}/></label></div>
    <div><span className="timeCaption">Hora</span><div className="timeGrid">{Array.from({length:24},(_,h)=><button type="button" key={h} className={hour!==''&&+hour===h?'chosen':''} aria-pressed={hour!==''&&+hour===h} onClick={()=>setHour(pad(h))}>{pad(h)}</button>)}</div></div>
    <div><span className="timeCaption">Minutos</span><div className="timeGrid">{Array.from({length:12},(_,i)=>i*5).map(m=><button type="button" key={m} className={minute!==''&&+minute===m?'chosen':''} aria-pressed={minute!==''&&+minute===m} onClick={()=>setMinute(pad(m))}>{pad(m)}</button>)}</div></div>
    <small>Para qualquer minuto, digite o número na caixa acima.</small>
    <button className="primary" type="button" disabled={!valid(hour,minute)} onClick={save}><Check/> Confirmar {valid(hour,minute)?pad(+hour)+':'+pad(+minute):'horário'}</button>
    {allowClear&&<button className="link" type="button" onClick={()=>{onChange('');close()}}>Sem horário fixo</button>}
    </div></dialog>,document.body)}
 </>
}
