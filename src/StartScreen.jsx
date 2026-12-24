import React from 'react'
import { ArrowRight, Check, ChevronRight, Activity, Dumbbell, Images, LockKeyhole } from 'lucide-react'
import { Brand } from './ui.jsx'
import { Terms, PublicLinks } from './Community.jsx'
import './welcome.css'

export function StartScreen({ onSignIn, onSignUp, onDemo }) {
  return <main className="prime-landing" aria-labelledby="prime-start-title">
    <header className="landing-header">
      <Brand/>
      <button type="button" className="landing-signin" onClick={onSignIn}>Entrar <ArrowRight size={17}/></button>
    </header>
    <div className="landing-main">
      <section className="landing-copy">
        <span className="landing-kicker"><span/> TREINE COM O PRIME</span>
        <h1 id="prime-start-title">Registre seu treino.<br/><span>Veja sua evolução.</span></h1>
        <p>Suas fichas, séries, recordes e momentos de treino no mesmo lugar. Organize a rotina e compartilhe o que escolher, no público permitido.</p>
        <div className="landing-actions">
          <button className="primary" onClick={onSignUp}>Criar conta grátis <ArrowRight size={19}/></button>
          <button className="secondary" onClick={onSignIn}>Já tenho conta</button>
        </div>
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
    <footer className="landing-footer">
      <div><Terms/><PublicLinks/></div>
      <small>PRIME · Treine, registre, evolua.</small>
    </footer>
  </main>
}
