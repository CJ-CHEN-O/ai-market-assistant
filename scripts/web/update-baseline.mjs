import { renameSync, writeFileSync } from 'node:fs'

import {
  CURRENT_BASELINE_PATH,
  HISTORICAL_BASELINE_PATH,
  HISTORICAL_MANIFEST_SHA256,
  WEB_ROOT,
  compareTree,
  formatBytes,
  inspectTree,
  loadBaseline,
  sha256File,
  toDisplayPath,
  treeDigest,
} from './lib.mjs'

// This command updates only the reviewed, current development baseline.
// deployment/web-5c39504.sha256 is immutable migration evidence and is never rewritten.
const historicalHash = sha256File(HISTORICAL_BASELINE_PATH)
if (historicalHash !== HISTORICAL_MANIFEST_SHA256) {
  console.error('Historical migration manifest is modified; refusing to update the current baseline.')
  process.exit(1)
}

const files = inspectTree(WEB_ROOT)
const material = files.map((file) => `${file.sha256}  ${file.path}\n`).join('')
const temporary = `${CURRENT_BASELINE_PATH}.tmp`
writeFileSync(temporary, material, 'utf8')
renameSync(temporary, CURRENT_BASELINE_PATH)

const saved = loadBaseline(CURRENT_BASELINE_PATH)
const issues = compareTree(files, saved)
if (issues.length) {
  for (const issue of issues) console.error(`- ${issue}`)
  process.exit(1)
}

const historicalMatches = compareTree(files, loadBaseline(HISTORICAL_BASELINE_PATH)).length === 0
console.log(`Updated ${toDisplayPath(CURRENT_BASELINE_PATH)}`)
console.log(`${files.length} files, ${formatBytes(files.reduce((total, file) => total + file.bytes, 0))}`)
console.log(`Tree SHA-256: ${treeDigest(files)}`)
console.log(`Current equals immutable gh-pages:5c39504 baseline: ${historicalMatches}`)
console.log('Review and commit the manifest diff with the corresponding web/ change.')
