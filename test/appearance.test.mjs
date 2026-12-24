import test from 'node:test'
import assert from 'node:assert/strict'
import { APPEARANCE_DEFAULTS, ACCENTS, normalizeAppearance, resolvedAppearance } from '../src/appearance.js'
import { TERMS_VERSION, DEFAULT_SUPPORT_EMAIL } from '../src/policy.js'
import {readFile} from 'node:fs/promises'
function rgb(hex){return hex.replace('#','').match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)}
function light(hex){const r=rgb(hex);return r[0]*.2126+r[1]*.7152+r[2]*.0722}
function contrast(f,b){const values=[light(f),light(b)].sort((a,b)=>b-a);return (values[0]+.05)/(values[1]+.05)}
test('appearance defaults/malformed preferences and system theme resolve without mutating records',()=>{
  assert.deepEqual(normalizeAppearance(null),APPEARANCE_DEFAULTS)
  assert.deepEqual(normalizeAppearance({theme:'invalid',accent:'__proto__',reduceMotion:'true',density:'rare',fontScale:22}),APPEARANCE_DEFAULTS)
  const original={theme:'system',accent:'blue',fontScale:'large',reduceMotion:true}
  assert.equal(resolvedAppearance(original,true).theme,'light')
  assert.equal(resolvedAppearance(original,false).theme,'dark')
  assert.deepEqual(original,{theme:'system',accent:'blue',fontScale:'large',reduceMotion:true})
})
test('real accessible accents have at least 4.5:1 against their button labels and card surfaces',()=>{
  for(const name of Object.keys(ACCENTS)) for(const theme of ['light','dark']){
    const r=resolvedAppearance({theme,accent:name})
    assert.ok(contrast(r.ink,r.color)>=4.5,name+' button '+theme)
    assert.ok(contrast(r.color,theme==='light'?'#ffffff':'#16191b')>=4.5,name+' text '+theme)
  }
})
test('public terms and signup metadata share one actual document version, support configured as explicit fallback', async ()=>{
  const signup=await readFile(new URL('../src/Account.jsx',import.meta.url),'utf8')
  const policy=await readFile(new URL('../src/Community.jsx',import.meta.url),'utf8')
  assert.match(TERMS_VERSION,/^\d+\.\d+\.\d+$/)
  assert.match(signup,/terms_version:TERMS_VERSION/)
  assert.match(policy,/Termos \{TERMS_VERSION\}/)
  assert.match(DEFAULT_SUPPORT_EMAIL,/^[^@]+@[^@]+\.[^@]+$/)
})
