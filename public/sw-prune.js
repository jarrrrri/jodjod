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

/**
 * Decide what to delete when a fresh index.html arrives.
 * cachedUrls: URLs currently in the cache. prevRefs: refs of the previous
 * build (null if unknown). Nothing is deleted when the build did not change,
 * so lazy chunks of the current build survive. Returns { refs, del }.
 */
function planPrune(cachedUrls, html, prevRefs) {
  const refs = referencedAssets(html)
  if (!refs.length) return { refs: prevRefs || [], del: [] } // not a real index.html
  if (prevRefs && prevRefs.join('|') === refs.join('|')) return { refs, del: [] }
  const keep = new Set(refs)
  const del = cachedUrls.filter((u) => {
    const p = new URL(u, 'http://x').pathname
    const i = p.lastIndexOf('/assets/')
    return i >= 0 && !keep.has(p.slice(i + 8))
  })
  return { refs, del }
}

if (typeof module !== 'undefined') module.exports = { referencedAssets, planPrune }
