import React, { useState } from 'react'
import { ArrowRight, Check, ChevronRight, Activity, Dumbbell, Images, LockKeyhole, ChartNoAxesCombined, UsersRound, CalendarDays, Share2 } from 'lucide-react'
import { Brand } from './ui.jsx'
import { Terms, PublicLinks } from './Community.jsx'
import './welcome.css'
import { DEFAULT_SUPPORT_EMAIL } from './policy.js'
import preview from './session.webp'

export function StartScreen({ onSignIn, onSignUp, onDemo, signedIn=false }) {
  React.useEffect(()=>{document.title="PRIME · Diário de treino"},[])
  const [sharing,setSharing]=useState('')
  async function share(){
    const url=location.origin+'/conheca'
    try{
      if(navigator.share)await navigator.share({title:'Conheça o PRIME',text:'Treine, registre e acompanhe sua evolução.',url})
      else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);setSharing('Link copiado!')}
      else setSharing(url)
    }catch(e){if(e?.name!=='AbortError')setSharing(url)}
  }
  return <main className="prime-landing" aria-labelledby="prime-start-title">
    <header className="landing-header">
      <Brand/>
      <button type="button" className="landing-signin" onClick={onSignIn}>{signedIn?'Abrir app':'Entrar'} <ArrowRight size={17}/></button>
    </header>
    <div className="landing-main">
      <section className="landing-copy">
        <span className="landing-kicker"><span/> DIÁRIO DE TREINO</span>
        <h1 id="prime-start-title">Série por série.<br/><span>Treino por treino.</span></h1>
        <p>Monte sua ficha, marque cada série e veja qual carga usou na última vez. Compartilhe suas conquistas com quem treina com você.</p>
        <div className="landing-actions">
          <button className="primary" onClick={onSignUp}>{signedIn?'Abrir meu PRIME':'Criar conta'} <ArrowRight size={19}/></button>
          <a className="secondary" href="#rotina" onClick={e=>{e.preventDefault();document.getElementById('rotina').focus()}}>Conhecer o app</a>
        </div>
        <button type="button" className="link landing-preview-link" onClick={share}><Share2 size={17}/> Compartilhar PRIME</button>
        {sharing&&<small role="status">{sharing}</small>}
        {onDemo && <button className="link landing-preview-link" onClick={onDemo}>Explorar demonstração <ChevronRight size={16}/></button>}
        <div className="landing-promise"><LockKeyhole size={16}/><span>Você controla seus registros e sua privacidade.</span></div>
      </section>
      <figure className="productShot">
        <img src={preview} alt="Treino em andamento no PRIME, com exercício, carga e repetições editáveis" fetchPriority="high"/>
        <figcaption>Tela de treino · Dados de exemplo</figcaption>
      </figure>
    </div>
    <section id="rotina" tabIndex={-1} className="landing-features" aria-labelledby="features-title">
      <div><span className="landing-kicker"><span/> NO PRIME</span><h2 id="features-title">Do aquecimento ao histórico.</h2></div>
      <div className="landing-feature-grid">
       {[[Dumbbell,'Treine no seu ritmo','Crie fichas e registre cargas, repetições, descanso e séries.'],[Activity,'Cardio sem improviso','Registre etapas com tempo, velocidade e inclinação.'],[ChartNoAxesCombined,'Acompanhe a evolução','Consulte o histórico e compare os seus próprios resultados.'],[CalendarDays,'Organize a semana','Planeje treinos e compromissos na agenda.'],[Images,'Seu diário visual','Guarde fotos, stories e vídeos de treino no seu perfil privado.'],[UsersRound,'Comunidade de treino','Encontre assuntos e participe das áreas disponíveis para sua conta.']].map(([G,title,copy])=><article key={title}><G size={27}/><h3>{title}</h3><p>{copy}</p></article>)}
      </div>
    </section>
    <section className="questions" aria-label="Dúvidas frequentes">
      <h2>Dúvidas frequentes</h2>
      <details><summary>Posso usar a ficha do meu professor?</summary><p>Sim. Em Treinos, escolha Importar e depois Já tenho um treino, cole a ficha e confira exercícios e séries antes de salvar.</p></details>
      <details><summary>Como comparo minhas cargas?</summary><p>Abra Evolução e selecione o exercício. Toque nos pontos do gráfico para consultar cada registro.</p></details>
      <details><summary>Meu diário aparece no feed?</summary><p>Seu diário é privado. Para compartilhar algo, use a opção de publicação e confira quem poderá ver o conteúdo.</p></details>
    </section>
    <section className="landing-cta"><div><span className="landing-kicker">COMECE HOJE</span><h2>Monte sua primeira ficha.</h2><p>Comece do zero ou importe seu treino em texto.</p></div><button className="primary" onClick={signedIn?onSignIn:onSignUp}>{signedIn?'Abrir meu PRIME':'Criar conta'} <ArrowRight/></button></section>
    <footer className="landing-footer">
      <div><Terms/><PublicLinks/><a href={"mailto:"+(import.meta.env.VITE_SUPPORT_EMAIL||DEFAULT_SUPPORT_EMAIL)}>Contato</a></div>
      <small>PRIME · Treine, registre, evolua.</small>
    </footer>
  </main>
}
