import { catalog,norm } from './core.js'
export const weekdays=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo']
const clean=(value,max=500)=>String(value??'').replace(/[\r\n]+/g,' ').trim().slice(0,max)
export function buildWorkoutPrompt(settings={},custom=[]) {
 const unique=new Map()
 for(const x of [...catalog,...custom]){
  if(!x?.name||!x.group)continue
  if(!unique.has(norm(x.name)))unique.set(norm(x.name),x)
 }
 const byGroup={}
 for(const x of unique.values()){
  const label=x.name+(x.unit==='s'?' [segundos]':x.unit==='min'?' [minutos]':'')
  ;(byGroup[x.group]??=[]).push(label)
 }
 const days=(settings.days||[]).filter(d=>weekdays.includes(d))
 const lines=[
  'Monte uma ficha de treino individual para importar no aplicativo PRIME. Seja um assistente de planejamento, não substitua um profissional de educação física. Priorize técnica, recuperação e progressão gradual, sem prescrever cargas máximas, falha obrigatória, dietas ou suplementos. Se houver dor, restrição ou dúvida clínica, peça avaliação profissional antes da execução.',
  'PERFIL E DISPONIBILIDADE',
  'Faixa etária: '+clean(settings.age||'Não informada')+'. Se for adolescente ou a faixa não for informada, planeje de forma conservadora e orientada por profissional, sem testes máximos nem treino até a falha.',
  'Objetivo: '+clean(settings.goal||'Melhorar força e condicionamento'),
  'Experiência: '+clean(settings.experience||'Começando'),
  'Dias de treino: '+(days.length?days.join(', '):'Distribua '+(Number(settings.frequency)||3)+' sessões na semana com recuperação adequada'),
  'Tempo por sessão: '+(Number(settings.minutes)||60)+' minutos',
  'Local e equipamento: '+clean(settings.equipment||'Academia'),
  'Equipamentos disponíveis: '+(clean(settings.machines,1000)||'Use opções compatíveis com o local; não suponha que todas as máquinas existam.'),
  'Preferências e movimentos a evitar: '+(clean(settings.notes,800)||'Sem detalhes adicionais.'),
  'REGRAS DA RESPOSTA',
  'Use apenas os nomes exatos da biblioteca a seguir, escolhendo movimentos compatíveis com o equipamento informado. Não invente nomes, não inclua alternativas na mesma linha e respeite a unidade indicada. Escolha volume e intervalos realistas para a experiência, o tempo disponível e a recuperação. Não sugira ganho ou perda de peso rápida.',
  'Escreva somente um bloco de código de texto, sem introdução, conclusão, numeração, tabelas nem título geral. Para cada dia de treino, use um cabeçalho como "Segunda: Peito e tríceps", seguido de uma linha por exercício. Não inclua os dias de descanso. Sintaxe exata:',
  'Nome exato do exercício 3x8-12 descanso 90 s',
  'Para metas em segundos ou minutos, inclua a unidade após o número: Nome exato 3x30 s descanso 60 s. Para equipamento unilateral, acrescente "por lado" se necessário. Observações curtas, quando necessárias, no final: "obs: técnica controlada". Não acrescente texto fora da ficha. Os exemplos acima demonstram o formato, não são recomendações de séries.',
  'BIBLIOTECA DO PRIME (nomes exatos; colchetes indicam a unidade e não fazem parte do nome):',
  ...Object.entries(byGroup).map(([group,items])=>group+': '+items.join(' | ')),
 ]
 return lines.join('\n\n')
}
