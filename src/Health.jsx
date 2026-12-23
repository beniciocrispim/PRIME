import { reviewed } from './Extras.jsx'
import React, { useState } from 'react'
import {
  Apple,
  Footprints,
  Droplets,
  MoonStar,
  ArrowUpRight,
  ChevronRight,
  Bookmark,
  Share2,
  HeartPulse,
  Check,
} from 'lucide-react'
import { Head, Icon, Segments, Empty, useApp } from './ui.jsx'
const sources = [
  ['CDC · Sono', 'https://www.cdc.gov/sleep/about/index.html'],
  [
    'CDC · Água e saúde',
    'https://www.cdc.gov/healthy-weight-growth/water-healthy-drinks/index.html',
  ],
  ['OMS · Movimento', 'https://www.who.int/news-room/fact-sheets/detail/physical-activity'],
  ['OMS · Alimentação', 'https://www.who.int/news-room/fact-sheets/detail/healthy-diet'],
]
const tips = [
  [
    1,
    Droplets,
    'Hidratação',
    'Leve água para o treino',
    'Deixe uma garrafa reutilizável perto da mochila. A necessidade de água varia com a atividade e o calor.',
  ],
  [
    0,
    MoonStar,
    'Sono',
    'Reserve tempo para dormir',
    'Adolescentes de 13 a 17 anos geralmente precisam de 8 a 10 horas de sono. Ao marcar um treino cedo, conte também o tempo de se preparar e chegar à academia.',
  ],
  [
    2,
    Footprints,
    'Movimento',
    'Uma caminhada também conta',
    'Combinar uma caminhada com um amigo é uma forma simples de incluir movimento em um dia corrido.',
  ],
  [
    3,
    Apple,
    'Alimentação',
    'Varie o prato',
    'Combine legumes, verduras, frutas, feijão e cereais integrais ao longo da semana. Escolha alimentos que você goste e consiga manter na rotina.',
  ],
  [
    0,
    MoonStar,
    'Sono',
    'Desligue as telas antes de dormir',
    'Experimente desligar as telas pelo menos 30 minutos antes de deitar. Deixe a ficha de amanhã pronta mais cedo.',
  ],
  [
    1,
    Droplets,
    'Hidratação',
    'Comece pela garrafa',
    'Se você esquece de beber água, leve uma garrafa para a escola ou o trabalho e aproveite as pausas para reabastecer.',
  ],
  [
    2,
    Footprints,
    'Movimento',
    'Faça uma pausa para se mexer',
    'Passou muito tempo sentado? Levante e caminhe um pouco entre as tarefas. Períodos curtos de movimento também contam.',
  ],
  [
    0,
    MoonStar,
    'Sono',
    'Crie uma rotina de sono',
    'Tente dormir e acordar em horários parecidos nos dias de treino e de descanso. Um quarto fresco e silencioso pode ajudar.',
  ],
  [
    3,
    Apple,
    'Alimentação',
    'Fruta pode ser uma opção prática',
    'Escolha uma fruta que seja fácil de levar na bolsa. Variar as frutas e os vegetais ajuda a diversificar a alimentação.',
  ],
  [
    0,
    MoonStar,
    'Sono',
    'Observe o horário da cafeína',
    'Se o sono anda difícil, evite cafeína à tarde e à noite. Veja como se sente ao acordar depois de alguns dias.',
  ],
]
const day = () =>
  Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) % tips.length
export function HealthLine() {
  const { go } = useApp()
  if (!reviewed) return null
  const [s, G, label, title] = tips[day()]
  return (
    <button className="tipLine row" onClick={() => go('health')}>
      <span className={'squareTag tone' + s}>
        <G />
      </span>
      <span className="grow">
        <small>Dica de saúde · {label}</small>
        <b>{title}</b>
      </span>
      <ChevronRight />
    </button>
  )
}
export function Health() {
  const { data, patch, show } = useApp()
  const saved = data.tips || []
  const [category, filter] = useState('Todas')
  if (!reviewed)
    return (
      <div className="stack slim">
        <Head title="Fontes de saúde" back />
        <small>Conteúdo editorial em revisão. Acesse as fontes oficiais.</small>
        {sources.map(([n, url]) => (
          <a key={url} className="secondary" href={url} target="_blank" rel="noreferrer">
            {n}
          </a>
        ))}
      </div>
    )
  const ids = tips
    .map((_, i) => (i + day()) % tips.length)
    .filter(
      (i) =>
        category === 'Todas' ||
        tips[i][2] === category ||
        (category === 'Salvas' && saved.includes(i)),
    )
  return (
    <div className="stack slim">
      <Head title="Dicas de saúde" back kicker="Hábitos do dia a dia" />
      <div className="tipTabs">
        {['Todas', 'Salvas', ...new Set(tips.map((t) => t[2]))].map((s) => (
          <button key={s} className="soft" aria-pressed={category === s} onClick={() => filter(s)}>
            {s}
          </button>
        ))}
      </div>
      <small>
        Informações gerais de saúde. Para uma orientação individual, procure um profissional.
      </small>
      {ids.map((i) => {
        const [source, G, label, title, body] = tips[i]
        const [name, url] = sources[source],
          isSaved = saved.includes(i)
        return (
          <article key={i} className={'card stack tipCard tone' + source}>
            <div className="row">
              <span className="squareTag">
                <G />
              </span>
              <b className="grow">{label}</b>
              <Icon
                icon={Share2}
                label="Compartilhar dica"
                onClick={() =>
                  show('share', { text: title + '\n' + body + '\n' + name + ' · ' + url })
                }
              />
              <Icon
                icon={Bookmark}
                cls={isSaved ? 'filled' : ''}
                label={isSaved ? 'Remover dos salvos' : 'Salvar dica'}
                onClick={() =>
                  patch({ tips: isSaved ? saved.filter((k) => k !== i) : [...saved, i] })
                }
              />
            </div>
            <h2>{title}</h2>
            <p>{body}</p>
            <a href={url} rel="noreferrer" target="_blank">
              {name}
              <ArrowUpRight />
            </a>
          </article>
        )
      })}
      {!ids.length && (
        <Empty icon={Bookmark}>Toque no marcador de uma dica para encontrá-la aqui.</Empty>
      )}
    </div>
  )
}
