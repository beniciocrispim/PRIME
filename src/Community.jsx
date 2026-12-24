import { Choice } from './Choice.jsx'
import {CommunityMediaModeration} from './CommunityMedia.jsx'
import {TeenCircleEntry} from './TeenCircle.jsx'
import { VideoModerationQueue } from './VideoReview.jsx'
import React, { useState, useEffect } from 'react'
import { Head, Empty, useApp, Modal, Finder, Avatar, Brand, download } from './ui.jsx'
import { norm, dateLabel, keyDay, dateAt, cleanPlan, dayIndex } from './core.js'
import { ask, table, sb, demo, reason } from './store.js'
import { packed } from './circle.js'
import { TERMS_VERSION, DEFAULT_SUPPORT_EMAIL } from './policy.js'
import packageInfo from '../package.json'

export function Terms({expanded=false} = {}) {
  const support = import.meta.env.VITE_SUPPORT_EMAIL || DEFAULT_SUPPORT_EMAIL,
    controller = import.meta.env.VITE_CONTROLLER
  return (
    <details className="card" open={expanded||undefined}>
      <summary>Termos, dados e privacidade</summary>
      <div className="stack">
        <small>PRIME {packageInfo.version} · Termos {TERMS_VERSION} · {controller || 'Equipe PRIME · contato pelo suporte do app'}</small>
        <b>Uso do PRIME</b>
        <p>
          Registre seus treinos e compartilhe só o que quiser. O app não substitui acompanhamento
          profissional. Use apenas material que pode publicar. Não pratique assédio, spam ou
          exposição de terceiros. Denúncias podem resultar em restrição do acesso social.
        </p>
        <b>Seus dados</b>
        <p>
          Usamos o e-mail para autenticar e recuperar a conta. O Supabase guarda perfil, fichas,
          sessões e interações. A Vercel entrega o aplicativo e processa os avisos opcionais. Este
          navegador mantém sua sessão e uma cópia de treino para uso offline. Saia da conta em
          dispositivos compartilhados.
        </p>
        <p>
          Cargas, anotações de séries e horários individuais ficam privados. Um convite mostra ao
          parceiro a ficha, o horário e o local escolhidos. Evite dados pessoais nas instruções
          compartilhadas. Participar de um grupo expõe seu perfil aos membros. Um amigo pode salvar
          conteúdo compartilhado, mesmo que o story deixe de aparecer após 24 horas.
        </p>
        <p>
          As conquistas e salas temáticas são distintas das publicações e conversas identificáveis. O acesso social e mídias compartilhadas dependem de permissões, audiência escolhida e regras de proteção. Conteúdos privados permanecem restritos ao titular. Conquistas aparecem por até 14 dias e histórias públicas por até 24 horas. Você pode excluir o que publicou; outras pessoas podem salvar conteúdos que já visualizaram. Não envie documentos, endereços ou contatos pessoais pelo aplicativo. O cadastro de menores e a verificação exigem orientação do responsável pelo serviço.
        </p>
        <p>
          Os registros ficam vinculados à conta até remoção. A exclusão apaga também vínculos e
          grupos privados que você criou. Backups e registros operacionais seguem os prazos dos
          provedores. O painel Perfil permite editar, exportar, excluir e pedir ajuda.
        </p>
        {support ? (
          <a href={'mailto:' + support}>{support}</a>
        ) : (
          <small>Para solicitar ajuda, exportar ou excluir seus dados, entre no app e abra Suporte e privacidade. O contato externo ainda está em implantação.</small>
        )}
      </div>
    </details>
  )
}
export function PublicLinks() {
  return <nav className="public-links" aria-label="Informações públicas">
    <a href="#termos">Termos e privacidade</a>
    <a href="#ajuda">Ajuda</a>
  </nav>
}
export function PublicInfo({page,onBack}) {
  const support=import.meta.env.VITE_SUPPORT_EMAIL || DEFAULT_SUPPORT_EMAIL
  const valid=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(support||'')
  return <main className="public-info stack">
    <button className="auth-back" onClick={onBack}>← Voltar</button>
    <Brand/>
    <h1>{page==='ajuda'?'Central de ajuda':'Termos e privacidade'}</h1>
    {page==='ajuda'?<>
      <section className="card stack"><h2>Não consigo entrar</h2><p>Confira seu e-mail e sua senha. Na tela de acesso, toque em Esqueci minha senha para solicitar outro link.</p><h2>Não recebi o e-mail</h2><p>Verifique a pasta Spam, confirme o endereço e aguarde antes de reenviar.</p><h2>A comunidade está indisponível</h2><p>Treinos e o registro pessoal estão separados do acesso social. Confira a audiência e o estado da sua conta no perfil. Para conversar ou compartilhar fora do perfil privado, utilize somente as opções que o PRIME libera para a sua conta.</p></section>
      <section className="card stack"><h2>Contato e dados</h2>{valid?<a href={'mailto:'+support}>{support}</a>:<p>O contato externo ainda está em implantação. Se conseguir entrar, abra Perfil e depois Suporte e privacidade. Não envie documentos, senhas ou códigos de acesso.</p>}</section>
      <a href="#termos">Consultar termos e privacidade</a>
    </>:<Terms expanded/>}
  </main>
}
function useRemote(load, deps = []) {
  const [state, set] = useState({}),
    [v, refresh] = useState(0)
  useEffect(() => {
    let active = true
    set({})
    if (!demo)
      Promise.resolve()
        .then(load)
        .then((result) => active && set({ result }))
        .catch((e) => active && set({ error: reason(e) }))
    return () => (active = false)
  }, [...deps, v])
  const reload = () => refresh((n) => n + 1)
  return {
    ...state,
    reload,
    fallback: demo ? (
      <Empty>Disponível com uma conta conectada ao PRIME.</Empty>
    ) : state.error ? (
      <button className="secondary" onClick={reload}>
        {state.error} Tentar novamente
      </button>
    ) : (
      <Empty>Carregando…</Empty>
    ),
  }
}
function useAction(reload) {
  const { notify } = useApp(),
    [busy, wait] = useState(false)
  const run = async (fn, msg = 'Salvo') => {
    if (busy) return
    wait(true)
    try {
      await fn()
      notify(msg)
      reload?.()
      return true
    } catch (e) {
      notify(reason(e))
    } finally {
      wait(false)
    }
  }
  return [busy, run]
}
export const ACCESS_REQUEST = 'Solicito verificação de maioridade para acessar a comunidade.'
export function Support({ category = 'Suporte', body = '' }) {
  const { id, hub, go } = useApp()
  const mod = hub.permissions?.moderator
  const [type, choose] = useState(category),
    [text, write] = useState(body),
    [ticket, review] = useState(null)
  const { result, reload, fallback } = useRemote(
    async () => ({
      tickets: await ask(
        table('support').select('*').order('created_at', { ascending: false }).limit(100),
      ),
      reports: mod
        ? await ask(
            table('reports').select('*').is('resolution', null).order('created_at').limit(80),
          )
        : [],
      stats: mod ? await ask(sb.rpc('prime_metrics', { g: null })) : null,
    }),
    [mod],
  )
  const [busy, run] = useAction(reload)
  const accountAccess = demo||hub.permissions?.social_ok===true
  const accessRequest=result?.tickets?.find(t=>t.author===id&&t.category==='Privacidade'&&t.body===ACCESS_REQUEST&&!t.answer)
  return (
    <div className="stack slim">
      <Head back title={mod ? 'Moderação' : 'Suporte e privacidade'} />
      <Terms />
      <VideoModerationQueue/>
      <CommunityMediaModeration/>
      {!mod&&<section className="card stack" aria-label="Estado do acesso social">
        <h2>Seu acesso à comunidade</h2><TeenCircleEntry/>
        {accountAccess?<><b>Acesso identificado ativo</b><small>Maioridade verificada uma única vez. Você não precisa pedir verificação novamente. Fotos preparadas podem ter análise automatizada opcional, quando configurada; a audiência depende das permissões e vínculos.</small></>:!hub.loaded?<small>Consultando sua conta…</small>:<><b>Perfil e conteúdo pessoal reservados</b><p>O diário, a criação de mídia e o treino não exigem liberação social. A verificação, quando aplicável, é feita uma vez e o status fica na conta; não envie documentos pelo atendimento.</p>{accessRequest?<small role="status">Já existe uma solicitação registrada. Não é necessário reenviar.</small>:!demo&&result?<button className="secondary" disabled={busy} onClick={()=>run(()=>ask(table('support').insert({category:'Privacidade',body:ACCESS_REQUEST})),'Solicitação registrada. Acompanhe nesta tela.')}>Solicitar orientação de acesso</button>:null}</>}
      </section>}
      {!result ? (
        fallback
      ) : (
        <>
          <form
            className="card stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if (
                await run(
                  () => ask(table('support').insert({ category: type, body: text.trim() })),
                  'Pedido registrado',
                )
              )
                write('')
            }}
          >
            <label>
              Assunto
              <Choice value={type} onChange={(e) => choose(e.target.value)}>
                {['Suporte', 'Privacidade', 'Academia', 'Correção', 'Equipamento', 'Personal'].map(
                  (t) => (
                    <option key={t}>{t}</option>
                  ),
                )}
              </Choice>
            </label>
            <label>
              Mensagem
              <textarea
                required
                minLength={5}
                maxLength={1200}
                rows={4}
                value={text}
                onChange={(e) => write(e.target.value)}
                placeholder="Descreva o pedido. Para academias, informe nome, unidade, cidade e UF."
              />
            </label>
            <small>As respostas aparecem aqui. Evite enviar documentos ou dados de saúde.</small>
            <button disabled={busy} className="primary">
              Enviar pedido
            </button>
          </form>
          {mod && (
            <>
              <Metrics values={result.stats} />
              <h2>Denúncias abertas</h2>
              {!result.reports.length && <Empty>Sem denúncias abertas</Empty>}
              {result.reports.map((r) => (
                <Response key={r.id} row={r} report reload={reload} />
              ))}
            </>
          )}
          <div className="row spread">
            <h2>Atendimentos</h2>
            <button className="link" onClick={reload}>
              Atualizar
            </button>
          </div>
          {!result.tickets.length && <Empty>Sem atendimentos</Empty>}
          {result.tickets.map((t) => (
            <div key={t.id} className="card stack">
              <b>
                {t.category} · {dateLabel(t.created_at)}
              </b>
              <p>{t.body}</p>
              {t.answer ? (
                <b>{t.answer}</b>
              ) : mod ? (
                <>
                  {['Academia', 'Equipamento', 'Correção'].includes(t.category) && (
                    <button className="secondary" onClick={() => review(t)}>
                      Revisar catálogo
                    </button>
                  )}
                  <Response row={t} reload={reload} />
                </>
              ) : (
                <small>Em análise</small>
              )}
            </div>
          ))}
          {ticket && <GymReview ticket={ticket} close={() => review(null)} reload={reload} />}
        </>
      )}
    </div>
  )
}
function Response({ row, report, reload }) {
  const [busy, run] = useAction(reload),
    [value, set] = useState(''), [decision, choose] = useState('record'), [verified, verify] = useState(false)
  const access = !report && row.category === 'Privacidade' && row.body === ACCESS_REQUEST
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (decision !== 'record') {
          if (decision === 'approve_adult' && !verified) return
          return run(() => ask(sb.rpc('prime_moderate_social', {
            ticket_id: row.id, decision, explanation: value.trim(),
          })), decision === 'suspend' ? 'Acesso social suspenso' : 'Acesso social aprovado')
        }
        run(() =>
          ask(
            table(report ? 'reports' : 'support')
              .update({ [report ? 'resolution' : 'answer']: value })
              .eq('id', row.id),
          ),
        )
      }}
    >
      {report && (
        <>
          <b>{row.reason}</b>
          <small>Perfil denunciado · {row.target}</small>
        </>
      )}
      {(report || access) && (
        <label>Decisão
          <Choice value={decision} onChange={(e) => { choose(e.target.value); verify(false) }}>
            <option value="record">{report ? 'Registrar decisão sem suspender' : 'Responder ao pedido'}</option>
            {report && <option value="suspend">Suspender acesso social (mantém os treinos privados)</option>}
            {access && <option value="approve_adult">Aprovar acesso social após verificar maioridade</option>}
          </Choice>
        </label>
      )}
      {decision === 'approve_adult' && <label className="row"><input type="checkbox" checked={verified} onChange={(e) => verify(e.target.checked)} required />Confirmei a maioridade por um meio confiável, sem armazenar documentos no PRIME.</label>}
      <input
        aria-label="Resposta"
        placeholder={report ? 'Registre a medida tomada' : 'Resposta ao pedido'}
        value={value}
        onChange={(e) => set(e.target.value)}
        maxLength={report || decision !== 'record' ? 220 : 1500}
        minLength={4}
        required
      />
      <button className="secondary" disabled={busy}>
        {decision === 'suspend' ? 'Suspender acesso social' : decision === 'approve_adult' ? 'Aprovar acesso' : report ? 'Registrar decisão' : 'Responder'}
      </button>
    </form>
  )
}
function GymReview({ ticket, close, reload }) {
  const [busy, run] = useAction(reload)
  return (
    <Modal title="Revisar unidade" onClose={close}>
      <small>{ticket.body}</small>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const v = Object.fromEntries(new FormData(e.target))
          if (
            await run(() =>
              ask(
                sb.rpc('prime_review_gym', {
                  ...v,
                  unit_id: v.unit_id || null,
                  ticket: ticket.id,
                  gear: v.gear
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean),
                }),
              ),
            )
          )
            close()
        }}
      >
        {Object.entries({
          unit_id: 'ID para corrigir uma unidade existente',
          brand_name: 'Academia',
          unit_name: 'Unidade',
          city_name: 'Cidade',
          state_code: 'UF',
          gear: 'Lista completa de equipamentos, separados por vírgula',
          answer_text: 'Resposta',
        }).map(([k, v]) => (
          <label key={k}>
            {v}
            <input name={k} required={!['unit_id', 'gear'].includes(k)} />
          </label>
        ))}
        <button className="primary" disabled={busy}>
          Aprovar e atualizar
        </button>
      </form>
    </Modal>
  )
}
function Metrics({ values }) {
  return (
    <section className="card stack">
      <h2>Indicadores</h2>
      {Object.entries(values || {}).map(([k, v]) => (
        <div key={k} className="row spread">
          <span>{k}</span>
          <b className="lime">{v}</b>
        </div>
      ))}
    </section>
  )
}
export function Clubs() {
  const { hub, id, go, data, patch } = useApp()
  const [q, filter] = useState(''),
    [name, set] = useState(''),
    [goal, days] = useState(3)
  const { result, reload, fallback } = useRemote(async () => {
    const [gyms, cities, rooms, members] = await Promise.all(
      ['gyms', 'cities', 'rooms', 'members'].map((t) => ask(table(t).select('*'))),
    )
    return { gyms, cities, rooms, members: members.filter((m) => m.owner === id) }
  })
  const [busy, run] = useAction(reload)
  const social = !!hub.permissions?.social_ok
  const open = (r) => go('room', { room: r })
  const gyms = result?.gyms
    .map((g) => ({ ...g, city: result.cities.find((t) => t.id === g.city_id) }))
    .filter((g) => norm([g.brand, g.unit, g.city?.city, g.city?.uf].join(' ')).includes(norm(q)))
  return (
    <div className="stack slim">
      <Head title="Treinar junto" back />
      <PersonalChallenge days={data.goal} />
      {!result ? (
        fallback
      ) : (
        <>
          {social && (
            <>
              <h2>Meus grupos</h2>
              {result.rooms
                .filter((r) => r.author === id || result.members.some((m) => m.room === r.id))
                .map((r) => {
                  const invited = result.members.some((m) => m.room === r.id && !m.accepted)
                  return (
                    <div key={r.id} className="card stack">
                      <h3>{r.title}</h3>
                      {invited ? (
                        <>
                          <p>Ao entrar, seu perfil fica visível aos participantes.</p>
                          <div className="row even">
                            <button
                              className="secondary"
                              onClick={() =>
                                run(() =>
                                  ask(table('members').delete().match({ room: r.id, owner: id })),
                                )
                              }
                            >
                              Recusar
                            </button>
                            <button
                              className="primary"
                              onClick={() =>
                                run(() =>
                                  ask(
                                    table('members')
                                      .update({ accepted: true })
                                      .match({ room: r.id, owner: id }),
                                  ),
                                )
                              }
                            >
                              Entrar
                            </button>
                          </div>
                        </>
                      ) : (
                        <button className="secondary" onClick={() => open(r)}>
                          Abrir grupo
                        </button>
                      )}
                    </div>
                  )
                })}
              <details className="card">
                <summary>Criar grupo privado</summary>
                <form
                  className="stack"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    if (await run(() => ask(table('rooms').insert({ title: name.trim(), goal }))))
                      set('')
                  }}
                >
                  <input
                    placeholder="Nome do grupo"
                    aria-label="Nome do grupo"
                    value={name}
                    required
                    minLength={2}
                    maxLength={70}
                    onChange={(e) => set(e.target.value)}
                  />
                  <label>
                    Desafio semanal em dias
                    <input
                      type="number"
                      min={1}
                      max={7}
                      required
                      value={goal}
                      onChange={(e) => days(+e.target.value)}
                    />
                  </label>
                  <button className="primary" disabled={busy}>
                    Criar grupo
                  </button>
                </form>
              </details>
            </>
          )}
          <h2>Academias</h2>
          <Finder value={q} onChange={filter} placeholder="Academia, unidade ou cidade" />
          <button className="secondary" onClick={() => go('support', { category: 'Academia' })}>
            Cadastrar unidade para revisão
          </button>
          {!gyms.length && <Empty>Nenhuma unidade encontrada.</Empty>}
          {gyms.map((g) => {
            const r = result.rooms.find((t) => t.gym === g.id),
              joined = r && result.members.some((m) => m.room === r.id)
            const unit = g.brand + ' · ' + g.unit
            return (
              <div className="card stack" key={g.id}>
                <h3>{unit}</h3>
                <small>
                  {g.city?.city} · {g.city?.uf}
                </small>
                <p>{g.equipment.join(' · ') || 'Equipamentos ainda não cadastrados.'}</p>
                <button
                  className="secondary"
                  onClick={() => {
                    patch({ unitId: g.id, unitName: unit, unitEquipment: g.equipment })
                    go('profile')
                  }}
                >
                  {data.unitId === g.id ? 'Unidade selecionada' : 'Usar como unidade privada'}
                </button>
                <button
                  className="link"
                  onClick={() =>
                    go('support', {
                      category: 'Correção',
                      body:
                        unit +
                        ' · ' +
                        g.id +
                        '\nEquipamentos atuais · ' +
                        g.equipment.join(', ') +
                        '\n',
                    })
                  }
                >
                  Sugerir correção ou equipamento
                </button>
                {r && social && (
                  <>
                    {joined ? (
                      <button className="primary" onClick={() => open(r)}>
                        Comunidade da unidade
                      </button>
                    ) : (
                      <>
                        <small>
                          Entrar revela seu perfil aos membros. O painel da unidade usa totais de
                          participação.
                        </small>
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() =>
                            run(() =>
                              ask(
                                table('members').insert({ room: r.id, owner: id, accepted: true }),
                              ),
                            )
                          }
                        >
                          Entrar na comunidade
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
function PersonalChallenge({ days }) {
  const { data } = useApp(),
    start = keyDay(dateAt(-dayIndex(Date.now()))),
    n = new Set(data.history.map((h) => keyDay(h.end)).filter((d) => d >= start)).size
  return (
    <div className="card stack">
      <div className="row spread">
        <b>Constância na semana</b>
        <b className="lime">
          {n} de {days} dias
        </b>
      </div>
      <progress max={days} value={Math.min(days, n)} />
      <small>Seu progresso é privado. Cada dia conta uma vez, qualquer que seja a carga.</small>
    </div>
  )
}
export function Room({ room }) {
  const { id, go, hub, plans, start, confirm, pop } = useApp()
  const [text, write] = useState(''),
    [plan, select] = useState(''),
    [guest, pick] = useState(''),
    [goal, setGoal] = useState(room.goal)
  const { result, reload, fallback } = useRemote(async () => {
    const members = await ask(table('members').select('*').eq('room', room.id)),
      board = await ask(
        table('board')
          .select('*')
          .eq('room', room.id)
          .order('created_at', { ascending: false })
          .limit(80),
      )
    const people = await ask(
      table('profiles')
        .select('id,name,handle')
        .in('id', [...new Set([id, ...board.map((p) => p.author)])]),
    )
    const manager =
      room.gym && (await ask(table('managers').select('*').eq('gym', room.gym).maybeSingle()))
    return {
      board,
      members,
      people,
      manager,
      metrics: manager && (await ask(sb.rpc('prime_metrics', { g: room.gym }))),
    }
  })
  const [busy, run] = useAction(reload)
  const owner = id === room.author
  return (
    <div className="slim stack">
      <Head back title={room.title} />
      <PersonalChallenge days={goal} />
      {!result ? (
        fallback
      ) : (
        <>
          {result.metrics && <Metrics values={result.metrics} />}
          {(result.manager || owner) && (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                run(() => ask(table('rooms').update({ goal }).eq('id', room.id)))
              }}
            >
              <label>
                Dias por semana
                <input
                  type="number"
                  min="1"
                  max="7"
                  value={goal}
                  onChange={(e) => setGoal(+e.target.value)}
                />
              </label>
              <button className="secondary" disabled={busy}>
                Atualizar desafio
              </button>
            </form>
          )}
          {owner && (
            <>
              <label>
                Convidar amigo
                <Choice value={guest} onChange={(e) => pick(e.target.value)}>
                  <option value="">Selecione</option>
                  {hub.peers
                    .filter((u) => !result.members.some((m) => m.owner === u.id))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                </Choice>
              </label>
              <button
                className="secondary"
                disabled={!guest || busy}
                onClick={async () => {
                  if (
                    await run(
                      () => ask(table('members').insert({ room: room.id, owner: guest })),
                      'Convite enviado',
                    )
                  )
                    pick('')
                }}
              >
                Enviar convite
              </button>
            </>
          )}
          <form
            className="stack card"
            onSubmit={async (e) => {
              e.preventDefault()
              if (
                await run(() =>
                  ask(
                    table('board').insert({
                      body: text.trim() || 'Ficha do grupo',
                      room: room.id,
                      plan: packed(plans.find((t) => t.id === plan)),
                    }),
                  ),
                )
              ) {
                select('')
                write('')
              }
            }}
          >
            <textarea
              value={text}
              maxLength={800}
              onChange={(e) => write(e.target.value)}
              placeholder="Escreva para o grupo"
            />
            <Choice aria-label="Anexar ficha" value={plan} onChange={(e) => select(e.target.value)}>
              <option value="">Sem ficha</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Choice>
            <button className="primary" disabled={busy || (!plan && !text.trim())}>
              Publicar no grupo
            </button>
          </form>
          <button className="link" onClick={reload}>
            Atualizar mural
          </button>
          {!result.board.length && <Empty>Seja o primeiro a publicar.</Empty>}
          {result.board.map((b) => {
            const plan = cleanPlan(b.plan)
            return (
              <article className="card stack" key={b.id}>
                <small>
                  {result.people.find((p) => p.id === b.author)?.name || 'Membro'} ·{' '}
                  {dateLabel(b.created_at)}
                </small>
                <p>{b.body}</p>
                {plan && (
                  <button className="primary" onClick={() => start({ ...plan, id: b.id })}>
                    Iniciar {plan.name}
                  </button>
                )}
                {(b.author === id || owner || result.manager) && (
                  <button
                    className="link danger"
                    onClick={() =>
                      confirm('Excluir publicação?', 'Ela sairá do mural.', () =>
                        run(() => ask(table('board').delete().eq('id', b.id))),
                      )
                    }
                  >
                    Excluir
                  </button>
                )}
                {b.author !== id && (
                  <button
                    className="link"
                    onClick={() =>
                      go('support', { body: 'Denúncia de publicação no grupo · ' + b.id + '\n' })
                    }
                  >
                    Denunciar
                  </button>
                )}
              </article>
            )
          })}
          <button
            className="link danger"
            onClick={() =>
              confirm(
                owner ? 'Excluir grupo?' : 'Sair do grupo?',
                owner ? 'O mural e seus convites serão apagados.' : 'Você perderá acesso ao mural.',
                async () => {
                  if (
                    await run(() =>
                      ask(
                        owner
                          ? table('rooms').delete().eq('id', room.id)
                          : table('members').delete().match({ owner: id, room: room.id }),
                      ),
                    )
                  )
                    pop()
                },
              )
            }
          >
            {owner ? 'Excluir grupo' : 'Sair do grupo'}
          </button>
        </>
      )}
    </div>
  )
}
export function Consent({ event }) {
  const { id, hub, data } = useApp()
  const { result, reload, fallback } = useRemote(() =>
    ask(table('finish').select('*').eq('event', event.id)),
  )
  const [busy, run] = useAction(reload)
  if (demo || event.status !== 'accepted') return null
  if (!result) return fallback
  const mine = result.some((t) => t.owner === id)
  return (
    <div className="card stack">
      <b>Resumo da dupla</b>
      <small>
        Com autorização ·{' '}
        {result.map((t) => hub.person(t.owner)?.name).join(', ') || 'Ninguém ainda'}
      </small>
      {mine || data.history.some((h) => h.eventId === event.id) ? (
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            run(() =>
              ask(
                mine
                  ? table('finish').delete().match({ event: event.id, owner: id })
                  : table('finish').insert({ event: event.id }),
              ),
            )
          }
        >
          {mine ? 'Retirar autorização' : 'Mostrar ao parceiro que concluí'}
        </button>
      ) : (
        <small>Termine a ficha pelo convite para autorizar a confirmação.</small>
      )}
    </div>
  )
}
export function Benefits() {
  const { hub, id, plans, go } = useApp()
  const plus = Date.parse(hub.permissions?.plus_until || '') > Date.now()
  const pro = !!hub.permissions?.professional
  const [day, set] = useState(keyDay(dateAt(7 - dayIndex(Date.now())))),
    [plan, choose] = useState('')
  const { result, fallback, reload } = useRemote(
    async () => ({
      stats: plus ? await ask(sb.rpc('prime_plus_report')) : [],
      planning: plus ? await ask(table('planning').select('*').order('week')) : [],
      drafts: pro ? await ask(table('programs').select('*')) : [],
    }),
    [plus, pro],
  )
  const [busy, run] = useAction(reload)
  const selected = plans.find((p) => p.id === plan)
  if (!plus && !pro) return null
  if (!result) return fallback
  return (
    <div className="card stack">
      <h2>{plus ? 'PRIME+' : 'Espaço profissional'}</h2>
      {plus && (
        <>
          <b>Últimos 90 dias</b>
          {result.stats.map((s, i) => (
            <div key={i}>
              <b>
                {s.muscle} · {s.load_kind}
              </b>
              <small>
                {s.sessions} treinos · {s.working_sets} séries · Pico de {s.peak} kg
              </small>
            </div>
          ))}
          {!result.stats.length && <small>Sem sessões comparáveis.</small>}
          <label>
            Início do próximo bloco
            <input
              type="date"
              min={keyDay(Date.now())}
              value={day}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        </>
      )}
      <Choice aria-label="Ficha base" value={plan} onChange={(e) => choose(e.target.value)}>
        <option value="">Escolha a ficha</option>
        {plans.map((p) => (
          <option value={p.id} key={p.id}>
            {p.name}
          </option>
        ))}
      </Choice>
      {plus && (
        <>
          <button
            className="secondary"
            disabled={busy || !day || !selected}
            onClick={() =>
              run(() => ask(table('planning').insert({ week: day, plan: packed(selected) })))
            }
          >
            Planejar bloco
          </button>
          {result.planning.map((r) => (
            <div key={r.id} className="stack">
              <button className="link" onClick={() => go('editor', { plan: cleanPlan(r.plan) })}>
                {dateLabel(r.week + 'T12:00')} · {r.plan.name}
              </button>
              <button
                className="link danger"
                onClick={() => run(() => ask(table('planning').delete().eq('id', r.id)))}
              >
                Remover bloco
              </button>
            </div>
          ))}
        </>
      )}
      {pro && (
        <>
          <button
            className="secondary"
            disabled={busy || !selected}
            onClick={() => run(() => ask(table('programs').insert({ draft: packed(selected) })))}
          >
            Criar rascunho profissional
          </button>
          <small>Rascunhos privados. Vendas e prescrição indisponíveis.</small>
          {result.drafts.map((t) => (
            <button
              className="link"
              key={t.id}
              onClick={() => go('editor', { plan: cleanPlan(t.draft) })}
            >
              {t.draft.name}
            </button>
          ))}
        </>
      )}
    </div>
  )
}

