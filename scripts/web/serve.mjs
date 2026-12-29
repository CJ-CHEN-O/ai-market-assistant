import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'

import { DEFAULT_ARTIFACT, REPO_ROOT, sha256Buffer, toDisplayPath } from './lib.mjs'

function option(name, fallback) {
  const index = process.argv.indexOf(name)
  if (index < 0) return fallback
  if (!process.argv[index + 1]) throw new Error(`Missing value after ${name}`)
  return process.argv[index + 1]
}

const port = Number(option('--port', process.env.PORT || '4173'))
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port must be an integer from 1 to 65535')
const root = path.resolve(REPO_ROOT, option('--root', DEFAULT_ARTIFACT))
if (!existsSync(root) || !statSync(root).isDirectory()) {
  console.error(`Preview root not found: ${root}`)
  console.error('Run `node scripts/web/build.mjs` first, or pass --root web.')
  process.exit(1)
}

const newsFileOption = option('--news-file', null)
let newsCache
function localNews() {
  if (newsCache) return newsCache
  let buffer
  let source
  if (newsFileOption) {
    const file = path.resolve(process.cwd(), newsFileOption)
    buffer = readFileSync(file)
    source = file
  } else {
    const result = spawnSync('git', ['cat-file', 'blob', 'origin/news-data:news.json'], {
      cwd: REPO_ROOT,
      maxBuffer: 32 * 1024 * 1024,
    })
    if (result.status !== 0) throw new Error('Local public news snapshot is unavailable; pass --news-file <exported-public-news.json>')
    buffer = result.stdout
    source = 'origin/news-data:news.json'
  }
  const parsed = JSON.parse(buffer.toString('utf8'))
  if (!Array.isArray(parsed.items) || !parsed.sources || !Number.isFinite(parsed.checked)) throw new Error('News snapshot is not a public export')
  newsCache = { buffer, source, parsed }
  return newsCache
}

const mime = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.ico', 'image/x-icon'],
])

try {
  const snapshot = localNews()
  console.log(`Local news preview data: ${snapshot.source} (${snapshot.parsed.items.length} public items, checked=${new Date(snapshot.parsed.checked * 1000).toISOString()})`)
} catch (error) {
  console.warn(`Warning: ${error.message}`)
}

function respondText(response, status, message) {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(`${message}\n`)
}

const server = http.createServer((request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.setHeader('Allow', 'GET, HEAD')
    return respondText(response, 405, 'Method not allowed')
  }

  let pathname
  try {
    pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname)
  } catch {
    return respondText(response, 400, 'Invalid URL')
  }

  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Referrer-Policy', 'no-referrer')
  response.setHeader('Cache-Control', 'no-store')

  if (pathname === '/preview/data/news.json' || pathname === '/data/news.json') {
    try {
      const news = localNews()
      response.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': news.buffer.length,
        'X-Preview-Data-Source': news.source,
        'X-Preview-Data-SHA256': sha256Buffer(news.buffer),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      if (request.method === 'HEAD') response.end()
      else response.end(news.buffer)
    } catch (error) {
      respondText(response, 503, error.message)
    }
    return
  }

  if (pathname.endsWith('/')) pathname += 'index.html'
  const target = path.resolve(root, `.${pathname}`)
  const allowedRoot = `${path.resolve(root)}${path.sep}`
  if (!target.startsWith(allowedRoot)) return respondText(response, 403, 'Forbidden')
  if (!existsSync(target)) return respondText(response, 404, 'Not found')

  let info
  try { info = statSync(target) } catch { return respondText(response, 404, 'Not found') }
  if (info.isDirectory()) {
    response.writeHead(302, { Location: `${pathname}/` })
    response.end()
    return
  }
  if (!info.isFile()) return respondText(response, 404, 'Not found')

  response.writeHead(200, {
    'Content-Type': mime.get(path.extname(target).toLowerCase()) || 'application/octet-stream',
    'Content-Length': info.size,
  })
  if (request.method === 'HEAD') {
    response.end()
  } else {
    createReadStream(target).on('error', () => response.destroy()).pipe(response)
  }
})

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use` : error.message)
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => {
  const base = `http://127.0.0.1:${port}`
  console.log(`Serving ${toDisplayPath(root)} on ${base}`)
  console.log(`Static home:   ${base}/`)
  console.log(`Markets:       ${base}/preview/`)
  console.log(`News:          ${base}/preview/news.html`)
  console.log(`Calendar:      ${base}/preview/calendar.html`)
  console.log('Loopback only; press Ctrl+C to stop.')
})

process.on('SIGINT', () => server.close(() => process.exit(0)))
process.on('SIGTERM', () => server.close(() => process.exit(0)))
