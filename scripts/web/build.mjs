import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'

import {
  DEFAULT_ARTIFACT,
  CURRENT_BASELINE_PATH,
  DIST_ROOT,
  HISTORICAL_BASELINE_PATH,
  HISTORICAL_MANIFEST_SHA256,
  REPO_ROOT,
  WEB_ROOT,
  compareTree,
  formatBytes,
  inspectTree,
  loadBaseline,
  sha256File,
  toDisplayPath,
  treeDigest,
} from './lib.mjs'

const baseline = loadBaseline()
const historicalManifestSha256 = sha256File(HISTORICAL_BASELINE_PATH)
if (historicalManifestSha256 !== HISTORICAL_MANIFEST_SHA256) {
  console.error('Historical migration manifest was modified; restore deployment/web-5c39504.sha256 before building.')
  process.exit(1)
}
const sourceFiles = inspectTree(WEB_ROOT)
const sourceIssues = compareTree(sourceFiles, baseline)
if (sourceIssues.length) {
  console.error('Source web/ does not match the recorded baseline:')
  for (const issue of sourceIssues) console.error(`- ${issue}`)
  process.exit(1)
}

const artifact = path.resolve(DEFAULT_ARTIFACT)
const allowedPrefix = `${path.resolve(DIST_ROOT)}${path.sep}`
if (!artifact.startsWith(allowedPrefix)) throw new Error(`Refusing to clean outside dist/: ${artifact}`)

mkdirSync(DIST_ROOT, { recursive: true })
if (existsSync(artifact)) rmSync(artifact, { recursive: true, force: true })
mkdirSync(artifact, { recursive: true })

for (const file of baseline) {
  const source = path.join(WEB_ROOT, ...file.path.split('/'))
  const destination = path.join(artifact, ...file.path.split('/'))
  mkdirSync(path.dirname(destination), { recursive: true })
  copyFileSync(source, destination)
}

const builtFiles = inspectTree(artifact)
const buildIssues = compareTree(builtFiles, baseline)
if (buildIssues.length) {
  console.error('Built artifact failed byte-for-byte verification:')
  for (const issue of buildIssues) console.error(`- ${issue}`)
  process.exit(1)
}

const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' })
const sourceCommit = git.status === 0 ? git.stdout.trim() : null
const manifest = {
  schemaVersion: 1,
  sourceDirectory: 'web',
  currentManifest: toDisplayPath(CURRENT_BASELINE_PATH),
  currentManifestSha256: sha256File(CURRENT_BASELINE_PATH),
  historicalBaseline: 'gh-pages:5c39504',
  historicalManifestSha256,
  currentMatchesHistorical: compareTree(sourceFiles, loadBaseline(HISTORICAL_BASELINE_PATH)).length === 0,
  sourceCommit,
  fileCount: builtFiles.length,
  totalBytes: builtFiles.reduce((total, file) => total + file.bytes, 0),
  treeSha256: treeDigest(builtFiles),
  files: builtFiles,
}
const manifestPath = path.join(DIST_ROOT, 'web-build-manifest.json')
const temporaryManifest = `${manifestPath}.tmp`
writeFileSync(temporaryManifest, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
renameSync(temporaryManifest, manifestPath)

console.log(`Built ${builtFiles.length} files (${formatBytes(manifest.totalBytes)})`)
console.log(`Artifact: ${toDisplayPath(artifact)}`)
console.log(`Manifest: ${toDisplayPath(manifestPath)}`)
console.log(`Tree SHA-256: ${manifest.treeSha256}`)
console.log(`Source commit: ${sourceCommit ?? '(git metadata unavailable)'}`)
