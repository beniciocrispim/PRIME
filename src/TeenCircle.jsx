import React,{useEffect,useState,useRef} from 'react'
import {ShieldCheck,UsersRound,Copy,RefreshCw} from 'lucide-react'
import {ask,sb,demo,reason} from './store.js'
import {useApp,Modal,Finder,Empty} from './ui.jsx'

export function useTeenCircle(){
 const {id}=useApp(),[state,setState]=useState({eligible:false,connections:0,loading:true,error:''}),[rev,reload]=useState(0)
 useEffect(()=>{let active=true;setState({eligible:false,connections:0,loading:true,error:''});if(demo||!sb){setState({eligible:false,connections:0,loading:false,error:''});return}
 ask(sb.rpc('prime_teen_circle_status')).then(value=>active&&setState({eligible:value?.eligible===true,connections:Number(value?.connections)||0,loading:false,error:''})).catch(e=>active&&setState({eligible:false,connections:0,loading:false,error:reason(e)}));return()=>{active=false}},[id,rev])
 return {...state,reload:()=>reload(n=>n+1)}
}
export function TeenCircleSettings({close,onChange}){
 const state=useTeenCircle(),{notify,confirm}=useApp(),[code,setCode]=useState(''),[received,setReceived]=useState(''),[ack,setAck]=useState(false),[busy,setBusy]=useState(false),[error,fail]=useState(''),lock=useRef(false)
 async function run(op,args={},done=()=>{}){if(lock.current)return;lock.current=true;setBusy(true);fail('');try{const data=await ask(sb.rpc('prime_teen_circle_'+op,args));done(data);state.reload();onChange?.()}catch(e){fail(reason(e))}finally{lock.current=false;setBusy(false)}}
 return <Modal title="Círculo de confiança" onClose={close} lock={busy}>
  <div className="stack"><p><ShieldCheck size={18}/> Compartilhe somente com pessoas que você já conhece e que aceitaram seu convite.</p>
  <p>O perfil fica reservado. Não há busca pública de adolescentes, mensagens de desconhecidos ou divulgação automática de contatos. As mídias compartilhadas são preparadas e revisadas.</p>
  {state.loading?<small>Consultando acesso…</small>:state.error?<p role="alert">{state.error}<button className="link" onClick={state.reload}><RefreshCw size={14}/> Atualizar</button></p>:!state.eligible?<><b>Ativação ainda indisponível nesta conta</b><p>O círculo precisa de uma confirmação confiável da faixa etária (16–17). A integração de aferição ainda não está ativa. Não envie documentos ou dados de terceiros.</p></>:<>
  <b>{state.connections} {state.connections===1?'conexão confirmada':'conexões confirmadas'}</b>
  <h3>Meu convite</h3><small>Compartilhe somente em privado com alguém conhecido. O código vale por 24 horas e pode ser usado uma única vez.</small>
  {code?<><textarea readOnly aria-label="Código de convite" value={code}/><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(code);notify('Código copiado.')}catch{fail('Selecione o código para copiar.')}}}><Copy size={17}/> Copiar</button></>:<button className="secondary" disabled={busy} onClick={()=>run('invite',{},setCode)}>Gerar convite</button>}
  <h3>Recebi um convite</h3><label>Código de confiança<input autoComplete="off" spellCheck={false} maxLength={64} value={received} onChange={e=>{setReceived(e.target.value);setAck(false)}}/></label>
  <label className="row"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/> Conheço essa pessoa fora do aplicativo e concordo em conectar nossos círculos.</label>
  <button className="primary" disabled={busy||!ack||!/^[0-9a-f]{64}$/.test(received.trim())} onClick={()=>run('redeem',{code:received.trim()},ok=>{if(ok){notify('Conexão confirmada.');setReceived('');setAck(false)}else fail('Convite inválido, expirado ou indisponível.')})}>Aceitar convite</button>
  </>}
  {!demo&&!state.loading&&<button className="secondary" disabled={busy} onClick={()=>confirm('Limpar círculo?','Todos os convites e conexões serão cancelados. Os contatos perderão acesso às suas mídias para este círculo.',()=>run('reset',{},()=>{setCode('');notify('Círculo limpo.')}),'Limpar')}>Limpar círculo e convites</button>}
  {error&&<p role="alert">{error}</p>}
  </div>
 </Modal>
}
export function TeenCircleEntry(){const [open,setOpen]=useState(false);return <><button className="secondary" onClick={()=>setOpen(true)}><UsersRound size={18}/> Círculo de confiança</button>{open&&<TeenCircleSettings close={()=>setOpen(false)}/>}</>}

export function TeenPeopleSearch({circle,onConnect}){
 const {id,p,go,notify}=useApp(),[query,setQuery]=useState(''),[visible,setVisible]=useState(false),[results,setResults]=useState([]),[busy,setBusy]=useState(false),[error,fail]=useState(''),[checking,setChecking]=useState(true)
 const term=query.trim().toLowerCase().replace(/^@+/,'')
 useEffect(()=>{let live=true;setChecking(true);setVisible(false);if(!circle.eligible){setChecking(false);return}ask(sb.rpc('prime_teen_search_status')).then(v=>live&&setVisible(v===true)).catch(e=>live&&fail(reason(e))).finally(()=>live&&setChecking(false));return()=>{live=false}},[id,circle.eligible])
 useEffect(()=>{let live=true;setResults([]);if(!circle.eligible||!visible||term.length<2||!(/^[a-z0-9_]{2,25}$/.test(term)))return;const t=setTimeout(()=>{setBusy(true);fail('');ask(sb.rpc('prime_teen_people_search',{term})).then(v=>live&&setResults(Array.isArray(v)?v:[])).catch(e=>live&&fail(reason(e))).finally(()=>live&&setBusy(false))},250);return()=>{live=false;clearTimeout(t);setBusy(false)}},[id,circle.eligible,visible,term,circle.connections])
 async function toggle(){if(busy||checking)return;setBusy(true);fail('');try{setVisible((await ask(sb.rpc('prime_teen_search_visibility',{enabled:!visible})))===true);notify(visible?'Seu @ não aparece mais no círculo.':'Seu @ pode ser encontrado por conexões confirmadas.')}catch(e){fail(reason(e))}finally{setBusy(false)}}
 const own=term.length>=2&&p?.handle?.toLowerCase().includes(term)
 return <section className="stack"><Finder value={query} onChange={setQuery} placeholder="Pesquisar @usuário"/>
 {own&&<button className="secondary" onClick={()=>go('profile')}>@{p.handle} · Seu perfil</button>}
 {circle.loading||checking?<small role="status">Consultando acesso…</small>:circle.error?<p role="alert">{circle.error}<button className="link" onClick={circle.reload}>Tentar novamente</button></p>:!circle.eligible?<div className="card stack"><b>Pesquisa de outras pessoas ainda indisponível</b><p>Para encontrar perfis no círculo, é preciso ativar o acesso etário. Nenhum perfil desconhecido é exibido.</p><button className="secondary" onClick={onConnect}>Ver acesso e convites</button></div>:<>
 <label className="row"><input type="checkbox" checked={visible} disabled={busy} onChange={toggle}/> Permitir encontrar meu @ somente por conexões confirmadas que também ativarem a pesquisa.</label>
 <button className="secondary" onClick={onConnect}>Gerenciar conexões ({circle.connections})</button>
 {visible&&<>{busy?<small role="status">Pesquisando…</small>:term.length>=2&&results.length===0&&!own?<Empty>Nenhuma conexão encontrada.</Empty>:results.map(r=><div className="card row" key={r.handle}><UsersRound size={20}/><b>@{r.handle}</b><small>Conexão confirmada</small></div>)}</>}
 </>}{error&&<p role="alert">{error}</p>}
 </section>
}
