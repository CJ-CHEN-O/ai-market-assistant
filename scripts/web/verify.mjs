import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

import {
  DEFAULT_ARTIFACT,
  CURRENT_BASELINE_PATH,
  HISTORICAL_BASELINE_PATH,
  HISTORICAL_MANIFEST_SHA256,
  REPO_ROOT,
  WEB_ROOT,
  compareTree,
  formatBytes,
  inspectTree,
  loadBaseline,
  sha256Buffer,
  sha256File,
  toDisplayPath,
  treeDigest,
  walkFiles,
} from './lib.mjs'

const failures = []
const summary = []

function check(condition, message) {
  if (!condition) failures.push(message)
}

function section(name, detail) {
  summary.push({ name, detail })
}

function failLine(message) {
  console.error(`- ${message}`)
  failures.push(message)
}

const args = process.argv.slice(2)
let artifact = null
if (args.length) {
  if (args.length !== 2 || args[0] !== '--artifact') {
    console.error('Usage: node scripts/web/verify.mjs [--artifact <directory>]')
    process.exit(2)
  }
  artifact = path.resolve(process.cwd(), args[1])
}

const baseline = loadBaseline(CURRENT_BASELINE_PATH)
const historicalBaseline = loadBaseline(HISTORICAL_BASELINE_PATH)
const historicalManifestSha256 = sha256File(HISTORICAL_BASELINE_PATH)
if (historicalManifestSha256 !== HISTORICAL_MANIFEST_SHA256) {
  failLine(`historical migration manifest was modified: sha256=${historicalManifestSha256}`)
}
const sourceFiles = inspectTree(WEB_ROOT)
const sourceIssues = compareTree(sourceFiles, baseline)
if (sourceIssues.length) sourceIssues.forEach(failLine)
check(sourceIssues.length === 0, `web/ current-baseline mismatch (${sourceIssues.length})`)
const actualTotalBytes = sourceFiles.reduce((total, file) => total + file.bytes, 0)
const expectedTotalBytes = baseline.reduce((total, file) => {
  const absolute = path.join(WEB_ROOT, ...file.path.split('/'))
  return total + (existsSync(absolute) ? statSync(absolute).size : 0)
}, 0)
section('daily-baseline', `${sourceFiles.length}/${baseline.length} paths vs ${toDisplayPath(CURRENT_BASELINE_PATH)}, ${formatBytes(actualTotalBytes)}, tree ${treeDigest(sourceFiles)}`)
section('historical-evidence', `manifest sha256 ${historicalManifestSha256}; original ${historicalBaseline.length}-file migration remains recorded; web/ currently equals history=${compareTree(sourceFiles, historicalBaseline).length === 0}`)
check(actualTotalBytes === expectedTotalBytes, 'web/ byte total changed')

if (artifact) {
  if (!existsSync(artifact)) {
    failLine(`artifact does not exist: ${artifact}`)
    check(false, 'artifact missing')
  } else {
    const artifactFiles = inspectTree(artifact)
    const artifactIssues = compareTree(artifactFiles, baseline)
    if (artifactIssues.length) artifactIssues.forEach((issue) => failLine(`artifact ${issue}`))
    check(artifactIssues.length === 0, `artifact differs from baseline (${artifactIssues.length})`)
    summary.push({ name: 'artifact', detail: `${toDisplayPath(artifact)}: ${artifactFiles.length}/${baseline.length} files vs current manifest, tree ${treeDigest(artifactFiles)}` })
  }
}

// Validate every tracked/generated-candidate JSON file in source modules. Ignored local data is never read.
const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', '*.json'], {
  cwd: REPO_ROOT,
  encoding: 'utf8',
  maxBuffer: 8 * 1024 * 1024,
})
const jsonPaths = listed.status === 0
  ? [...new Set(listed.stdout.split('\0').filter(Boolean))].sort()
  : sourceFiles.filter((file) => file.path.endsWith('.json')).map((file) => `web/${file.path}`)
let jsonCount = 0
for (const relative of jsonPaths) {
  const absolute = path.join(REPO_ROOT, ...relative.split('/'))
  if (!existsSync(absolute)) continue
  try {
    JSON.parse(readFileSync(absolute, 'utf8'))
    jsonCount += 1
  } catch (error) {
    failLine(`invalid JSON ${relative}: ${error.message}`)
  }
}
section('json', `${jsonCount} files parsed`)
check(jsonCount > 0, 'no JSON files were checked')

// Compile external JavaScript and classic inline scripts without executing them.
const externalScripts = [
  ...walkFiles(WEB_ROOT).filter((file) => file.endsWith('.js')).map((file) => path.join(WEB_ROOT, ...file.split('/'))),
  ...walkFiles(path.join(REPO_ROOT, 'market-feed')).filter((file) => file.endsWith('.mjs')).map((file) => path.join(REPO_ROOT, 'market-feed', ...file.split('/'))),
  ...walkFiles(path.join(REPO_ROOT, 'scripts', 'web')).filter((file) => file.endsWith('.mjs')).map((file) => path.join(REPO_ROOT, 'scripts', 'web', ...file.split('/'))),
]
for (const script of externalScripts) {
  const result = spawnSync(process.execPath, ['--check', script], { encoding: 'utf8' })
  if (result.status !== 0) {
    failLine(`JavaScript syntax error in ${toDisplayPath(script)}: ${(result.stderr || result.stdout).trim()}`)
  }
}
section('javascript-external', `${externalScripts.length} files passed node --check`)

let inlineCount = 0
for (const relative of sourceFiles.map((file) => file.path).filter((file) => file.endsWith('.html'))) {
  const source = readFileSync(path.join(WEB_ROOT, ...relative.split('/')), 'utf8')
  const scripts = source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)
  for (const match of scripts) {
    const attributes = match[1]
    const type = (attributes.match(/\btype\s*=\s*["']([^"']+)["']/i) || [])[1] || 'text/javascript'
    if (/\bsrc\s*=/i.test(attributes) || /^application\/(?:ld\+)?json$/i.test(type) || !/(?:javascript|ecmascript)/i.test(type)) continue
    const code = match[2]
    try {
      new vm.Script(code, { filename: `web/${relative}` })
      inlineCount += 1
    } catch (error) {
      failLine(`inline JavaScript syntax error in web/${relative}: ${error.message}`)
    }
  }
}
section('javascript-inline', `${inlineCount} classic inline scripts compiled`)
check(inlineCount >= 2, 'expected inline scripts were not found')

// Check static local HTML/CSS references against the baseline inventory.
const baselinePaths = new Set(baseline.map((file) => file.path))
let referenceCount = 0
const ignoredSchemes = /^(?:#|\/\/|data:|https?:|mailto:|tel:|javascript:)/i
function checkReference(owner, rawReference) {
  const reference = rawReference.trim()
  if (!reference || ignoredSchemes.test(reference) || /[<>+'"`{}]/.test(reference)) return
  const clean = reference.split(/[?#]/, 1)[0]
  if (!clean || /^[a-z][a-z0-9+.-]*:/i.test(clean)) return
  let decoded
  try { decoded = decodeURIComponent(clean) } catch { decoded = clean }
  const ownerUrl = new URL(`/${owner}`, 'https://local.invalid')
  let resolved
  try { resolved = decodeURIComponent(new URL(decoded, ownerUrl).pathname).replace(/^\/+/, '') } catch { return }
  if (decoded.endsWith('/')) resolved += 'index.html'
  referenceCount += 1
  if (!baselinePaths.has(resolved)) failLine(`unresolved local reference in ${owner}: ${reference} -> ${resolved}`)
}
for (const relative of sourceFiles.map((file) => file.path).filter((file) => /\.(?:html|css)$/.test(file))) {
  const source = readFileSync(path.join(WEB_ROOT, ...relative.split('/')), 'utf8')
  if (relative.endsWith('.html')) {
    for (const match of source.matchAll(/<(?:script|link|img|a|source|iframe)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
      checkReference(relative, match[1])
    }
  } else {
    for (const match of source.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) checkReference(relative, match[1])
  }
}
section('local-references', `${referenceCount} HTML/CSS references resolved`)

// Security checks cover migrated frontend bytes and never print matching content.
const forbiddenNames = /(?:^|\/)(?:\.env(?:\..*)?|news_cache\.json|groups\.json|dashboard\.html|[^/]*\.(?:pem|key|p12|pfx|sqlite|db|pyc))$/i
const secretPatterns = [
  ['private key block', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['AWS access key id', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/],
  ['API secret style key', /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{24,}/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{30,}\b/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
]
let securityHits = 0
for (const file of sourceFiles) {
  if (forbiddenNames.test(file.path)) {
    securityHits += 1
    failLine(`forbidden personal/cache/key-like filename in web/: ${file.path}`)
  }
  const content = readFileSync(path.join(WEB_ROOT, ...file.path.split('/'))).toString('utf8')
  for (const [label, pattern] of secretPatterns) {
    if (pattern.test(content)) {
      securityHits += 1
      failLine(`${label} pattern found in web/${file.path}`)
    }
  }
}
section('security', `${sourceFiles.length} frontend files scanned, ${securityHits} findings`)

if (failures.length) {
  console.error(`Verification failed: ${failures.length} issue(s)`)
  process.exit(1)
}

console.log('Web verification passed')
for (const item of summary) console.log(`- ${item.name}: ${item.detail}`)
