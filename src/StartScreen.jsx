import React, { useState } from 'react'
import { ArrowRight, Check, ChevronRight, Activity, Dumbbell, Images, LockKeyhole, ChartNoAxesCombined, UsersRound, CalendarDays, Share2 } from 'lucide-react'
import { Brand } from './ui.jsx'
import { Terms, PublicLinks } from './Community.jsx'
import './welcome.css'

export function StartScreen({ onSignIn, onSignUp, onDemo, signedIn=false }) {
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
        <span className="landing-kicker"><span/> TREINE • REGISTRE • EVOLUA</span>
        <h1 id="prime-start-title">Treine com propósito.<br/><span>Evolua de verdade.</span></h1>
        <p>Acompanhe cada repetição, compare seus resultados e mantenha a rotina. Um espaço para suas fichas, cardio, diário e comunidade fitness.</p>
        <div className="landing-actions">
          <button className="primary" onClick={onSignUp}>{signedIn?'Abrir meu PRIME':'Criar conta grátis'} <ArrowRight size={19}/></button>
          <button className="secondary" onClick={onSignIn}>{signedIn?'Entrar no app':'Já tenho conta'}</button>
        </div>
        <button type="button" className="link landing-preview-link" onClick={share}><Share2 size={17}/> Compartilhar PRIME</button>
        {sharing&&<small role="status">{sharing}</small>}
        {onDemo && <button className="link landing-preview-link" onClick={onDemo}>Explorar demonstração <ChevronRight size={16}/></button>}
        <div className="landing-promise"><LockKeyhole size={16}/><span>Você controla seus registros e sua privacidade.</span></div>
      </section>
      <section className="landing-example" aria-labelledby="landing-example-title">
        <div className="landing-example-head"><span id="landing-example-title">Conheça uma rotina no PRIME</span><small>Exemplo ilustrativo</small></div>
        <div className="landing-app">
          <div className="landing-app-top"><Brand/><span>Hoje</span></div>
          <div className="landing-app-week">{['S','T','Q','Q','S','S','D'].map((d,i)=><span key={i} className={i===2?'selected':''}><small>{d}</small><b>{14+i}</b></span>)}</div>
          <div className="landing-app-workout"><span className="landing-icon"><Dumbbell size={23}/></span><div><small>FICHA DE EXEMPLO</small><b>Treino de pernas</b><p>4 exercícios • 12 séries</p></div></div>
          <div className="landing-app-series"><span><Check size={18}/> Leg press horizontal</span><b>3 séries</b></div>
          <div className="landing-app-series"><span><Check size={18}/> Cadeira extensora</span><b>3 séries</b></div>
          <div className="landing-app-series"><span><Activity size={18}/> Próximo exercício</span><b>Descanso</b></div>
          <div className="landing-app-progress"><span/><span/><span/><span/><span/><span/></div>
          <div className="landing-app-foot"><Images size={20}/><span>Registre momentos do treino na sua galeria</span></div>
        </div>
      </section>
    </div>
    <section className="landing-features" aria-labelledby="features-title">
      <div><span className="landing-kicker"><span/> UM LUGAR, SUA ROTINA</span><h2 id="features-title">Tudo que importa entre um treino e o próximo.</h2></div>
      <div className="landing-feature-grid">
       {[[Dumbbell,'Treine no seu ritmo','Crie fichas e registre cargas, repetições, descanso e séries.'],[Activity,'Cardio sem improviso','Registre etapas com tempo, velocidade e inclinação.'],[ChartNoAxesCombined,'Acompanhe a evolução','Consulte o histórico e compare os seus próprios resultados.'],[CalendarDays,'Organize a semana','Planeje treinos e compromissos na agenda.'],[Images,'Seu diário visual','Guarde fotos, stories e vídeos de treino no seu perfil privado.'],[UsersRound,'Comunidade de treino','Encontre assuntos e participe das áreas disponíveis para sua conta.']].map(([G,title,copy])=><article key={title}><G size={27}/><h3>{title}</h3><p>{copy}</p></article>)}
      </div>
    </section>
    <section className="landing-cta"><div><span className="landing-kicker">COMECE HOJE</span><h2>Seu progresso começa com um treino.</h2><p>Crie sua conta gratuitamente. Não pedimos cartão para começar.</p></div><button className="primary" onClick={signedIn?onSignIn:onSignUp}>{signedIn?'Abrir meu PRIME':'Criar conta grátis'} <ArrowRight/></button></section>
    <footer className="landing-footer">
      <div><Terms/><PublicLinks/></div>
      <small>PRIME · Treine, registre, evolua.</small>
    </footer>
  </main>
}
