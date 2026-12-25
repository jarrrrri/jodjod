import { describe, it, expect } from 'vitest'
import source from '../../public/sw-prune.js?raw'

// public/sw-prune.js is a classic script (importScripts in sw.js); load it like one.
const mod: { exports: Record<string, (...a: never[]) => unknown> } = { exports: {} }
new Function('module', source)(mod)
const referencedAssets = mod.exports.referencedAssets as (h: string) => string[]
const planPrune = mod.exports.planPrune as (
  c: string[],
  h: string,
  p: string[] | null,
) => { refs: string[]; del: string[] }

const html = (js: string, css: string) =>
  `<script type="module" src="/app/assets/${js}"></script><link rel="stylesheet" href="/app/assets/${css}">`
const U = (n: string) => `https://x.io/app/assets/${n}`

describe('swPrune', () => {
  it('finds referenced assets', () => {
    expect(referencedAssets(html('index-a1.js', 'index-b2.css'))).toEqual(['index-a1.js', 'index-b2.css'])
  })
  it('deletes assets of old builds, keeps current, fonts and pages', () => {
    const cached = [U('index-old.js'), U('index-a1.js'), U('chunk-old.js'), 'https://x.io/app/', 'https://fonts.gstatic.com/f.woff2']
    const r = planPrune(cached, html('index-a1.js', 'index-b2.css'), ['index-old.js', 'index-b2.css'])
    expect(r.del).toEqual([U('index-old.js'), U('chunk-old.js')])
  })
  it('deletes nothing when build is unchanged', () => {
    const refs = ['index-a1.js', 'index-b2.css']
    expect(planPrune([U('lazy-1.js')], html('index-a1.js', 'index-b2.css'), refs).del).toEqual([])
  })
  it('first run (no previous refs) prunes unreferenced assets', () => {
    expect(planPrune([U('old.js'), U('index-a1.js')], html('index-a1.js', 'i.css'), null).del).toEqual([U('old.js')])
  })
  it('ignores non-index html (offline fallback page)', () => {
    expect(planPrune([U('a.js')], '<html>offline</html>', ['a.js']).del).toEqual([])
  })
})
