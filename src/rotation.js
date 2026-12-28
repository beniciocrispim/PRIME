// Only finished sessions can move the cycle. A single history is also the
// source of truth after offline sync or removal of an accidental session.
export const letters = ['A','B','C']
export function validOrder(ids) {
  return Array.isArray(ids) && ids.length===3 && ids.every(id=>typeof id==='string' && !!id) && new Set(ids).size===3
}
export function rotation(data) {
  const r=data.rotation
  if (!r?.enabled || !validOrder(r.ids) || !letters[r.first] || !Number.isFinite(r.since)) return null
  const sessions=data.history.filter(h=>h.end>=r.since && r.ids.includes(h.planId)).sort((a,b)=>a.end-b.end)
  let index=r.first
  for (const h of sessions) if(h.planId===r.ids[index]) index=(index+1)%3
  return {index,letter:letters[index],id:r.ids[index],ids:r.ids}
}
