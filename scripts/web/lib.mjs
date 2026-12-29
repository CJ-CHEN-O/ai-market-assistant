import { createHash } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const WEB_ROOT = path.join(REPO_ROOT, 'web')
export const DIST_ROOT = path.join(REPO_ROOT, 'dist')
export const DEFAULT_ARTIFACT = path.join(DIST_ROOT, 'web-site')
export const HISTORICAL_BASELINE_PATH = path.join(REPO_ROOT, 'deployment', 'web-5c39504.sha256')
export const CURRENT_BASELINE_PATH = path.join(REPO_ROOT, 'deployment', 'web-current.sha256')
// Immutable fingerprint of the migration evidence. Daily validation does not require web/ to equal it.
export const HISTORICAL_MANIFEST_SHA256 = '48415965d1ba88138f9e8ff26121b10a0f8f22dc4c9b478a3c71b1a578e257e2'
export const BASELINE_PATH = CURRENT_BASELINE_PATH

function lexicalSort(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function toPosix(value) {
  return value.split(path.sep).join('/')
}

export function sha256Buffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

export function sha256File(file) {
  return sha256Buffer(readFileSync(file))
}

export function walkFiles(root) {
  if (!existsSync(root) || !lstatSync(root).isDirectory()) {
    throw new Error(`Not a directory: ${root}`)
  }

  const files = []
  function visit(directory, prefix) {
    const entries = readdirSync(directory, { withFileTypes: true }).sort((a, b) => lexicalSort(a.name, b.name))
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name)
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name
      if (entry.isSymbolicLink()) throw new Error(`Symbolic links are not allowed in a web tree: ${relative}`)
      if (entry.isDirectory()) {
        visit(absolute, relative)
      } else if (entry.isFile()) {
        files.push(relative)
      } else {
        throw new Error(`Unsupported filesystem entry: ${relative}`)
      }
    }
  }

  visit(root, '')
  return files.sort(lexicalSort)
}

export function inspectTree(root) {
  return walkFiles(root).map((relative) => {
    const absolute = path.join(root, ...relative.split('/'))
    const buffer = readFileSync(absolute)
    return { path: relative, bytes: buffer.length, sha256: sha256Buffer(buffer) }
  })
}

export function treeDigest(files) {
  const material = files.map((file) => `${file.sha256}  ${file.path}\n`).join('')
  return sha256Buffer(Buffer.from(material, 'utf8'))
}

export function loadBaseline(file = CURRENT_BASELINE_PATH) {
  const text = readFileSync(file, 'utf8')
  const entries = []
  const seen = new Set()
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line) continue
    const match = line.match(/^([0-9a-f]{64})  (.+)$/)
    if (!match) throw new Error(`Invalid baseline line ${index + 1}`)
    const relative = match[2]
    if (relative.startsWith('/') || relative.includes('\\') || relative.split('/').includes('..')) {
      throw new Error(`Unsafe baseline path: ${relative}`)
    }
    if (seen.has(relative)) throw new Error(`Duplicate baseline path: ${relative}`)
    seen.add(relative)
    entries.push({ path: relative, sha256: match[1] })
  }
  return entries.sort((a, b) => lexicalSort(a.path, b.path))
}

export function compareTree(actual, expected) {
  const expectedByPath = new Map(expected.map((file) => [file.path, file.sha256]))
  const actualByPath = new Map(actual.map((file) => [file.path, file.sha256]))
  const issues = []

  for (const relative of expectedByPath.keys()) {
    if (!actualByPath.has(relative)) issues.push(`missing: ${relative}`)
  }
  for (const relative of actualByPath.keys()) {
    if (!expectedByPath.has(relative)) issues.push(`extra: ${relative}`)
  }
  for (const [relative, expectedHash] of expectedByPath) {
    const actualHash = actualByPath.get(relative)
    if (actualHash && actualHash !== expectedHash) issues.push(`sha256 mismatch: ${relative}`)
  }
  return issues
}

export function formatBytes(bytes) {
  return `${bytes.toLocaleString('en-US')} bytes`
}

export function toDisplayPath(file) {
  const relative = toPosix(path.relative(REPO_ROOT, file))
  return relative && !relative.startsWith('..') ? relative : file
}
