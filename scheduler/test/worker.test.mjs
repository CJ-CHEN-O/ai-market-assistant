import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import worker, {
  CRON_BINDINGS,
  DESIRED_PRODUCTION_CRONS,
  JOBS,
  LOW_FREQUENCY_TEST_CRONS,
  handleScheduled,
} from '../src/worker.mjs'

const NOW = Date.parse('2026-12-30T12:00:30Z')
const SCHEDULED = Date.parse('2026-12-30T12:00:00Z')
const TEST_SECRET = 'unit-test-only-not-a-real-token'
const ENV = Object.freeze({ GITHUB_ACTIONS_TOKEN: TEST_SECRET })

function json(status, value) {
  return new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
}

function emptyRuns() {
  return json(200, { total_count: 0, workflow_runs: [] })
}

function memoryLogger() {
  const entries = []
  const push = (line) => entries.push(JSON.parse(line))
  return { entries, log: push, warn: push, error: push }
}

async function run(cron, fetchImpl, { env = ENV, logger = memoryLogger(), scheduledTime = SCHEDULED, now = () => NOW } = {}) {
  const result = await handleScheduled({ cron, scheduledTime }, env, { fetchImpl, logger, now })
  return { result, logger }
}

test('public HTTP surface is read-only and cannot dispatch collection', async () => {
  const get = await worker.fetch(new Request('https://scheduler.example/'))
  assert.equal(get.status, 200)
  assert.deepEqual(await get.json(), {
    service: 'ai-market-scheduler',
    status: 'ok',
    scheduling: 'cron-only',
  })

  const head = await worker.fetch(new Request('https://scheduler.example/', { method: 'HEAD' }))
  assert.equal(head.status, 200)
  assert.equal(await head.text(), '')

  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const response = await worker.fetch(new Request('https://scheduler.example/run', { method }))
    assert.equal(response.status, 405, method)
    assert.equal(response.headers.get('allow'), 'GET, HEAD')
    assert.equal((await response.json()).scheduling, 'cron-only')
  }
})

test('production and low-frequency cron expressions map only to intended jobs', () => {
  assert.deepEqual(CRON_BINDINGS[DESIRED_PRODUCTION_CRONS.market], { job: 'market', profile: 'production' })
  assert.deepEqual(CRON_BINDINGS[DESIRED_PRODUCTION_CRONS.news], { job: 'news', profile: 'production' })
  assert.deepEqual(CRON_BINDINGS[LOW_FREQUENCY_TEST_CRONS.market], { job: 'market', profile: 'low-frequency-test' })
  assert.deepEqual(CRON_BINDINGS[LOW_FREQUENCY_TEST_CRONS.news], { job: 'news', profile: 'low-frequency-test' })
  assert.equal(DESIRED_PRODUCTION_CRONS.market, '*/5 * * * *')
  assert.equal(DESIRED_PRODUCTION_CRONS.news, '4,14,24,34,44,54 * * * *')
  assert.equal(JOBS.market.workflow, 'market-feed.yml')
  assert.equal(JOBS.news.workflow, 'news-feed.yml')
})

test('wrangler test profile enables only the two low-frequency crons', () => {
  const config = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8')
  const active = config.match(/^crons\s*=\s*\[([^\r\n]+)\]/m)
  assert.ok(active, 'active crons assignment exists')
  const crons = [...active[1].matchAll(/"([^"]+)"/g)].map((match) => match[1])
  assert.deepEqual(crons.sort(), Object.values(LOW_FREQUENCY_TEST_CRONS).sort())
  assert.ok(!crons.includes(DESIRED_PRODUCTION_CRONS.market))
  assert.ok(!crons.includes(DESIRED_PRODUCTION_CRONS.news))
})

test('unknown cron and invalid schedule do not call GitHub', async () => {
  let calls = 0
  const fetchImpl = async () => { calls += 1; return emptyRuns() }
  const unknown = await run('1 2 3 4 5', fetchImpl)
  assert.deepEqual(unknown.result, { outcome: 'ignored', reason: 'unknown-cron' })
  assert.equal(unknown.logger.entries[0].outcome, 'ignored')

  const invalid = await run(LOW_FREQUENCY_TEST_CRONS.market, fetchImpl, { scheduledTime: Number.NaN })
  assert.deepEqual(invalid.result, { outcome: 'error', reason: 'invalid-scheduled-time' })
  assert.equal(calls, 0)
})

test('missing secret or invalid configuration fails closed without leaking a value', async () => {
  let calls = 0
  const fetchImpl = async () => { calls += 1; return emptyRuns() }
  const missing = await run(LOW_FREQUENCY_TEST_CRONS.market, fetchImpl, { env: {} })
  assert.equal(missing.result.reason, 'missing-github-secret')
  assert.ok(!JSON.stringify(missing.logger.entries).includes(TEST_SECRET))

  const invalidRepo = await run(LOW_FREQUENCY_TEST_CRONS.market, fetchImpl, {
    env: { GITHUB_ACTIONS_TOKEN: TEST_SECRET, GITHUB_REPOSITORY: 'bad repository' },
  })
  assert.equal(invalidRepo.result.reason, 'invalid-repository')
  assert.equal(calls, 0)
})

test('a clean preflight dispatches the exact existing workflow with a redacted log', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), method: init.method, headers: init.headers, body: init.body, signal: init.signal })
    return init.method === 'GET' ? emptyRuns() : new Response(null, { status: 204 })
  }
  const { result, logger } = await run(DESIRED_PRODUCTION_CRONS.market, fetchImpl)
  assert.deepEqual(result, { outcome: 'dispatched', job: 'market' })
  assert.equal(calls.length, 2)
  assert.equal(calls[0].method, 'GET')
  assert.match(calls[0].url, /\/actions\/workflows\/market-feed\.yml\/runs\?branch=main&per_page=10$/)
  assert.equal(calls[1].method, 'POST')
  assert.match(calls[1].url, /\/actions\/workflows\/market-feed\.yml\/dispatches$/)
  assert.deepEqual(JSON.parse(calls[1].body), { ref: 'main' })
  assert.equal(calls[1].headers.Authorization, `Bearer ${TEST_SECRET}`)
  assert.equal(calls[1].headers['X-GitHub-Api-Version'], '2026-03-10')
  assert.ok(calls.every((call) => call.signal instanceof AbortSignal))
  assert.equal(logger.entries.length, 1)
  assert.equal(logger.entries[0].outcome, 'dispatched')
  assert.equal(logger.entries[0].githubStatus, 204)
  assert.ok(!JSON.stringify(logger.entries).includes(TEST_SECRET))
  assert.ok(!JSON.stringify(logger.entries).includes('Authorization'))
})

test('news production cron uses the news workflow', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), method: init.method })
    return init.method === 'GET' ? emptyRuns() : new Response(null, { status: 204 })
  }
  const { result } = await run(DESIRED_PRODUCTION_CRONS.news, fetchImpl)
  assert.deepEqual(result, { outcome: 'dispatched', job: 'news' })
  assert.match(calls[0].url, /news-feed\.yml\/runs/)
  assert.match(calls[1].url, /news-feed\.yml\/dispatches/)
})

test('active workflow run or recent completed run suppresses a duplicate dispatch', async () => {
  for (const [status, conclusion] of [['queued', null], ['in_progress', null], ['completed', 'success']]) {
    const calls = []
    const createdAt = status === 'completed' ? new Date(SCHEDULED - 60_000).toISOString() : new Date(SCHEDULED - 600_000).toISOString()
    const fetchImpl = async (url, init) => {
      calls.push(init.method)
      return json(200, { workflow_runs: [{ id: 99, run_number: 7, status, conclusion, created_at: createdAt }] })
    }
    const { result, logger } = await run(LOW_FREQUENCY_TEST_CRONS.market, fetchImpl)
    assert.equal(result.outcome, 'skipped')
    assert.deepEqual(calls, ['GET'])
    assert.match(result.reason, /^(workflow-run-active|recent-workflow-run)$/)
    assert.equal(logger.entries[0].runId, 99)
  }
})

test('previous cadence slot still allows the next dispatch even after 70 seconds of start jitter', async () => {
  for (const [job, cron] of [['market', DESIRED_PRODUCTION_CRONS.market], ['news', DESIRED_PRODUCTION_CRONS.news]]) {
    const calls = []
    const previousCreatedAt = new Date(SCHEDULED - JOBS[job].cadenceMs + 70_000).toISOString()
    const fetchImpl = async (url, init) => {
      calls.push(init.method)
      return init.method === 'GET'
        ? json(200, { workflow_runs: [{ id: 1, status: 'completed', conclusion: 'success', created_at: previousCreatedAt }] })
        : new Response(null, { status: 204 })
    }
    const { result } = await run(cron, fetchImpl)
    assert.equal(result.outcome, 'dispatched', job)
    assert.deepEqual(calls, ['GET', 'POST'])
  }
})

test('preflight failure fails closed and never attempts POST', async () => {
  const calls = []
  for (const [behavior, expected] of [
    [async () => json(503, { message: 'unavailable' }), 'github-http-error'],
    [async () => { throw new TypeError('network down') }, 'github-network-error'],
    [async () => json(200, { unexpected: true }), 'invalid-github-response'],
  ]) {
    const fetchImpl = async (url, init) => { calls.push(init.method); return behavior() }
    const { result } = await run(LOW_FREQUENCY_TEST_CRONS.news, fetchImpl)
    assert.equal(result.reason, expected)
  }
  assert.ok(calls.every((method) => method === 'GET'))
})

test('dispatch errors are not retried; ambiguous network failures are identifiable', async () => {
  for (const [postImpl, expected] of [
    [async () => json(403, { message: 'forbidden' }), 'dispatch-rejected'],
    [async () => { throw new TypeError('connection reset') }, 'dispatch-outcome-unknown'],
  ]) {
    const calls = []
    const fetchImpl = async (url, init) => {
      calls.push(init.method)
      return init.method === 'GET' ? emptyRuns() : postImpl()
    }
    const { result, logger } = await run(LOW_FREQUENCY_TEST_CRONS.market, fetchImpl)
    assert.equal(result.outcome, 'error')
    assert.equal(result.reason, expected)
    assert.deepEqual(calls, ['GET', 'POST'])
    assert.equal(logger.entries[0].outcome, 'error')
    assert.equal(logger.entries[0].reason, expected)
  }
})

test('same-isolate concurrent invocation is suppressed before any GitHub call', async () => {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  let calls = 0
  const fetchImpl = async (url, init) => {
    calls += 1
    if (init.method === 'GET') {
      await gate
      return emptyRuns()
    }
    return new Response(null, { status: 204 })
  }
  const first = handleScheduled({ cron: LOW_FREQUENCY_TEST_CRONS.market, scheduledTime: SCHEDULED }, ENV, {
    fetchImpl, logger: memoryLogger(), now: () => NOW,
  })
  const second = await handleScheduled({ cron: LOW_FREQUENCY_TEST_CRONS.market, scheduledTime: SCHEDULED }, ENV, {
    fetchImpl, logger: memoryLogger(), now: () => NOW,
  })
  assert.deepEqual(second, { outcome: 'skipped', reason: 'duplicate-in-flight', job: 'market' })
  assert.equal(calls, 1)
  release()
  assert.equal((await first).outcome, 'dispatched')
  assert.equal(calls, 2)
})
