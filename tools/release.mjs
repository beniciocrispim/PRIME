import { readFileSync } from 'node:fs'
const checklist = JSON.parse(readFileSync(new URL('../release.json', import.meta.url), 'utf8'))
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
export function validateRelease(env) {
  const ref = String(env.VITE_SUPABASE_URL || '').match(
    /^https:\/\/([a-z0-9-]+)\.supabase\.co\/?$/,
  )?.[1]
  if (!ref || ref !== checklist.projectRef || pkg.version !== checklist.version)
    throw Error('Confira o projeto e a versão em release.json.')
  const missing = [
    'authAndRecovery',
    'twoDevicesAndThirdAccount',
    'policiesAndStorage',
    'offlineAndConflict',
    'pwaInstallAndUpgrade',
    'backupAndRestore',
    'privacyAgeAndSupport',
    'socialAndAlerts',
  ].filter((k) => !String(checklist.evidence?.[k] || '').trim())
  if (env.VITE_CONTENT_REVIEWED === 'yes' && !checklist.evidence?.contentReview?.trim())
    missing.push('contentReview')
  if (
    !env.VITE_CONTROLLER?.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.VITE_SUPPORT_EMAIL || '')
  )
    missing.push('contato do responsável')
  // O lançamento aberto de registro privado não concede acesso social.
  // Não falsifique as evidências: conteúdo editorial continua desligado.
  // A autorização social é aplicada separadamente pelo RLS do Supabase.
  const privateTraining = env.VITE_RELEASE_SCOPE === 'training'
  if (privateTraining && env.VITE_CONTENT_REVIEWED === 'yes')
    throw Error('A revisão profissional deve ser concluída antes de liberar fichas editoriais.')
  if (missing.length && !privateTraining)
    throw Error(
      'Produção pendente. Falta validar em release.json ou no ambiente Vercel · ' +
        missing.join(', '),
    )
}
