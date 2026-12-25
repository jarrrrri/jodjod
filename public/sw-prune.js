// Pure helpers for pruning old hashed assets from the service-worker cache.
// Loaded by sw.js via importScripts and by vitest via require.
// Hashed build files live under /assets/; they are "current" when the
// latest index.html references them.

/** File names under assets/ that index.html references (script/link tags). */
function referencedAssets(html) {
  const names = new Set()
  const re = /(?:src|href)\s*=\s*["'][^"']*?assets\/([^"'?#/]+)["']/g
  let m
  while ((m = re.exec(html))) names.add(m[1])
  return [...names].sort()
}

/** File name under /assets/ of a cached URL, or null. */
function assetName(u) {
  const p = new URL(u, 'http://x').pathname
  const i = p.lastIndexOf('/assets/')
  return i >= 0 ? p.slice(i + 8) : null
}

/**
 * Decide what to delete when a fresh index.html arrives.
 * cachedUrls: URLs in the cache. prevRefs: refs of the previous build (null
 * if unknown). texts: asset name -> file text (JS/CSS) for the referenced
 * files, used to keep lazy chunks that the current build still uses (their
 * hashed names are unchanged between deploys but index.html never lists them).
 * Nothing is deleted when the build did not change. Returns { refs, del }.
 */
function planPrune(cachedUrls, html, prevRefs, texts) {
  const refs = referencedAssets(html)
  if (!refs.length) return { refs: prevRefs || [], del: [] } // not a real index.html
  if (prevRefs && prevRefs.join('|') === refs.join('|')) return { refs, del: [] }
  const cachedNames = cachedUrls.map(assetName).filter(Boolean)
  const keep = new Set(refs)
  const queue = [...refs]
  while (queue.length) {
    const text = (texts || {})[queue.pop()]
    if (!text) continue
    for (const n of cachedNames) {
      if (!keep.has(n) && text.includes(n)) {
        keep.add(n)
        queue.push(n)
      }
    }
  }
  const del = cachedUrls.filter((u) => {
    const n = assetName(u)
    return n !== null && !keep.has(n)
  })
  return { refs, del }
}

if (typeof module !== 'undefined') module.exports = { referencedAssets, planPrune }
