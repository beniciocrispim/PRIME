function same(a, b) {
  if (a === b) return true
  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]))
}
const object = (x) => x && typeof x === 'object' && !Array.isArray(x)
export function mergeRecords(base, local, remote, choice = 'local') {
  const conflicts = []
  // V1 podia guardar uma alteração pendente sem uma base para mesclagem.
  // Preserve registros independentes e sinalize colisões de IDs.
  if (!base && object(local) && object(remote)) {
    const data = Object.fromEntries(Object.entries(choice === 'local' ? local : remote))
    for (const key of ['history', 'plans', 'custom']) {
      const l = local[key], r = remote[key]
      if (!Array.isArray(l) || !Array.isArray(r)) continue
      const by = new Map(r.map(x => [x.id || x.name, x]))
      for (const item of l) {
        const id = item.id || item.name
        if (by.has(id) && !same(by.get(id), item)) {
          conflicts.push('/' + key + '/' + id)
          if (choice === 'local') by.set(id, item)
        } else by.set(id, item)
      }
      data[key] = [...by.values()]
      if (key === 'history') data[key].sort((a,b) => b.end-a.end)
    }
    for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      if (!['history','plans','custom'].includes(key) && !same(local[key], remote[key]))
        conflicts.push('/' + key)
    }
    if (data.active && data.history?.some(h => h.id === data.active.id)) {
      conflicts.push('/active')
      if (choice === 'local' && local.active) data.history = data.history.filter(h => h.id !== data.active.id)
      else data.active = null
    }
    return {data, conflicts}
  }
  function walk(b, l, r, path) {
    if (same(l, r) || same(b, r)) return l
    if (same(b, l)) return r
    const conflict = () => {
      conflicts.push(path)
      return choice === 'local' ? l : r
    }
    if ([b, l, r].every(Array.isArray)) {
      const key = path.split('/').at(-1)
      if (['history', 'plans', 'custom'].includes(key)) {
        const by = (xs) => new Map(xs.map((t) => [t.id || t.name, t]))
        const [B, L, R] = [b, l, r].map(by)
        const result = [...new Set([...L.keys(), ...R.keys()])]
          .map((k) => walk(B.get(k), L.get(k), R.get(k), path + '/' + k))
          .filter(Boolean)
        return key === 'history' ? result.sort((a, b) => b.end - a.end) : result
      }
      if (
        l.length === b.length &&
        r.length === b.length &&
        ['items', 'sets', 'week', 'times'].includes(key)
      ) {
        if (key === 'items' && b.some((x, i) => x.name !== l[i].name || x.name !== r[i].name))
          return conflict()
        return b.map((x, i) => walk(x, l[i], r[i], path + '/' + i))
      }
      if ([b, l, r].flat().every((x) => typeof x === 'string'))
        return [...new Set([...l, ...r])].filter(
          (x) => !b.includes(x) || (l.includes(x) && r.includes(x)),
        )
    }
    if ([b, l, r].every(object)) {
      if (path === '/active' && (l.id !== r.id || l.id !== b.id)) return conflict()
      if (path.includes('/sets/') && (l.done || r.done)) return conflict()
      return Object.fromEntries(
        [...new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)])]
          .map((k) => [k, walk(b[k], l[k], r[k], path + '/' + k)])
          .filter(([, v]) => v !== undefined),
      )
    }
    return conflict()
  }
  const data = walk(base, local, remote, '')
  if (data?.active && data.history?.some((h) => h.id === data.active.id)) {
    conflicts.push('/active')
    if (choice === 'local' && local.active)
      data.history = data.history.filter((h) => h.id !== data.active.id)
    else data.active = null
  }
  return { data, conflicts }
}
export function migrate(v) {
  const a = v?.active
  if (!a || a.format >= 2) return v
  return {
    ...v,
    active: {
      ...a,
      format: 2,
      items: a.items.map((x) => ({
        ...x,
        sets: x.sets.map((s) =>
          s.done || s.reps !== s.min ? s : { ...s, reps: '', previousTarget: s.reps },
        ),
      })),
    },
  }
}
