import { Report } from './Report.jsx'
import {isTimed,activityTotals,activityDetails,activityLabel} from './cardio.js'
import { Choice } from './Choice.jsx'
import { Comparison } from './Extras.jsx'
import { isWarm } from './core.js'
import React, { useState } from 'react'
import { TrendingUp, ArrowDownToLine, ChevronLeft, ChevronRight, Trophy } from 'lucide-react'
import { useApp, Head, Segments, Empty, Icon, download } from './ui.jsx'
import { Record } from './Home.jsx'
import {
  num,
  goalPoints,
  identity,
  performed,
  dateLabel,
  keyDay,
  workVolume,
  dateAt,
  dayIndex,
  days,
  unit,
} from './core.js'
export function Stats() {
  const { data, go } = useApp(),
    { history } = data
  const [month, offset] = useState(0),
    [day, selectDay] = useState(''),
    [choose, select] = useState(''),
    [metric, set] = useState('weight')
  const names = [
    ...new Set(
      history.flatMap((h) =>
        h.items.filter((x) => performed(x).some((s) => !isWarm(s))).map(identity),
      ),
    ),
  ]
  const [period, setPeriod] = useState(0)
  const name = names.includes(choose) ? choose : names[0],
    allPoints = goalPoints(history, name),
    points = period ? allPoints.filter(t => new Date(t.date).getTime() >= Date.now()-period*86400000) : allPoints,
    last = points.at(-1)
  const labels = { weight: 'kg', volume: 'kg', reps: last?.unit, seconds:'s', distance:'km' }
  const timed=last?.timed
  const knownDistance=points.some(p=>p.distanceKnown)
  const activeMetric=timed?(metric==='distance'&&knownDistance?'distance':'seconds'):['seconds','distance'].includes(metric)?'weight':metric
  const [at, focus] = useState(null),
    idx = Math.min(at ?? points.length - 1, points.length - 1)
  const max = Math.max(...points.map((p) => p[activeMetric]), 1)
  const position = (i) => (points.length === 1 ? 260 : 25 + (i * 470) / (points.length - 1))
  const y = (i) => 156 - (points[i][activeMetric] * 128) / max
  const path = points.map((p, i) => activeMetric==='distance'&&!p.distanceKnown?'':((i&&!(activeMetric==='distance'&&!points[i-1].distanceKnown))?'L':'M')+position(i)+','+y(i)).join(' ')
  const date = new Date(),
    first = new Date(date.getFullYear(), date.getMonth() + month, 1)
  const monthly = history.filter((h) => keyDay(h.end).slice(0, 7) === keyDay(first).slice(0, 7))
  const list = day ? monthly.filter((h) => keyDay(h.end) === day) : monthly
  const change = (dir) => {
    offset(month + dir)
    selectDay('')
  }
  const csv = () => {
    const cell = (x) =>
      '"' +
      String(x)
        .replace(/^[\s\u0000-\u001f]*[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"'
    const rows = history.flatMap((h) =>
      h.items.flatMap((x) =>
        x.sets
          .map((s, i) =>
            s.done
              ? [
                  keyDay(h.end),
                  h.name,
                  identity(x),
                  i + 1,
                  isTimed(x)?'':num(s.weight),
                  isTimed(x)?activityTotals(x,s).seconds:s.reps,
                  isTimed(x)?'s':unit(x),
                  isWarm(s) ? 'Aquecimento' : 'Trabalho',
                  isTimed(x)?'':s.rir ?? '',
                  s.comment || '',
                  x.setup || '',
                  isTimed(x)?activityTotals(x,s).distance??'':'',
                  isTimed(x)?activityDetails(x,s):'',
                ]
                  .map(cell)
                  .join(';')
              : null,
          )
          .filter(Boolean),
      ),
    )
    download(
      'PRIME-historico.csv',
      '\ufeffData;Treino;Exercício;Série;Kg;Quantidade;Unidade;Tipo;RIR;Nota;Ajuste;Distância km;Etapas\n' +
        rows.join('\n'),
      'text/csv;charset=utf-8',
    )
  }
  return (
    <div className="stack">
      <Head
        title="Evolução"
        kicker="Meus resultados"
        action={
          <button disabled={!history.length} onClick={csv} className="secondary">
            <ArrowDownToLine />
            CSV
          </button>
        }
      />
      <Report />
      {history.length > 0 && <Comparison />}
      {!history.length ? (
        <>
          <Empty icon={TrendingUp}>
            Faça um treino para ver o histórico de cargas e os gráficos.
          </Empty>
          <button className="primary" onClick={() => go('plans')}>
            Escolher treino
          </button>
        </>
      ) : (
        <div className="homeGrid">
          <div className="stack">
            {allPoints.length > 0 && (
              <div className="card stack">
                <div className="row spread">
                  <h2>Por exercício</h2>
                  <TrendingUp className="lime" />
                </div>
                <Choice
                  aria-label="Exercício"
                  value={name}
                  onChange={(e) => {
                    select(e.target.value)
                    focus(null)
                    set('weight')
                  }}
                >
                  {names.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </Choice>
                <div className="periods" role="group" aria-label="Período do gráfico">
                  {[30,90,365,0].map(d=><button key={d} aria-pressed={period===d} onClick={()=>{setPeriod(d);focus(null)}}>{d?d+' dias':'Tudo'}</button>)}
                </div>
                {!points.length?<p role="status">Sem registros nesse período. Escolha outro intervalo.</p>:<>
                <Segments
                  options={timed ? [['seconds','Duração'],...(knownDistance?[['distance','Distância']]:[])] : [['weight','Carga'],['reps','Reps'],['volume','Volume']]}
                  value={activeMetric}
                  onChange={set}
                />
                <div className="row spread">
                  <div>
                    <small>{dateLabel(points[idx].date, true)}</small>
                    <h2>
                      {activeMetric==='distance'&&!points[idx].distanceKnown?'Não registrada':num(points[idx][activeMetric])+' '+labels[activeMetric]}
                    </h2>
                  </div>
                  <div>
                    <small className="row">
                      <Trophy size={15} /> Melhor no período
                    </small>
                    <h3 className="lime">
                      {num(Math.max(...points.map((t) => t[activeMetric])))} {labels[activeMetric]}
                    </h3>
                  </div>
                </div>
                <svg
                  viewBox="0 0 520 180"
                  className="chart"
                  role="img"
                  aria-label="Gráfico do histórico por treino"
                >
                  <defs>
                    <linearGradient id="chart" x1="0" y1="0" x2="0" y2="1">
                      <stop stopColor="#c0fa49" stopOpacity=".28" />
                      <stop offset="1" stopColor="#c0fa49" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[28, 60, 92, 124, 156].map((l) => (
                    <path key={l} d={'M0 ' + l + 'H520'} stroke="#32363a" strokeDasharray="5 5" />
                  ))}
                  {activeMetric!=='distance'&&<path d={path + 'V161H' + position(0) + 'Z'} fill="url(#chart)" />}
                  <path
                    d={path}
                    stroke="var(--lime)"
                    strokeWidth="4"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  {points.map((t, i) => activeMetric==='distance'&&!t.distanceKnown?null:(
                    <g key={i} onClick={() => focus(i)}>
                      <circle
                        cx={position(i)}
                        cy={y(i)}
                        r={i === idx ? 9 : 5}
                        fill={i === idx ? 'var(--text)' : 'var(--lime)'}
                      />
                      <circle cx={position(i)} cy={y(i)} r="19" fill="transparent" />
                    </g>
                  ))}
                </svg>
                <div className="row spread">
                  <Icon
                    label="Registro anterior"
                    icon={ChevronLeft}
                    onClick={() => focus(idx - 1)}
                    disabled={!idx}
                  />
                  <b>
                    {idx + 1} de {points.length} registros
                  </b>
                  <Icon
                    label="Próximo registro"
                    icon={ChevronRight}
                    disabled={idx === points.length - 1}
                    onClick={() => focus(idx + 1)}
                  />
                </div>
                <div className="wrap">
                  {points[idx].sets.map((t, i) => (
                    <span key={i} className="pill">
                      {timed ? activityLabel({unit:last.unit},t) : num(t.weight)+' kg × '+t.reps}
                    </span>
                  ))}
                </div>
                <details><summary>Tabela de registros</summary><div className="stack" role="table" aria-label="Histórico por exercício">{points.map((pt,i)=><div className="row spread" role="row" key={pt.date+'-'+i}><span role="cell">{dateLabel(pt.date,true)}</span><b role="cell">{activeMetric==='distance'&&!pt.distanceKnown?'Não registrada':num(pt[activeMetric])+' '+labels[activeMetric]}</b></div>)}</div></details></>}
                <small hidden={!points.length}>
                  {activeMetric === 'volume'
                    ? 'O volume soma kg × repetições, com ajuste para pares e anilhas por lado. Para séries por lado, contamos os dois lados. Séries por tempo ficam de fora.'
                    : timed?'Total registrado por sessão; distância pode ser estimada ou informada. Ausência de distância não indica zero.':'O gráfico mostra o maior valor registrado em uma série por treino.'}
                </small>
              </div>
            )}
            <div className="card stack">
              <h2>Volume por músculo</h2>
              <small>Séries de trabalho nos últimos 30 dias</small>
              {Object.entries(
                history
                  .filter((h) => h.end >= dateAt(-30))
                  .flatMap((h) => h.items).filter(x=>!isTimed(x))
                  .reduce(
                    (a, x) => ({
                      ...a,
                      [x.group]: (a[x.group] || 0) + performed(x).filter((s) => !isWarm(s)).length,
                    }),
                    {},
                  ),
              )
                .filter(([, n]) => n > 0)
                .sort((a, b) => b[1] - a[1])
                .map(([k, n], i, list) => (
                  <div key={k} className="bar row">
                    <b>{k}</b>
                    <div className="line grow">
                      <i style={{ width: (100 * n) / list[0][1] + '%' }} />
                    </div>
                    {n}
                  </div>
                ))}
            </div>
          </div>
          <div className="stack">
            <div className="card stack">
              <div className="row spread">
                <Icon label="Mês anterior" icon={ChevronLeft} onClick={() => change(-1)} />
                <b className="capitalize">
                  {first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                </b>
                <Icon
                  label="Mês seguinte"
                  icon={ChevronRight}
                  disabled={!month}
                  onClick={() => change(1)}
                />
              </div>
              <div className="cal">
                {days.map((d) => (
                  <small key={d}>{d}</small>
                ))}
                {Array.from({ length: dayIndex(first) }, (_, i) => (
                  <i key={i} />
                ))}
                {Array.from(
                  { length: new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate() },
                  (_, i) => {
                    const k = keyDay(dateAt(i, first)),
                      has = monthly.some((h) => keyDay(h.end) === k)
                    return (
                      <button
                        key={k}
                        disabled={!has}
                        aria-pressed={k === day}
                        onClick={() => selectDay(day === k ? '' : k)}
                      >
                        {i + 1}
                      </button>
                    )
                  },
                )}
              </div>
              <div className="row spread">
                <b>{monthly.length} treinos</b>
                <span><b>{num(monthly.reduce((s, h) => s + workVolume(h), 0))} kg</b><small>Volume de trabalho</small></span>
              </div>
            </div>
            <div className="row spread">
              <h2>Histórico</h2>
              {day && (
                <button className="link" onClick={() => selectDay('')}>
                  Ver mês todo
                </button>
              )}
            </div>
            {list.map((h) => (
              <Record key={h.id} h={h} />
            ))}
            {!list.length && <Empty>Nenhum treino nesse mês.</Empty>}
          </div>
        </div>
      )}
    </div>
  )
}
