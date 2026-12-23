// Lists the feature folders in src/features that have no e2e/specs/<name>.spec.ts yet. Always exits 0.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const SKIP = new Set(['financial-health']) // README only, deferred

const features = readdirSync(join(root, 'src/features'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && !SKIP.has(d.name))
  .filter((d) => readdirSync(join(root, 'src/features', d.name)).some((f) => f !== 'README.md'))
  .map((d) => d.name)
  .sort()

const missing = features.filter((f) => !existsSync(join(root, 'e2e/specs', `${f}.spec.ts`)))

console.log(`e2e coverage: ${features.length - missing.length}/${features.length} features have a spec`)
for (const f of missing) console.log(`  missing: e2e/specs/${f}.spec.ts`)
