import { createInterface } from 'node:readline/promises'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
const ui = createInterface({ input: process.stdin, output: process.stdout })
try {
  console.log('PRIME | Publicação na Vercel')
  console.log(
    'Continue somente após aplicar as migrações correspondentes no projeto PRIME e configurar as variáveis na Vercel.',
  )
  if (existsSync('.vercel/project.json')) {
    const project = JSON.parse(readFileSync('.vercel/project.json', 'utf8'))
    console.log(
      'Pasta já ligada à Vercel. Confira o projeto de destino.',
      project.projectName || project.projectId,
    )
  }
  const { url, publishableKey: key } = JSON.parse(readFileSync('prime-public.json', 'utf8'))
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) throw Error('URL inválida')
  if (!/^sb_publishable_[\w-]+$/.test(key)) throw Error('Use apenas a chave pública.')
  console.log('Destino de dados', url)
  const preview = (
    await ui.question('Digite PREVIA ou PRODUCAO para publicar. Enter cancela > ')
  ).trim()
  if (!['PREVIA', 'PRODUCAO'].includes(preview)) throw Error('Publicação cancelada')
  ui.close()
  // Todos os argumentos variáveis foram limitados aos formatos acima.
  const args = [
    '--yes',
    'vercel@latest',
    'deploy',
    '--build-env',
    'VITE_SUPABASE_URL=' + url,
    '--build-env',
    'VITE_SUPABASE_PUBLISHABLE_KEY=' + key,
  ]
  if (preview === 'PRODUCAO') {
    const check = JSON.parse(readFileSync('release.json', 'utf8'))
    if (
      !check.projectRef ||
      url !== 'https://' + check.projectRef + '.supabase.co' ||
      Object.entries(check.evidence).some(([k, v]) => k !== 'contentReview' && !v.trim())
    )
      throw Error('Requisitos de produção pendentes. Veja release.json e LEIA-ME.md.')
    args.push('--prod')
  }
  const result = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  if (result.error || result.status !== 0)
    throw Error('A publicação não terminou. Confira o retorno da Vercel.')
  console.log('Confira a URL no Supabase Auth e o roteiro de validação em LEIA-ME.md.')
} catch (e) {
  console.error(e.message)
  process.exitCode = 1
} finally {
  ui.close()
}
