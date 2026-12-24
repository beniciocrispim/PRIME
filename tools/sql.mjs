import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
const scripts = readdirSync('supabase/migrations')
  .sort()
  .map((f) =>
    readFileSync('supabase/migrations/' + f, 'utf8')
      .trim()
      .replace(/^begin;$/im, '')
      .replace(/commit;$/i, ''),
  )
for (const [file, start] of [
  ['instalar', 0],
  ['atualizar-v1', 1],
])
  writeFileSync(
    'supabase/' + file + '.sql',
    '-- PRIME 3.0.0-preview.1 | ' +
      (start ? 'Somente para instalações da versão 1.' : 'Somente para projeto novo.') +
      '\nbegin;\n' +
      scripts.slice(start).join('\n') +
      '\ncommit;\n',
  )
