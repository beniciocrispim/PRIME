import {clearJournal} from './journalStore.js'
import {TrainingLinks} from './Appearance.jsx'
import { PhotoPicker } from './PhotoPicker.jsx'
import { Choice } from './Choice.jsx'
import { termsVersion, Terms, Benefits, PublicLinks } from './Community.jsx'
import hero from './art/welcome.webp'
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
} from 'lucide-react'
import { useApp, Avatar, Head, Toggle, Modal, Brand, Icon, download } from './ui.jsx'
import { uid, num } from './core.js'
import { sb, demo, ask, reason, sample, resetSample, profileWrite, erase } from './store.js'

export function Welcome({ children }) {
  return (
    <div className="welcome auth-shell">
      <section>
        <img className="auth-cover-photo" src={hero} alt=""/>
        <Brand />

      </section>
      <div className="card stack">{children}</div>
    </div>
  )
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
    [now, setNow] = useState(Date.now())
  const busyRef=useRef(false)
  const remaining=Math.max(0,Math.ceil((eligibleAt-now)/1000))
  useEffect(()=>{
    if(mode!=='confirmar' || !remaining)return
    const t=setInterval(()=>setNow(Date.now()),1000)
    return ()=>clearInterval(t)
  },[mode,remaining>0])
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
        const res=await ask(sb.auth.signUp({...creds,options:{emailRedirectTo:address,data:{terms_version:termsVersion}}}))
        if(!res.session){change('confirmar');cooldown()}
      }
      if(mode==='reset'){
        await ask(sb.auth.resetPasswordForEmail(email.trim(),{redirectTo:address}))
        change('login');say('Se houver uma conta, você receberá o link de recuperação por e-mail.')
      }
      if(mode==='nova'){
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
          {mode==='criar'&&<label className="prime-check"><input type="checkbox" required checked={accepted} disabled={busy} onChange={e=>accept(e.target.checked)}/><span>Li e aceito os termos e a política de privacidade abaixo.</span></label>}
          {mode==='login'&&<button type="button" className="link" disabled={busy} onClick={()=>change('reset')}>Esqueci minha senha</button>}
          {msg&&<p role="status" className="auth-message">{msg}</p>}
          <button className="primary" disabled={busy||demo}>{busy?'Aguarde…':title[mode]} <ArrowRight/></button>
        </form>
        {mode!=='nova'&&<button className="secondary" disabled={busy} onClick={()=>change(mode==='login'?'criar':'login')}>{mode==='login'?'Criar conta':'Voltar para entrar'}</button>}
      </>}
      <Terms/>
      <PublicLinks/>
    </Welcome>
}
async function shrink(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 10000000) throw Error()
  const u = URL.createObjectURL(file)
  try {
    const im = new Image()
    im.src = u
    await im.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 216
    const m = Math.min(im.width, im.height)
    canvas
      .getContext('2d')
      .drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 216, 216)
    const result = canvas.toDataURL('image/jpeg', 0.77)
    if (result.length > 64000) throw Error()
    return result
  } finally {
    URL.revokeObjectURL(u)
  }
}
export function EditProfile({ close, initial }) {
  const { p, data, patch, id, setProfile, logout, notify, hub } = useApp()
  const allowed = demo || !!hub.permissions?.social_ok
  const [a, set] = useState({
    name: p?.name || '',
    handle: p?.handle || '',
    bio: p?.bio || '',
    photo: p?.photo || '',
    listed: p?.listed || false,
    city: data.city,
    gym: data.gym,
    shareGym: data.shareGym,
    goal: data.goal,
    focus: data.focus,
    experience: data.experience || 'Começando',
    equipment: data.equipment || 'Academia',
    interests: p?.interests || '',
    achievement: p?.achievement || '',
  })
  const [busy, wait] = useState(false),
    [msg, say] = useState('')
  const change = (k, v) => set((t) => ({ ...t, [k]: v }))
  const fields = (label, k, len, hint = '') => (
    <label>
      {label}
      <input
        value={a[k]}
        maxLength={len}
        required={['name', 'handle'].includes(k)}
        placeholder={hint}
        onChange={(e) =>
          change(
            k,
            k === 'handle' ? e.target.value.toLowerCase().replace(/^@/, '') : e.target.value,
          )
        }
      />
    </label>
  )
  async function send(e) {
    e.preventDefault()
    if (p && !demo && !hub.loaded)
      return say('Conecte-se para verificar as permissões do perfil antes de editar.')
    if (!a.name.trim() || !/^[a-z0-9_]{3,25}$/.test(a.handle))
      return say('Preencha o nome e use de 3 a 25 letras sem acento, números ou _ no usuário.')
    wait(true)
    try {
      const { city, gym, goal, focus, equipment, experience, ...profile } = a
      const shareGym = allowed && a.shareGym
      delete profile.shareGym
      profile.listed = allowed && profile.listed
      const saved = await profileWrite(id, !!p, {
        ...profile,
        name: a.name.trim(),
        city: shareGym ? city.trim() : '',
        gym: shareGym ? gym.trim() : '',
      })
      setProfile(saved)
      patch({ city: city.trim(), gym: gym.trim(), shareGym, goal, focus, equipment, experience })
      close?.()
      notify('Perfil salvo')
    } catch (e) {
      say(reason(e))
    } finally {
      wait(false)
    }
  }
  return (
    <form className={"stack slim profile-editor "+(initial?"onboarding":"")} onSubmit={send}>
      {initial && (
        <>
          <header className="profile-intro"><Brand/><h1>Seu perfil</h1><p>Personalize sua conta para começar a treinar.</p></header>
        </>
      )}
      {initial&&<details><summary>Adicionar foto (opcional)</summary><PhotoPicker label="Escolher foto" front onError={say} onPhoto={async f=>change("photo",await shrink(f))}/>{a.photo&&<button type="button" onClick={()=>change("photo","")}>Remover</button>}</details>}
      {!initial&&<div className="profile-photo row">
        <Avatar p={a} size={82} />
        <PhotoPicker label={a.photo?'Alterar foto':'Adicionar foto'} className="secondary" front max={10000000} onError={say} onPhoto={async f => {
          try { change('photo', await shrink(f)); say('') }
          catch { say('Escolha uma foto JPG, PNG ou WebP de até 10 MB.') }
        }} />
        {a.photo && <Icon label="Remover foto" icon={Trash2} onClick={() => change('photo', '')} />}
      </div>}
      {fields('Nome ou apelido', 'name', 48, 'Seu nome')}
      {fields('Nome de usuário', 'handle', 25, 'ex. meu_treino')}
      {!initial&&<label>
        Bio
        <textarea maxLength={180} value={a.bio} onChange={(e) => change('bio', e.target.value)} />
      </label>}
      <h2 className="field-section">Seu treino</h2>
      <div className="grid2">
        <label>
          Meta semanal
          <Choice value={a.goal} onChange={(e) => change('goal', +e.target.value)}>
            {[1, 2, 3, 4, 5, 6, 7].map((x) => (
              <option key={x} value={x}>
                {x} {x === 1 ? 'treino' : 'treinos'}
              </option>
            ))}
          </Choice>
        </label>
        <label>
          Objetivo
          <Choice value={a.focus} onChange={(e) => change('focus', e.target.value)}>
            {['Massa e força', 'Mobilidade', 'Resistência', 'Condicionamento', 'Consistência'].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </Choice>
        </label>
      </div>
      <div className="grid2">
        {[
          ['experience', 'Experiência', ['Começando', 'Intermediária', 'Avançada']],
          [
            'equipment',
            'Equipamento',
            ['Academia', 'Só halteres', 'Peso corporal', 'Barra e anilhas', 'Polia', 'Máquinas'],
          ],
        ].map(([k, title, list]) => (
          <label key={k}>
            {title}
            <Choice value={a[k]} onChange={(e) => change(k, e.target.value)}>
              {list.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Choice>
          </label>
        ))}
      </div>
      {!initial&&<><h2 className="field-section">Detalhes do perfil</h2>
      {fields('Interesses (opcional)', 'interests', 100, 'O que você gosta de treinar?')}
      {fields('Conquista (opcional)', 'achievement', 90)}
      {allowed ? (
        <Toggle
          value={a.listed}
          onChange={(v) => change('listed', v)}
          label="Aparecer na busca"
          sub="Membros podem ver seu perfil e enviar convites. Se desligado, só amigos e pessoas com convites pendentes veem o perfil."
        />
      ) : (
        <small>Sua academia e seu perfil ficam privados.</small>
      )}
      {fields('Academia (opcional)', 'gym', 70, 'Nome da academia')}
      {fields('Cidade e estado (opcional)', 'city', 60, 'Cidade, UF')}
      {allowed && (
        <Toggle
          label="Mostrar academia e cidade"
          value={a.shareGym}
          onChange={(v) => change('shareGym', v)}
          sub="Exibe esses dois campos para quem vê seu perfil. Evite endereço e horários."
        />
      )}
      </>}
      {msg && <p className="danger">{msg}</p>}
      <button className="primary" disabled={busy}>
        <Check />
        Salvar perfil
      </button>
      {initial && (
        <button className="link" type="button" onClick={logout}>
          Sair
        </button>
      )}
    </form>
  )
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
export function Profile() {
  const { p, id, data, patch, go, confirm, logout, switchUser, status, notify, hub } = useApp()
  const [modal, open] = useState(''),
    [typed, type] = useState('')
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
    download('PRIME-backup.json', JSON.stringify(records, null, 2))
  }
  if (modal === 'login') return <Login close={close} />
  return (
    <div className="stack slim">
      <Head
        title="Meu perfil"
        action={<Icon icon={PenLine} label="Editar perfil" onClick={() => open('edit')} />}
      />
      <div className="card stack">
        <div className="row">
          <Avatar p={p} size={78} />
          <div className="grow">
            <h2>{p.name}</h2>
            <small>
              @{p.handle} · {p.listed ? 'Visível na busca' : 'Reservado'}
            </small>
          </div>
        </div>
        {p.bio && <p>{p.bio}</p>}
        <div className="choice3"><button onClick={()=>go('diary')}>Meu diário</button><button onClick={()=>go('appearance')}>Aparência</button></div>
        <TrainingLinks/>
        <small>
          {[data.experience, data.equipment, p.interests, p.achievement]
            .filter(Boolean)
            .join(' · ')}
        </small>
        {data.unitName && (
          <div className="stack">
            <b>{data.unitName} · Privada</b>
            <button
              className="link"
              onClick={() => patch({ unitName: '', unitId: null, unitEquipment: [] })}
            >
              Desvincular unidade
            </button>
          </div>
        )}
        {(data.gym || data.city) && (
          <div className="row">
            <MapPin size={19} />
            <div>
              {[data.gym, data.city].filter(Boolean).join(' · ')}
              <small>{data.shareGym ? 'No perfil social' : 'Só você vê'}</small>
            </div>
          </div>
        )}
        <div className="row spread">
          <b>{data.focus}</b>
          <span className="pill">{data.goal}x por semana</span>
        </div>
        <button className="secondary" onClick={() => open('edit')}>
          Editar perfil e privacidade
        </button>
      </div>
      {demo && (
        <div className="card stack">
          <h2>Demonstração</h2>
          <p>Perfis e mensagens ficam neste navegador. Use dados fictícios.</p>
          <button className="primary" onClick={() => open('switch')}>
            <Users />
            Trocar perfil
          </button>
          <button className="link" onClick={() => open('login')}>
            Ver tela de login
          </button>
        </div>
      )}
      <div className="card stack">
        <h2>Acesso rápido</h2>
        <button className="secondary" onClick={() => go('clubs')}>
          Academias e grupos
        </button>
        <button className="secondary" onClick={() => go('support')}>
          {hub.permissions?.moderator ? 'Moderação e indicadores' : 'Suporte e privacidade'}
        </button>
        <small>PRIME 3.0 prévia · Treino essencial gratuito</small>
        <div className="profileNav">
          {[
            ['alerts', 'Notificações'],
            ['stats', 'Evolução'],
            ['health', 'Dicas de saúde'],
            ['social', 'Meus amigos'],
          ].map(([k, label]) => (
            <button
              className="secondary"
              key={k}
              onClick={() => go(k, k === 'social' ? { tab: 'people' } : {})}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {!demo && (hub.permissions?.professional || hub.permissions?.plus_until) && <Benefits />}
      <div className="card stack">
        <h2>Preferências</h2>
        <Toggle
          label="Som no descanso"
          sub="Enquanto a página estiver ativa, se o aparelho permitir."
          value={data.sound}
          onChange={(sound) => patch({ sound })}
        />
        <Toggle
          label="Vibrar no descanso"
          value={data.vibrate !== false}
          onChange={(vibrate) => patch({ vibrate })}
        />
        <label>
          Incremento dos botões de carga
          <Choice value={data.step} onChange={(e) => patch({ step: +e.target.value })}>
            {[0.25, 0.5, 1, 1.25, 2, 2.5, 5, 10].map((s) => (
              <option key={s} value={s}>
                {num(s)} kg
              </option>
            ))}
          </Choice>
        </label>
      </div>
      <div className="card stack">
        <h2>Meus dados</h2>
        {!demo && (
          <button className="secondary" onClick={() => go('gallery')}>
            Fotos privadas de evolução
          </button>
        )}
        <small>{status}</small>
        <button className="secondary" onClick={backup}>
          <ArrowDownToLine />
          Baixar perfil e treinos
        </button>
        {!demo && (
          <button className="secondary" onClick={() => open('password')}>
            Alterar senha
          </button>
        )}
        <button className="secondary" onClick={logout}>
          <LogOut />
          Sair
        </button>
        {demo && (
          <button
            className="link"
            onClick={() =>
              confirm(
                'Restaurar demonstração?',
                'Todos os perfis de teste e registros locais desta demonstração serão substituídos pelos iniciais.',
                resetSample,
                'Restaurar',
              )
            }
          >
            <RefreshCw />
            Restaurar demonstração
          </button>
        )}
        <button
          className="link danger"
          onClick={() => {
            type('')
            open('delete')
          }}
        >
          <Trash2 />
          Excluir {demo ? 'perfil local' : 'conta'}
        </button>
      </div>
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
              try {
                await ask(sb.auth.updateUser({ password: e.target.elements.pwd.value }))
                close()
                notify('Senha alterada')
              } catch (err) {
                notify(reason(err))
              }
            }}
          >
            <input
              name="pwd"
              type="password"
              required
              minLength="8"
              maxLength="128"
              autoComplete="new-password"
              placeholder="Nova senha"
            />
            <button className="primary">Salvar senha</button>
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
                await clearJournal(id).catch(()=>notify('Apague os dados locais deste site para limpar o diário.'))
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
