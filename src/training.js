import {isCardio,isTimed,activityTotals} from './cardio.js'
import {
  freeSet, freeReps,
  norm,
  catalog,
  exercise,
  performed,
  isWarm,
  identity,
  dateAt,
  keyDay,
  volume,
} from './core.js'
// Importa somente os dados escritos no roteiro. Sugestões de exercício nunca são escolhidas
// silenciosamente quando há mais de uma variante possível.
const normalizedName = (s) => norm(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
const stripMarkup = (s) => s.replace(/\*\*|__|`/g, '').trim()
const aliases = {
  'cadeira extensora': 'Cadeira extensora', 'leg horizontal': 'Leg press horizontal',
  'triceps barra polia': 'Tríceps na polia com barra',
  'triceps testa corda': 'Tríceps testa com corda', 'panturrilha smith': 'Panturrilha Smith',
  'prancha frontal': 'Prancha isométrica frontal', 'prancha lateral': 'Prancha isométrica lateral',
  'abdomem no chao': 'Abdominal no chão', 'abdomen no chao': 'Abdominal no chão',
  'abdomen na maquina': 'Abdômen máquina', 'abdomem na maquina': 'Abdômen máquina',
  'crucifixo invertido na maquina': 'Crucifixo invertido máquina',
  'panturrilha sentada': 'Panturrilha sentado',

}
function findExercise(name, all) {
  const key = normalizedName(name)
  const exact = all.filter(x => normalizedName(x.name) === key)
  if (exact.length === 1) return {x:exact[0]}
  if (exact.length > 1) return {suggestions:exact.map(x=>x.name)}
  const alias = Object.hasOwn(aliases, key) ? aliases[key] : ''
  if (alias) {
    const matches=all.filter(x=>normalizedName(x.name)===normalizedName(alias))
    if(matches.length===1)return {x:matches[0], alias:true}
  }
  const manual = {
    'desenvolvimento articulado': ['Desenvolvimento articulado aberto'],
    'elevacao lateral na maquina': ['Elevação lateral articulada'],
    'rosca scott na maquina': ['Bíceps máquina Scott','Bíceps Scott máquina'],
    'rosca scott': ['Bíceps máquina Scott','Bíceps Scott máquina','Banco Scott barra'],
  }
  if(Object.hasOwn(manual,key))return {suggestions:manual[key].filter(n=>all.some(x=>x.name===n))}
  if(key.length<4)return {suggestions:[]}
  const words=key.split(' ').filter(w=>!['no','na','de','com','em'].includes(w))
  const candidates=all.filter(x=>words.every(w=>normalizedName(x.name).split(' ').some(t=>t===w)))
  // Even a single partial match is a suggestion, not an inferred machine.
  return {suggestions:candidates.slice(0,6).map(x=>x.name)}
}
function seconds(text) {
  const t=norm(text).replace(/\s+/g,' ').trim()
  const m=t.match(/^(?:(\d+)\s*(?:min(?:utos?)?|m))?\s*(?:(\d+)\s*(?:seg(?:undos?)?|s))?$/)
  if(m && (m[1] || m[2])) return Number(m[1]||0)*60 + Number(m[2]||0)
  if(/^\d+$/.test(t))return Number(t)
  if(/^\d{1,2}:\d{2}$/.test(t)){const [a,b]=t.split(':').map(Number);return b<60?a*60+b:null}
  return null
}
function readPrescription(body, selected) {
  let t=stripMarkup(body).replace(/[–—−]/g,'-').trim()
  let explicitRest=null, note='', sides=/\b(?:por|cada) lado\b/i.test(t)
  t=t.replace(/\b(?:por|cada) lado\b/ig,'').trim()
  // Preserve explicitly marked observations, never convert them into a prescribed intensity.
  const tail=t.match(/(?:\s*[,;]\s*|\s+)(?:obs(?:erva[çc][ãa]o)?\.?\s*:?|nota\s*:?)\s*(.+)$/i)
  if(tail){note=tail[1].trim();t=t.slice(0,tail.index).trim()}
  const rest=t.match(/(?:\(?\s*(?:descanso|intervalo|pausa)\s*:?\s*([^()]+?)\s*\)?$|\(\s*(\d+\s*(?:min(?:utos?)?|m|seg(?:undos?)?|s)(?:\s*\d+\s*s)?)\s*\)$)/i)
  // The source may say "até a falha". Keep it as a source observation,
  // without inventing a rep target or converting it into a command from PRIME.
  if(rest){explicitRest=seconds(rest[1]||rest[2]);if(explicitRest===null||explicitRest<0||explicitRest>600)return {error:'Descanso inválido (0 a 600 s).'};t=t.slice(0,rest.index).trim().replace(/[,;:-]$/,'').trim()}
  const effort=t.match(/(?:\s*[,;]\s*|\s+)(até (?:a )?falha(?: muscular)?|sem chegar à falha)\s*$/i)
  if(effort){note=[note,effort[1]].filter(Boolean).join('; ');t=t.slice(0,effort.index).trim()}
  // Accept 3 x 12, 3 séries de 12, 3 séries: 15/12/8, and a single explicit time.
  let m=t.match(/^(\d+)\s*(?:[x×✕]|s[eé]ries?\s*(?:de|:|x)?)\s*(.+)$/i)
  let count=m?Number(m[1]):1, target=m?m[2].trim():t
  if(!m && !/^\d+\s*(?:min(?:utos?)?|m|seg(?:undos?)?|s)$/i.test(target))return {error:'Informe séries e metas, por exemplo 3×8–12.'}
  const unitMatch=target.match(/\s*(min(?:utos?)?|m|seg(?:undos?)?|s|reps?|repeti[çc][õo]es?)$/i)
  let unit=selected.unit
  if(unitMatch){
    const u=norm(unitMatch[1]);const given=/^m/.test(u)?'min':/^s/.test(u)?'s':'rep'
    if(given!==selected.unit)return {error:'A unidade da meta não corresponde à biblioteca. Confira o exercício.'}
    unit=given;target=target.slice(0,unitMatch.index).trim()
  }
  if(!Number.isInteger(count)||count<1||count>15)return {error:'Use de 1 a 15 séries.'}
  const parts=target.split(/[,/](?![^()]*\))/).map(v=>v.trim()).filter(Boolean)
  if(parts.length>1 && parts.length!==count)return {error:'A quantidade de metas individuais não corresponde às séries.'}
  const range=(v)=>{
    const annotation=v.match(/\s*\(([^()]+)\)\s*$/)
    const setNote=[note,annotation?.[1]?.trim()].filter(Boolean).join('; ')
    if(setNote.length>120)return null
    if(annotation)v=v.slice(0,annotation.index).trim()
    if(unit==='rep' && !isTimed(selected) && /^livre$/i.test(v)){
      const free=freeSet(setNote.replace(/^\[Livre\]\s*/i,''))
      return free.note.length<=120?free:null
    }
    const r=v.match(/^(\d+)\s*(?:[-]|a|até)?\s*(\d+)?$/i);if(!r)return null
    // A separated number without a range separator is ambiguous.
    if(r[2]&&!/[-]|\ba\b|até/i.test(v))return null
    const min=Number(r[1]),max=Number(r[2]||r[1]);return min>=1&&max>=min&&max<=9999?{min,max,note:setNote}:null}
  const vals=parts.map(range)
  if(!parts.length||vals.some(v=>!v))return {error:'Meta inválida; use reps, faixa, segundos ou minutos.'}
  if(note.length>120)return {error:'Observação acima de 120 caracteres; encurte sem perder informação.'}
  if(sides && unit!=='rep')return {error:'Confira a indicação por lado da meta de tempo.'}
  const sets=Array.from({length:count},(_,i)=>({...vals[parts.length===1?0:i]}))
  return {item:{...exercise(selected,count),unit,sides:sides||!!selected.sides,rest:explicitRest??(isCardio(selected)?0:90),sets},defaultRest:explicitRest===null}
}
function dayTitle(line) {
  const t=stripMarkup(line.replace(/^#{1,6}\s+/, '')).replace(/:$/,'').trim()
  return /^(?:(?:segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)(?:-feira)?(?:\b|\s)|(?:treino|dia)\s+(?:[a-z]|\d+)(?:\b|\s))/i.test(t) && !/\d+\s*[x×]\s*\d+/.test(t) ? t : null
}
const cellKind=(x)=>{
  const s=normalizedName(x)
  if(/^(exercicios?|movimento|aparelho|nome)$/.test(s))return 'name'
  if(/^(series x reps|series e repeticoes|series reps|series x repeticoes|series repeticoes)$/.test(s))return 'combined'
  if(/^series?$/.test(s))return 'sets'
  if(/^(reps?|repeticoes|meta|tempo|duracao)$/.test(s))return 'target'
  if(/^(descanso|intervalo|pausa)(?: |$)/.test(s))return 'rest'
  if(/^(obs|observacao|observacoes|nota|notas|comentarios)$/.test(s))return 'note'
  if(/^(n|numero|ordem|item)$/.test(s)||x.trim()==='#')return 'index'
  return ''
}
export function parseWorkout(text, extra = []) {
  const errors=[],rows=[],plans=[],recovery=[]
  const all=[...catalog,...extra]
  let current={name:'Treino importado',items:[],rows:[]},header=null,columns=[],restSection=null
  const finish=()=>{if(current.rows.length)plans.push(current)}
  const restTitle=s=>/\b(descanso|recuperacao|folga|off)\b/.test(norm(s))
  const restLine=s=>/^(descanso|recuperacao|folga)(?:\b|\s)/.test(norm(stripMarkup(s).replace(/^[-*•▪]\s+/,'')))
  for(const [index, raw] of String(text||'').split(/\r?\n/).entries()){
    const line=raw.trim()
    if(!line||/^`{3}/.test(line)||/^[-*_]{3,}$/.test(line))continue
    const day=dayTitle(line) || (/^#{1,6}\s+[^|]+$/.test(line) && !/\d+\s*[x×]\s*\d+/.test(line) ? stripMarkup(line.replace(/^#{1,6}\s+/,'')) : null)
    if(day){
      finish();current={name:day.slice(0,60),items:[],rows:[]};header=null;restSection=null
      if(restTitle(day)){restSection={name:day,lines:[],index};recovery.push(restSection)}
      continue
    }
    if (restSection && !line.includes('|') && !/\d+\s*[x×✕]\s*\d/.test(line) && (restLine(line)||!/\d/.test(line))) {
      restSection.lines.push(stripMarkup(line));rows.push({index,raw,recovery:true});continue
    }
    if (!restSection && restLine(line) && !/\d/.test(line) && !line.includes('|')) {
      recovery.push({name:'Recuperação',lines:[stripMarkup(line)],index});rows.push({index,raw,recovery:true});continue
    }
    let name='',body=''
    const fail=(message,suggestions=[],nameColumn=null)=>{errors.push(raw);const row={index,raw,error:message,suggestions,nameColumn,name:name||null,body:body||null};rows.push(row);current.rows.push(row)}
    if(line.includes('|')){
      const cells=line.replace(/^\||\|$/g,'').split('|').map(stripMarkup)
      if(cells.every(c=>/^:?-{2,}:?$/.test(c)))continue
      const kind=cells.map(cellKind)
      // Many ChatGPT fichas use "Séries" alone with values like 3×8–12.
      // Accept the heading but validate each cell explicitly as a prescription.
      if(kind.includes('name')&&(kind.includes('combined')||kind.includes('target')||kind.includes('sets'))){
        header=kind.map(k=>k==='sets'&&!kind.includes('target')?'combined':k);columns=cells;continue
      }
      if(header){
        if(cells.length!==header.length){fail('A linha tem mais ou menos colunas do que o cabeçalho.');continue}
        const get=k=>cells[header.indexOf(k)]||''
        name=get('name')
        body=get('combined')||(get('sets')?get('sets')+'x':'')+get('target')
        if(get('rest'))body+=' descanso '+get('rest')
        const other=cells.map((c,i)=>!header[i]&&c&&c!=='-'?columns[i]+': '+c:'').filter(Boolean)
        const note=[get('note'),...other].filter(Boolean).join('; ')
        if(note)body+=' obs: '+note
      } else {fail('Inclua cabeçalho Exercício, Séries e Repetições na tabela.');continue}
    } else{
      const t=stripMarkup(line.replace(/^\s*(?:[-*•▪]|\d+[.)])\s+/, ''))
      const m=t.match(/^(.+?)(?:\s*[:–—-]\s*|\s+)(\d+\s*(?:[x×✕]\s*(?:\d|livre)|s[eé]ries?\s*(?:de|:|x)?\s*\d|min(?:utos?)?\b|m\b|seg(?:undos?)?\b|s\b).*)$/i)
      if(!m){fail('Não reconheci a estrutura. Informe exercício, séries e meta.');continue}
      name=m[1].trim().replace(/[:–—-]$/,'').trim();body=m[2].trim()
    }
    const match=findExercise(name,all)
    if(!match.x){fail('Escolha o nome exato da variante na biblioteca.',match.suggestions,line.includes('|')&&header?header.indexOf('name'):null);continue}
    const result=readPrescription(body,match.x)
    if(result.error){fail(result.error);continue}
    if(current.items.length>=35){fail('Limite de 35 exercícios por ficha. Divida em mais dias.');continue}
    const row={index,raw,item:result.item,alias:!!match.alias,defaultRest:result.defaultRest}
    current.items.push(result.item);current.rows.push(row);rows.push(row)
  }
  finish()
  return {items:plans.flatMap(x=>x.items),errors,plans,rows,recovery}
}
export function progress(history, x) {
  const pair = history
    .flatMap((h) => h.items.filter((y) => identity(y) === identity(x)))
    .slice(0, 2)
  if (pair.length < 2 || isTimed(x) || !x.mode) return ''
  const work = (y) => y.sets.filter((t) => !isWarm(t) && !freeReps(t))
  const a = work(pair[0]),
    b = work(pair[1])
  const ready =
    a.length > 0 &&
    a.length === b.length &&
    a.every(
      (t, i) =>
        t.weight === b[i].weight &&
        t.max === b[i].max &&
        [t, b[i]].every((s) => s.done && s.reps >= s.max && +s.rir >= 2),
    )
  return ready
    ? 'Você atingiu o topo da meta com pelo menos 2 repetições em reserva nas duas sessões. Se a execução ficou boa, converse com o professor sobre o menor incremento disponível.'
    : 'Ainda não há duas sessões com todas as metas e esforço registrados nas mesmas condições. Use o histórico como referência.'
}
export function compare(history, days, now = Date.now()) {
  const tomorrow = dateAt(1, now)
  tomorrow.setHours(0, 0, 0, 0)
  return [0, 1].map((i) => {
    const start = dateAt(-days * (i + 1), tomorrow),
      end = dateAt(-days * i, tomorrow)
    const rows = history.filter((h) => h.end >= +start && h.end < +end)
    const stats = {
      Treinos: rows.length,
      Dias: new Set(rows.map((h) => keyDay(h.end))).size,
      'Séries de trabalho': 0,
    }
    for (const h of rows)
      for (const x of h.items)
        for (const s of performed(x))
          if (!isWarm(s)) {
            if(isTimed(x)){stats['Atividades · segundos']=(stats['Atividades · segundos']||0)+activityTotals(x,s).seconds;continue}
            stats['Séries de trabalho']++
            if (x.unit === 'rep')
              stats[x.group + ' · kg'] = (stats[x.group + ' · kg'] || 0) + volume(x, s)
          }
    return stats
  })
}
export const objective = (x) =>
  /mobilidade|alongamento/.test(norm(x.name))
    ? 'Mobilidade'
    : x.group === 'Cardio'
      ? 'Condicionamento'
      : x.unit === 's'
        ? 'Resistência'
        : 'Força'
export function guidance(x) {
  const n = norm(x.name)
  for (const [pattern, secondary, note] of [
    [
      /supino|flexao de braco/,
      'Tríceps e deltoide anterior',
      'Apoie os pés. Flexione os cotovelos com controle e empurre sem perder o apoio.',
    ],
    [
      /peck deck|crucifixo(?! invertido)|crossover/,
      'Deltoide anterior',
      'Mantenha os cotovelos levemente flexionados e aproxime os braços sem elevar os ombros.',
    ],
    [
      /remada/,
      'Bíceps e deltoide posterior',
      'Estabilize o tronco, conduza os cotovelos para trás e volte devagar.',
    ],
    [
      /puxada|barra fixa/,
      'Bíceps e antebraços',
      'Conduza os cotovelos para baixo e controle a volta, sem embalar o tronco.',
    ],
    [
      /agachamento|leg press|afundo/,
      'Glúteos e adutores',
      'Mantenha os pés apoiados e os joelhos acompanhando a direção dos pés.',
    ],
    [
      /desenvolvimento/,
      'Tríceps',
      'Apoie o tronco, eleve a carga sem arquear a lombar e desça com controle.',
    ],
    [
      /rosca|biceps/,
      'Braquial e antebraços',
      'Mantenha o cotovelo estável. Flexione e estenda sem usar impulso do tronco.',
    ],
    [/triceps/, 'Ancôneo', 'Estabilize o braço e mova o antebraço sem levantar os ombros.'],
    [
      /panturrilha/,
      'Estabilizadores do tornozelo',
      'Apoie a frente dos pés, eleve os calcanhares e desça sem quicar.',
    ],
    [
      /extensora|flexora/,
      'Estabilizadores do quadril',
      'Alinhe o eixo do aparelho com o joelho e mantenha o quadril apoiado.',
    ],
    [
      /elevacao lateral/,
      'Supraespinal e trapézio',
      'Eleve os braços para os lados sem balanço e desça devagar.',
    ],
    [
      /prancha/,
      'Glúteos e cintura escapular',
      'Mantenha o tronco alinhado e respire durante a sustentação.',
    ],
  ])
    if (pattern.test(n)) return { secondary, note }
  return {
    secondary: 'Varia com a execução',
    note: x.cue || 'Peça uma demonstração da variante e do ajuste ao profissional da academia.',
  }
}

