import React from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { Brand } from './ui.jsx'
import { PublicLinks } from './Community.jsx'
import './welcome.css'

export function StartScreen({ onSignIn, onSignUp, onDemo }) {
  return (
    <main className="entry3">
      <header>
        <Brand />
        <button onClick={onSignIn}>
          Entrar <ArrowRight size={17} />
        </button>
      </header>
      <section>
        <div>
          <h1>
            Seu treino,
            <br />
            série por <em>série.</em>
          </h1>
          <p>Monte a ficha, registre as cargas e veja onde parou no último treino.</p>
        </div>
        <figure>
          <figcaption>
            Exemplo de treino <span>2 de 3 séries</span>
          </figcaption>
          <h2>Supino inclinado</h2>
          <div className="entrySets">
            {['15 kg', '18 kg', '18 kg'].map((kg, i) => (
              <div key={i}>
                <small>{i < 2 ? <Check size={18} /> : 'Agora'}</small>
                <b>{kg}</b>
                <small>{[12, 10, 10][i]} reps</small>
              </div>
            ))}
          </div>
          <div className="entryLine">
            <b />
          </div>
          <small>Após o treino, escolha o que compartilhar.</small>
        </figure>
        <div>
          <button className="primary prime-start-cta" onClick={onSignUp}>
            Criar minha conta <ArrowRight />
          </button>
          {onDemo && (
            <button className="link" onClick={onDemo}>
              Explorar demonstração
            </button>
          )}
        </div>
      </section>
      <PublicLinks />
    </main>
  )
}
