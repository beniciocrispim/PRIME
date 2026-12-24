import React from 'react'
import { ArrowRight, Dumbbell, ChartNoAxesCombined, CalendarDays } from 'lucide-react'
import { Brand } from './ui.jsx'
import { Terms, PublicLinks } from './Community.jsx'
import hero from './art/welcome.webp'
import './welcome.css'

const features = [
  [Dumbbell, 'Treine no seu ritmo', 'Crie suas fichas e registre as séries.'],
  [ChartNoAxesCombined, 'Acompanhe sua evolução', 'Cargas, repetições e histórico.'],
  [CalendarDays, 'Mantenha a rotina', 'Organize os dias de treino.'],
]

export function StartScreen({ onSignIn, onSignUp, onDemo }) {
  return (
    <main className="prime-start" aria-labelledby="prime-start-title">
      <div className="prime-start-hero">
        <img src={hero} alt="" fetchPriority="high" width="906" height="1200"/>
        <div className="prime-start-logo"><Brand/></div>
        <div className="prime-start-photo-line" aria-hidden="true"/>
      </div>
      <div className="prime-start-content">
        <div className="prime-start-copy">
          <h1 id="prime-start-title">Seu treino.<br/> <span>Sua evolução.</span></h1>
          <p>Tudo para você treinar, acompanhar seus resultados e construir uma rotina de verdade.</p>
        </div>
        <ul className="prime-start-features">
          {features.map(([Symbol,title,description]) => (
            <li key={title}><Symbol aria-hidden="true"/><div><b>{title}</b><small>{description}</small></div></li>
          ))}
        </ul>
        <div className="prime-start-actions">
          <button className="primary prime-start-cta" onClick={onSignUp}>Criar minha conta <ArrowRight aria-hidden="true"/></button>
          <button className="prime-start-login" onClick={onSignIn}>Já tenho conta <b>Entrar</b></button>
          {onDemo && <button className="link" onClick={onDemo}>Explorar demonstração</button>}
        </div>
        <Terms/>
        <PublicLinks/>
      </div>
    </main>
  )
}
