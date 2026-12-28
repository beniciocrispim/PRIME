import { PhotoPicker } from './PhotoPicker.jsx'
import { Choice } from './Choice.jsx'
import { Terms, Benefits, PublicLinks } from './Community.jsx'
import { TERMS_VERSION } from './policy.js'
import { AppearanceSettings } from './Appearance.jsx'
import { SocialProfileContent, SocialStats, SavedPosts } from './Social.jsx'
import { PrivateMediaGrid, PendingMedia } from './MediaLibrary.jsx'
import { loadMedia } from './MediaStore.js'
import packageInfo from '../package.json'
import './profile.css'
import React, { useEffect, useRef, useState } from 'react'
import {
  Check,
  LogOut,
  UserPlus,
  RefreshCw,
  MapPin,
  ArrowRight,
  ArrowLeft,
  MailCheck,
  ShieldCheck,
  Trash2,
  ArrowDownToLine,
  Users,
  PenLine,
  Eye,
  EyeOff,
  Settings, Share2, Grid3X3, Bookmark, Video, LockKeyhole, Images, Bell, Dumbbell, CalendarDays, ChevronRight, Activity, Target, Sparkles, HeartPulse, UserRound, Plus, Clock3, Monitor, CircleHelp,
} from 'lucide-react'
import { useApp, Avatar, Toggle, Modal, Brand, Icon, download, Empty } from './ui.jsx'
import { uid, num } from './core.js'
import { sb, demo, ask, reason, sample, resetSample, profileWrite, erase } from './store.js'

export function Welcome({ children }) {
  React.useEffect(()=>{document.title=(document.querySelector('.login-title')?.textContent||'Acesso')+' · PRIME'})
  return <main className="auth-login"><header className="auth-brand"><Brand/></header><section className="auth-content">{children}</section></main>
}
export function Login({ recovery, initialMode, onRecover, close }) {
  const [mode, set] = useState(recovery ? 'nova' : initialMode === 'criar' ? 'criar' : 'login'),
    [email, setEmail] = useState(''),
    [password, pass] = useState(''),
    [repeat, setRepeat] = useState(''),
    [accepted, accept] = useState(false),
    [show, see] = useState(false),
    [msg, say] = useState(''),
    [busy, wait] = useState(false),
    [eligibleAt, setEligibleAt] = useState(0),
    [now, setNow] = useState(Date.now()),
    [recoveryValid,setRecoveryValid]=useState(!recovery)
  const busyRef=useRef(false)
  const remaining=Math.max(0,Math.ceil((eligibleAt-now)/1000))
  useEffect(()=>{
    if(mode!=='confirmar' || !remaining)return
    const t=setInterval(()=>setNow(Date.now()),1000)
    return ()=>clearInterval(t)
  },[mode,remaining>0])
  useEffect(()=>{
    if (!recovery||demo) return
    let active=true
    const validate=async()=>{
      try {
        const {data,error}=await sb.auth.getSession()
        if(active)setRecoveryValid(!error&&!!data.session)
      } catch {if(active)setRecoveryValid(false)}
    }
    validate()
    const {data}=sb.auth.onAuthStateChange((_event,session)=>{if(active)setRecoveryValid(!!session)})
    return ()=>{active=false;data.subscription.unsubscribe()}
  },[recovery])
  const title={login:'Entrar',nova:'Salvar nova senha',criar:'Criar conta',reset:'Recuperar senha',confirmar:'Confira seu e-mail',recuperado:'Senha atualizada'}
  const strength=mode==='criar'||mode==='nova'
  function change(m) {
    set(m);say('');pass('');setRepeat('');see(false);accept(false)
  }
  function cooldown(){const t=Date.now();setNow(t);setEligibleAt(t+60000)}
  function lock(){if(busyRef.current)return false;busyRef.current=true;wait(true);return true}
  function unlock(){busyRef.current=false;wait(false)}
  async function submit(e) {
    e.preventDefault()
    if(demo||!lock())return
    say('')
    try {
      if(strength&&password!==repeat){say('As senhas precisam ser iguais.');return}
      if(mode==='criar'&&!accepted){say('Leia e aceite os termos para criar sua conta.');return}
      const creds={email:email.trim(),password},address=location.origin+'/'
      if(mode==='login')await ask(sb.auth.signInWithPassword(creds))
      if(mode==='criar'){
        const res=await ask(sb.auth.signUp({...creds,options:{emailRedirectTo:address,data:{terms_version:TERMS_VERSION}}}))
        if(!res.session){change('confirmar');cooldown()}
      }
      if(mode==='reset'){
        await ask(sb.auth.resetPasswordForEmail(email.trim(),{redirectTo:address}))
        change('login');say('Se houver uma conta, você receberá o link de recuperação por e-mail.')
      }
      if(mode==='nova'){
        if(!recoveryValid){say('Este link expirou. Solicite outro link de recuperação.');return}
        await ask(sb.auth.updateUser({password}));change('recuperado')
      }
    }catch(e){
      // Do not confirm that an address belongs to another user.
      if(mode==='criar'&&(/already|registered/i.test(e?.message||'')||e?.code==='user_already_exists')){change('confirmar');cooldown()}
      else say(reason(e))
    }finally{unlock()}
  }
  async function resend() {
    if(demo||remaining||!lock())return
    say('')
    try{await ask(sb.auth.resend({type:'signup',email:email.trim(),options:{emailRedirectTo:location.origin+'/'}}));say('Se o cadastro estiver pendente, enviaremos um novo link.');cooldown()}
    catch(e){say(reason(e));cooldown()}
    finally{unlock()}
  }
  return <Welcome>
      {!recovery&&<button type="button" className="auth-back" disabled={busy} onClick={close}><ArrowLeft size={19}/> Voltar</button>}
      <h2 className="login-title">{title[mode]}</h2>
      {demo&&<p>Prévia da tela de acesso. Use um perfil de teste para explorar.</p>}
      {mode==='confirmar'?<div className="auth-state stack">
        <span className="auth-state-icon"><MailCheck/></span>
        <p>Se o cadastro estiver pendente, você receberá um link para confirmar este endereço:</p><b className="auth-email">{email.trim()}</b>
        <small>Confira também as pastas Spam e Promoções. Não recebeu o e-mail? Aguarde um minuto para tentar novamente.</small>
        {msg&&<p role="status">{msg}</p>}
        <button type="button" className="primary" disabled={busy||remaining>0||demo} onClick={resend}>{remaining?'Reenviar em '+remaining+' s':'Reenviar confirmação'}</button>
        <button type="button" className="secondary" disabled={busy} onClick={()=>change('criar')}>Corrigir e-mail</button>
        <button type="button" className="link" disabled={busy} onClick={()=>change('login')}>Já confirmei, entrar</button>
      </div>:mode==='recuperado'?<div className="auth-state stack">
        <span className="auth-state-icon"><ShieldCheck/></span><p>Sua nova senha foi salva. Você já pode continuar usando o PRIME.</p>
        <button type="button" className="primary" onClick={onRecover}>Continuar <ArrowRight/></button>
      </div>:<>
        <form onSubmit={submit} className="stack auth-form">
          {mode!=='nova'&&<label>E-mail<input autoComplete="email" disabled={demo||busy} type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="seu@email.com"/></label>}
          {mode!=='reset'&&<label>{mode==='nova'?'Nova senha':'Senha'}<span className="row">
            <input type={show?'text':'password'} disabled={demo||busy} autoComplete={mode==='login'?'current-password':'new-password'} value={password} onChange={e=>pass(e.target.value)} placeholder={strength?'Pelo menos 8 caracteres':'Sua senha'} minLength={strength?8:undefined} maxLength={128} required/>
            <Icon label={show?'Ocultar senha':'Mostrar senha'} icon={show?EyeOff:Eye} onClick={()=>see(!show)}/>
          </span></label>}
          {strength&&<label>Confirme a senha<input type={show?'text':'password'} disabled={demo||busy} autoComplete="new-password" minLength={8} maxLength={128} value={repeat} onChange={e=>setRepeat(e.target.value)} required placeholder="Repita a senha"/></label>}
          {mode==='criar'&&<label className="prime-check"><input type="checkbox" required checked={accepted} disabled={busy} onChange={e=>accept(e.target.checked)}/><span>Li e aceito os termos e a política de privacidade, versão {TERMS_VERSION}.</span></label>}
          {mode==='login'&&<button type="button" className="link" disabled={busy} onClick={()=>change('reset')}>Esqueci minha senha</button>}
          {mode==='nova'&&!recoveryValid&&<p className="auth-field-error" role="alert">Não há uma sessão de recuperação válida. Volte e solicite outro link.</p>}{msg&&<p role="status" className="auth-message">{msg}</p>}
          <button className="primary" disabled={busy||demo||(mode==='nova'&&!recoveryValid)}>{busy?'Aguarde…':title[mode]} <ArrowRight/></button>
        </form>
        {mode==='nova'&&!recoveryValid&&<button className="secondary" onClick={()=>{change('reset')}}>Solicitar outro link</button>}{mode!=='nova'&&<button className="secondary" disabled={busy} onClick={()=>change(mode==='login'?'criar':'login')}>{mode==='login'?'Criar conta':'Voltar para entrar'}</button>}
      </>}
      <Terms/>
      <PublicLinks/>
    </Welcome>
}
// Avatar files are rasterized locally; the JPEG output contains no EXIF GPS metadata.
async function decodeAvatar(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || !file.size || file.size > 10000000) throw Error()
  const url=URL.createObjectURL(file)
  const image=new Image()
  try {image.src=url;await image.decode();if(!image.naturalWidth||!image.naturalHeight)throw Error();return {image,url}}
  catch(e){URL.revokeObjectURL(url);throw e}
}
function ProfileCrop({file,close,onSave}) {
  const [photo,setPhoto]=useState(null),[error,setError]=useState(''),[zoom,setZoom]=useState(1),[x,setX]=useState(50),[y,setY]=useState(50)
  const canvas=useRef(null)
  useEffect(()=>{let live=true,resource;decodeAvatar(file).then(v=>{resource=v;if(live)setPhoto(v);else URL.revokeObjectURL(v.url)}).catch(()=>live&&setError('Não foi possível abrir esta foto.'));return()=>{live=false;if(resource)URL.revokeObjectURL(resource.url)}},[file])
  useEffect(()=>{
    if(!photo||!canvas.current)return
    const img=photo.image,ctx=canvas.current.getContext('2d'),size=216,m=Math.min(img.naturalWidth,img.naturalHeight)/zoom
    const sx=(img.naturalWidth-m)*x/100,sy=(img.naturalHeight-m)*y/100
    ctx.fillStyle='#222624';ctx.fillRect(0,0,size,size);ctx.drawImage(img,sx,sy,m,m,0,0,size,size)
  },[photo,zoom,x,y])
  const save=()=>{try{const result=canvas.current.toDataURL('image/jpeg',.77);if(result.length>64000)throw Error();onSave(result);close()}catch{setError('Imagem acima do tamanho permitido. Escolha outra.')}} 
  return <Modal title="Ajustar foto de perfil" onClose={close}>
    <canvas className="avatar-crop" ref={canvas} width="216" height="216" aria-label="Prévia circular da foto"/>
    <label>Zoom <input type="range" aria-label="Zoom da foto" min="1" max="3" step=".05" value={zoom} onChange={e=>setZoom(+e.target.value)}/></label>
    <label>Posição horizontal <input type="range" aria-label="Posição horizontal da foto" min="0" max="100" value={x} onChange={e=>setX(+e.target.value)}/></label>
    <label>Posição vertical <input type="range" aria-label="Posição vertical da foto" min="0" max="100" value={y} onChange={e=>setY(+e.target.value)}/></label>
    {error&&<p role="alert">{error}</p>}<button className="primary" disabled={!photo||!!error} onClick={save}>Usar fotografia</button>
  </Modal>
}
export const OBJECTIVES=[
  ['Massa e força','Aumente a capacidade e a massa muscular de forma gradual.',Dumbbell],
  ['Mobilidade','Amplie movimentos com conforto e controle.',Activity],
  ['Resistência','Treine a capacidade de sustentar o esforço.',Clock3],
  ['Condicionamento','Melhore o preparo físico geral.',HeartPulse],
  ['Consistência','Construa o hábito de treinar e acompanhar.',Target],
  ['Ainda escolhendo','Conheça as opções sem compromisso.',Sparkles],
]
const WEEK=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']
const EQUIPMENT=['Academia','Só halteres','Peso corporal','Barra e anilhas','Polia','Máquinas']
const EXPERIENCE=['Começando','Intermediária','Avançada']
export function EditProfile({ close, initial }) {
  const { p, data, patch, id, setProfile, logout, notify, hub } = useApp()
  const allowed = demo || !!hub.permissions?.social_ok
  const [step,setStep]=useState(1)
  const [a, set] = useState({
    name:p?.name||'',handle:p?.handle||'',bio:p?.bio||'',photo:p?.photo||'',
    listed:p?.listed||false,follow_approval:p?.follow_approval!==false,
    city:data.city||'',gym:data.gym||'',shareGym:!!data.shareGym,goal:data.goal||3,
    focus:data.focus||'Ainda escolhendo',experience:data.experience||'Começando',equipment:data.equipment||'Academia',
    trainingDays:Array.isArray(data.trainingDays)?data.trainingDays:[],
    interests:p?.interests||'',achievement:p?.achievement||'',
  })
  const [busy,wait]=useState(false),[msg,say]=useState(''),[crop,setCrop]=useState(null)
  const busyRef=useRef(false)
  const change = (k, v) => {set(t=>({...t,[k]:v}));say('')}
  const fields = (label, k, len, hint = '') => <label>{label}{!['name','handle'].includes(k)&&<small className="field-optional">Opcional</small>}
    <input value={a[k]} maxLength={len} required={['name','handle'].includes(k) && (!initial||step===1)} placeholder={hint} autoComplete={k==='name'?'nickname':k==='handle'?'username':undefined}
      onChange={e=>change(k,k==='handle'?e.target.value.toLowerCase().replace(/^@/,''):e.target.value)}/></label>
  const validate=()=>{
    if (!a.name.trim()||!a.handle.trim()){say('Preencha seu nome e nome de usuário.');return false}
    if(!/^[a-z0-9_]{3,25}$/.test(a.handle)){say('O nome de usuário deve ter entre 3 e 25 letras sem acento, números ou _ .');return false}
    return true
  }
  async function send(e) {
    e.preventDefault()
    if(busyRef.current)return
    if(!validate()) {if(initial)setStep(1);return}
    if(initial&&step===1){setStep(2);return}
    if (p && !demo && !hub.loaded)return say('Conecte-se para verificar as permissões do perfil antes de editar.')
    busyRef.current=true;wait(true)
    try {
      const { city,gym,goal,focus,equipment,experience,trainingDays,...profile }=a
      const shareGym=allowed && a.shareGym
      delete profile.shareGym
      profile.listed=allowed && profile.listed
      if(!allowed)delete profile.follow_approval
      const saved=await profileWrite(id,!!p,{...profile,name:a.name.trim(),city:shareGym?city.trim():'',gym:shareGym?gym.trim():''})
      setProfile(saved)
      patch({city:city.trim(),gym:gym.trim(),shareGym,goal,focus,equipment,experience,trainingDays})
      close?.();notify('Perfil salvo')
    }catch(e){say(e?.code==='23505'?'Este nome de usuário já está em uso. Tente outro.':reason(e));if(initial)setStep(1)}
    finally {wait(false);busyRef.current=false}
  }
  function toggleDay(i){
    const old=a.trainingDays.includes(i)?a.trainingDays.filter(d=>d!==i):[...a.trainingDays,i].sort()
    set(t=>({...t,trainingDays:old,goal:old.length||t.goal}))
  }
  const identity=<>
    <div className="profile-photo row"><Avatar p={a} size={82}/><div className="stack">
      <PhotoPicker label={a.photo?'Alterar foto':'Adicionar foto'} className="secondary" front max={10000000} onError={say} onPhoto={setCrop}/>
      {a.photo&&<button type="button" className="link" onClick={()=>change('photo','')}>Remover foto</button>}
    </div></div>
    {fields('Nome ou apelido','name',48,'Seu nome')}
    {fields('Nome de usuário','handle',25,'ex. meu_treino')}
    <small>É o seu @ no PRIME. O perfil permanece reservado até você habilitar as opções permitidas.</small>
    {(!initial||step===1)&&<label>Bio <small className="field-optional">Opcional</small><textarea rows={3} maxLength={180} value={a.bio} placeholder="O que você quer contar sobre você?" onChange={e=>change('bio',e.target.value)}/><small>{a.bio.length}/180</small></label>}
  </>
  const training=<>
    <h2 className="field-section">Qual é seu objetivo?</h2>
    <div className="objective-grid" role="group" aria-label="Seu objetivo">
      {OBJECTIVES.map(([label,desc,Symbol])=><button type="button" key={label} aria-pressed={a.focus===label} onClick={()=>change('focus',label)}><Symbol size={22}/><span><b>{label}</b><small>{desc}</small></span>{a.focus===label&&<Check size={17}/>}</button>)}
      {!OBJECTIVES.some(x=>x[0]===a.focus)&&<small>Objetivo atual: {a.focus}</small>}
    </div>
    <h2 className="field-section">Dias em que pretende treinar</h2>
    <div className="routine-days" role="group" aria-label="Dias de treino">{WEEK.map((day,i)=><button type="button" key={i} aria-pressed={a.trainingDays.includes(i)} onClick={()=>toggleDay(i)}>{day}</button>)}</div>
    <div className="row spread"><span>Meta semanal</span><Choice value={a.goal} onChange={e=>{set(t=>({...t,goal:+e.target.value,trainingDays:[] }));say('')}}>{[1,2,3,4,5,6,7].map(n=><option key={n} value={n}>{n} {n===1?'treino':'treinos'}</option>)}</Choice></div>
    <label>Experiência</label>
    <div className="profile-chips" role="group" aria-label="Experiência">{EXPERIENCE.map(label=><button key={label} type="button" aria-pressed={a.experience===label} onClick={()=>change('experience',label)}>{label}</button>)}</div>
    <label>Equipamento</label>
    <div className="profile-chips" role="group" aria-label="Equipamento">{EQUIPMENT.map(label=><button key={label} type="button" aria-pressed={a.equipment===label} onClick={()=>change('equipment',label)}>{label}</button>)}</div>
  </>
  return <form className={'stack slim profile-editor '+(initial?'onboarding':'')} onSubmit={send}>
    {initial&&<header className="profile-intro"><Brand/><small>Etapa {step} de 2</small><progress max="2" value={step} aria-label="Criação do perfil"/><h1>{step===1?'Seu perfil':'Sua rotina'}</h1><p>{step===1?'Comece com seu nome. Foto e bio são opcionais.':'Defina como você quer treinar. Você pode mudar depois.'}</p></header>}
    {(!initial||step===1)&&identity}
    {(!initial||step===2)&&training}
    {!initial&&<>
      <h2 className="field-section">Detalhes do perfil</h2>
      {fields('Interesses','interests',100,'O que você gosta de treinar?')}
      {fields('Conquista','achievement',90)}
      <h2 className="field-section">Privacidade</h2>
      {allowed?<><Toggle value={a.listed} onChange={v=>change('listed',v)} label="Aparecer na busca" sub="Permite que membros elegíveis encontrem seu perfil."/>
        <Toggle value={a.follow_approval} onChange={v=>change('follow_approval',v)} label="Aprovar novos seguidores" sub="Receba solicitações em vez de seguidores automáticos."/></>:<small>Seu perfil e academia permanecem reservados. O seu treino continua disponível normalmente.</small>}
      {fields('Academia','gym',70,'Nome da academia')}
      {fields('Cidade e estado','city',60,'Cidade, UF')}
      {allowed&&<Toggle value={a.shareGym} onChange={v=>change('shareGym',v)} label="Mostrar academia e cidade" sub="Exibe esses campos apenas a quem pode ver seu perfil. Evite endereço e horários."/>}
    </>}
    {msg&&<p className="auth-field-error" role="alert">{msg}</p>}
    <button className="primary" disabled={busy}>{busy?'Salvando…':initial&&step===1?'Continuar':initial?'Começar a treinar':'Salvar perfil'}<Check size={19}/></button>
    {initial&&step===2&&<button type="button" className="secondary" disabled={busy} onClick={()=>{setStep(1);say('')}}>Voltar</button>}
    {initial&&step===1&&<button type="button" className="link" disabled={busy} onClick={logout}>Sair</button>}
    {crop&&<ProfileCrop file={crop} close={()=>setCrop(null)} onSave={v=>change('photo',v)}/>}
  </form>
}
export function Accounts({ onSelect, onCreate, login }) {
  return (
    <div className="stack">
      <p>Os perfis de teste compartilham este navegador. Nenhum dado é enviado a outras pessoas.</p>
      {sample().profiles.map((u) => (
        <button key={u.id} className="row shortcut" onClick={() => onSelect(u.id)}>
          <Avatar p={u} />
          <span className="grow left">
            {u.name}
            <small>@{u.handle}</small>
          </span>
          <ArrowRight />
        </button>
      ))}
      <button className="primary" onClick={onCreate}>
        <UserPlus />
        Criar perfil do zero
      </button>
      <button className="link" onClick={login}>
        Ver tela de login
      </button>
    </div>
  )
}
export function Profile({ edit=false }) {
  const { p, id, data, patch, go, confirm, logout, switchUser, status, notify, hub } = useApp()
  const [modal, open] = useState(edit?'edit':''),
    [typed, type] = useState(''),[profileTab,setProfileTab]=useState('posts'),[passwordPending,setPasswordPending]=useState(false)
  const close = () => open('')
  const backup = () => exportRecords().catch((e) => notify(reason(e)))
  async function exportRecords() {
    const records = { profile: p, training: data }
    if (!demo)
      for (const [key, field] of Object.entries({
        posts: 'author',
        comments: 'author',
        messages: 'sender',
        stories: 'author',
        likes: 'author',
        links: 'sender',
        events: 'author',
        support: 'author',
        members: 'owner',
        board: 'author',
      })) {
        records[key] = []
        for (let n = 0; ; n += 200) {
          const rows = await ask(
            sb
              .from('prime_' + key)
              .select('*')
              .eq(field, id)
              .order(key === 'likes' ? 'post_id' : key === 'members' ? 'room' : 'id')
              .range(n, n + 199),
          )
          records[key].push(...rows)
          if (rows.length < 200) break
        }
      }
    if(!demo) {
      records.private_media=await loadMedia(id,{kind:'all',audience:'private',limit:1000})
      records.private_media=records.private_media.map(({id,kind,caption,created_at,layout,assets})=>({id,kind,caption,created_at,layout,assets:assets.map(({id,mime,size,width,height,duration_ms})=>({id,mime,size,width,height,duration_ms}))}))
    }
    download('PRIME-backup.json', JSON.stringify(records, null, 2))
  }
  if (modal === 'login') return <Login close={close} />
  const allowed=demo||!!hub.permissions?.social_ok
  const currentCount=Array.isArray(data.history)?data.history.length:0
  async function shareProfile(){
    if(!allowed||!p.listed)return notify('Seu perfil está reservado. Habilite a busca primeiro, se sua conta permitir.')
    const url=location.origin+'/#pessoa/'+encodeURIComponent(id)
    try {if(navigator.share)await navigator.share({title:'Perfil PRIME',text:'Meu perfil no PRIME',url});else {await navigator.clipboard.writeText(url);notify('Link do perfil copiado')}}
    catch(e){if(e?.name!=='AbortError')notify('Não foi possível compartilhar.')}
  }
  async function shareApp(){
    const url=location.origin+'/conheca'
    try {if(navigator.share)await navigator.share({title:'Conheça o PRIME',text:'Treine, registre e evolua com o PRIME.',url});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);notify('Link de divulgação copiado')}else open('invite')}
    catch(e){if(e?.name!=='AbortError')open('invite')}
  }
  const settingsRow=(Glyph,label,desc,fn)=><button type="button" className="profile-setting-row" onClick={fn}><Glyph size={20}/><span><b>{label}</b>{desc&&<small>{desc}</small>}</span><ChevronRight size={18}/></button>
  return (
    <div className="stack slim prime-profile">
      <div className="profile-topline"><div><h1>@{p.handle}</h1><small>{p.listed&&allowed?'Visível na busca elegível':'Perfil reservado'}</small></div><Icon icon={Settings} label="Configurações" onClick={()=>open('settings')}/></div>
      <section className="profile-header">
        <div className="profile-identity"><Avatar p={p} size={92}/><div><h2>{p.name}</h2>{p.bio&&<p>{p.bio}</p>}<small>{[p.interests,p.achievement].filter(Boolean).join(' · ')}</small></div></div>
        <div className="profile-stats"><div><b>{currentCount}</b><small>treinos registrados</small></div><div><b>{data.goal||0}</b><small>meta semanal</small></div>{allowed&&<SocialStats profileID={id}/>}</div>
        {(data.gym||data.city||data.unitName)&&<div className="profile-location"><MapPin size={17}/><div>{[data.unitName,data.gym,data.city].filter(Boolean).join(' · ')}<small>{data.shareGym&&allowed?'Visível no perfil, quando permitido':'Somente você'}</small></div></div>}
        <div className="profile-actions"><button className="secondary" onClick={()=>open('edit')}><PenLine size={16}/> Editar perfil</button><button className="secondary" onClick={()=>go('social',{create:true})}><Plus size={16}/> Criar conteúdo</button>{p.listed&&allowed&&!demo&&<Icon icon={Share2} label="Compartilhar perfil" onClick={shareProfile}/>}</div>
      </section>
      {!allowed&&<p className="profile-access-note"><LockKeyhole size={18}/><span>Seu perfil e seus registros estão disponíveis. Algumas interações dependem das permissões da conta. <button className="link" onClick={()=>go('support',{category:'Privacidade'})}>Saiba mais</button></span></p>}
      <div className="profile-content-tabs" role="group" aria-label="Conteúdo do perfil">
        {[['posts','Publicações',Grid3X3],['shorts','Curtos',Video],['stories','Stories',Images],['private','Coleções',LockKeyhole],['saved','Salvos',Bookmark]].map(([value,title,Glyph])=><button key={value} type="button" aria-pressed={profileTab===value} onClick={()=>setProfileTab(value)}><Glyph size={18}/><span>{title}</span></button>)}
      </div>
      {profileTab==='private'&&<>
        <h3>Meu conteúdo</h3>
        <PrivateMediaGrid kind="all"/><PendingMedia/>{demo&&<small>Na demonstração, suas mídias ficam apenas neste navegador.</small>}
        <button className="secondary" onClick={()=>go('gallery')}>Abrir fotos privadas de evolução <ChevronRight size={18}/></button>
      </>}
      {profileTab==='posts'&&<><h3>Minhas publicações</h3>{allowed&&<div className="profile-shared-grid"><small>Compartilhadas com conexões</small><SocialProfileContent profileID={id} own hideTabs includePrivate={false}/></div>}<PrivateMediaGrid kind="post"/><PendingMedia/></>}
      {profileTab==='shorts'&&<><h3>Meus curtos</h3><PrivateMediaGrid kind="short"/></>}
      {profileTab==='stories'&&<><h3>Minhas histórias</h3><PrivateMediaGrid kind="story"/></>}
      {profileTab==='saved'&&(allowed?<SavedPosts/>:<div className="dm-empty"><Bookmark size={32}/><h3>Suas publicações salvas</h3><p>Você poderá salvar as publicações que tiver permissão para ver na rede social. Seu conteúdo particular continua nas suas coleções.</p><button className="secondary" onClick={()=>setProfileTab('private')}>Minhas coleções</button></div>)}
      {modal==='invite'&&<Modal title="Convidar pessoas" onClose={close}><label>Link público<input readOnly value={location.origin+'/conheca'} onFocus={e=>e.target.select()}/></label><small>O link não concede acesso à sua conta.</small><button className="primary" onClick={close}>Concluir</button></Modal>}
      {modal==='settings'&&<Modal title="Configurações" onClose={close}>
        <div className="profile-settings-list">
          {settingsRow(UserRound,'Conta e perfil','Nome, bio e visibilidade',()=>open('edit'))}
          {settingsRow(Monitor,'Aparência','Tema, cor, texto e movimento',()=>open('appearance'))}
          {settingsRow(Dumbbell,'Treino','Som, vibração e incrementos',()=>open('training'))}
          {settingsRow(CalendarDays,'Agenda','Organize seus dias',()=>{close();go('agenda')})}
          {settingsRow(Activity,'Evolução','Histórico e progresso',()=>{close();go('stats')})}
          {settingsRow(Bell,'Notificações',null,()=>{close();go('alerts')})}
          {settingsRow(LockKeyhole,'Privacidade e dados','Backup e exclusão de conta',()=>open('data'))}
          {settingsRow(CircleHelp,hub.permissions?.moderator?'Moderação e suporte':'Ajuda e suporte',null,()=>{close();go('support')})}
          {settingsRow(Share2,'Convidar pessoas','Compartilhar o link público do PRIME',shareApp)}
          {settingsRow(Users,'Academias e grupos',null,()=>{close();go('clubs')})}
          {settingsRow(HeartPulse,'Saúde',null,()=>{close();go('health')})}
        </div>
        {demo&&<><small>Perfis fictícios da demonstração.</small><button className="secondary" onClick={()=>open('switch')}>Trocar perfil de teste</button></>}
        {!demo&&(hub.permissions?.professional||hub.permissions?.plus_until)&&<Benefits/>}
        <button className="secondary" onClick={logout}><LogOut size={17}/> Sair</button><small>PRIME {packageInfo.version} · Treino essencial gratuito</small>
      </Modal>}
      {modal==='appearance'&&<Modal title="Minha aparência" onClose={close}><AppearanceSettings value={data.appearance} onChange={appearance=>patch({appearance})}/></Modal>}
      {modal==='training'&&<Modal title="Preferências de treino" onClose={close}>
        <Toggle label="Som no descanso" sub="Enquanto a página estiver ativa, se o aparelho permitir." value={data.sound} onChange={sound=>patch({sound})}/>
        <Toggle label="Vibrar no descanso" value={data.vibrate!==false} onChange={vibrate=>patch({vibrate})}/>
        <Toggle label="Mostrar stories no início" sub="Escolha se as histórias ficam também na tela de treino." value={data.homeStories!==false} onChange={homeStories=>patch({homeStories})}/>
        <label>Incremento dos botões de carga<Choice value={data.step} onChange={e=>patch({step:+e.target.value})}>{[.25,.5,1,1.25,2,2.5,5,10].map(s=><option key={s} value={s}>{num(s)} kg</option>)}</Choice></label>
        {data.unitName&&<button className="secondary" onClick={()=>patch({unitName:'',unitId:null,unitEquipment:[]})}>Desvincular unidade privada</button>}
        <button className="primary" onClick={close}>Concluir</button>
      </Modal>}
      {modal==='data'&&<Modal title="Privacidade e dados" onClose={close}>
        <small>{status}</small>
        <button className="secondary" onClick={()=>{close();go('gallery')}}>Fotos privadas de evolução</button>
        <button className="secondary" onClick={backup}><ArrowDownToLine size={18}/> Baixar perfil e registros (JSON)</button><small>Inclui dados e metadados das mídias. Baixe os arquivos originais diretamente nas coleções.</small>
        {!demo&&<button className="secondary" onClick={()=>open('password')}>Alterar senha</button>}
        {demo&&<button className="link" onClick={()=>confirm('Restaurar demonstração?','Os dados fictícios deste navegador serão restaurados.',resetSample,'Restaurar')}><RefreshCw size={18}/> Restaurar demonstração</button>}
        <button className="link danger" onClick={()=>{type('');open('delete')}}><Trash2 size={18}/> Excluir {demo?'perfil local':'conta'}</button>
      </Modal>}
      {modal === 'edit' && (
        <Modal title="Editar perfil" onClose={close}>
          <EditProfile close={close} />
        </Modal>
      )}
      {modal === 'switch' && (
        <Modal title="Trocar perfil" onClose={close}>
          <Accounts
            onSelect={(u) => {
              close()
              switchUser(u)
            }}
            onCreate={() => switchUser(uid())}
            login={() => open('login')}
          />
        </Modal>
      )}
      {modal === 'password' && (
        <Modal title="Alterar senha" onClose={close}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if(passwordPending)return
              const pwd=e.target.elements.pwd.value
              if(pwd!==e.target.elements.confirmPwd.value)return notify('As senhas precisam ser iguais.')
              setPasswordPending(true)
              try {
                await ask(sb.auth.updateUser({ password: pwd }))
                close()
                notify('Senha alterada')
              } catch (err) {
                notify(reason(err))
              } finally {setPasswordPending(false)}
            }}
          >
            <label>Nova senha<input
              name="pwd"
              type="password"
              required
              minLength="8"
              maxLength="128"
              autoComplete="new-password"
              placeholder="Nova senha"
            /></label>
            <label>Confirmar nova senha<input name="confirmPwd" type="password" required minLength="8" maxLength="128" autoComplete="new-password" /></label>
            <button className="primary" disabled={passwordPending}>{passwordPending?'Salvando…':'Salvar senha'}</button>
          </form>
        </Modal>
      )}
      {modal === 'delete' && (
        <Modal title="Excluir conta" onClose={close}>
          <p>
            Seu perfil, treinos, mensagens e publicações serão apagados. Digite EXCLUIR para
            confirmar.
          </p>
          <input
            value={typed}
            aria-label="Confirmação de exclusão"
            onChange={(e) => type(e.target.value)}
          />
          <button
            className="secondary danger"
            disabled={typed !== 'EXCLUIR'}
            onClick={async () => {
              type('')
              try {
                await erase(id)
                await logout(true)
              } catch (e) {
                close()
                notify(reason(e))
              }
            }}
          >
            Excluir definitivamente
          </button>
        </Modal>
      )}
    </div>
  )
}

