import { readFileSync as read, writeFileSync as write } from 'node:fs'
import { build } from 'vite'
await build({ mode: 'review', build: { outDir: '.review', cssCodeSplit:false, rolldownOptions:{output:{codeSplitting:false}} }, logLevel: 'error' })
const source = read('.review/index.html', 'utf8')
const asset = (re) => read('.review' + source.match(re)[1], 'utf8')
const css = asset(/href="(\/assets\/.*?\.css)"/).replace(
  /url\(["']?\/([^)"']+\.woff)["']?\)/g,
  (_, path) => 'url(data:font/woff;base64,' + read('.review/' + path).toString('base64') + ')',
)
const js = asset(/src="(\/assets\/.*?\.js)"/).replace(/\/assets\/[A-Za-z0-9_-]+\.webp/g, path => 'data:image/webp;base64,' + read('.review' + path).toString('base64'))
if (
  js.includes('sb_publishable_') ||
  js.includes('sb_secret_') ||
  js.includes('.supabase.co/auth/')
)
  throw Error('Variáveis externas na revisão')
const html = source
  .replace(/<link [^>]+>/g, '')
  .replace(
    /<script type="module".*?<\/script>/,
    () =>
      '<style>' +
      css +
      '</style>\n<script type="module">' +
      js.replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
if (html.includes('url(/') || html.includes('src="/assets'))
  throw Error('Recurso externo na revisão')
write('ABRIR-PRIME.html', html)
console.log('Revisão local criada.')
