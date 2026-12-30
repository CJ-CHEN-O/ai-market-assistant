/**
 * ai-market-scheduler — copy this complete file into the Cloudflare Worker editor.
 *
 * The Worker is deliberately cron-only: public HTTP requests can read health,
 * but no public route can dispatch a GitHub Actions workflow.
 */

const SERVICE = 'ai-market-scheduler'
const DEFAULT_REPOSITORY = 'CJ-CHEN-O/ai-market-assistant'
const DEFAULT_REF = 'main'
const GITHUB_API_VERSION = '2026-03-10'
const REQUEST_TIMEOUT_MS = 8_000
const ACTIVE_RUN_STATUSES = new Set(['queued', 'in_progress', 'waiting', 'pending', 'requested'])

export const DESIRED_PRODUCTION_CRONS = Object.freeze({
  market: '*/5 * * * *',
  news: '4,14,24,34,44,54 * * * *',
})

export const LOW_FREQUENCY_TEST_CRONS = Object.freeze({
  market: '*/30 * * * *',
  news: '14,44 * * * *',
})

export const JOBS = Object.freeze({
  market: Object.freeze({
    key: 'market',
    workflow: 'market-feed.yml',
    cadenceMs: 5 * 60_000,
    recentWindowMs: 90_000,
  }),
  news: Object.freeze({
    key: 'news',
    workflow: 'news-feed.yml',
    cadenceMs: 10 * 60_000,
    recentWindowMs: 180_000,
  }),
})

export const CRON_BINDINGS = Object.freeze({
  [DESIRED_PRODUCTION_CRONS.market]: Object.freeze({ job: 'market', profile: 'production' }),
  [DESIRED_PRODUCTION_CRONS.news]: Object.freeze({ job: 'news', profile: 'production' }),
  [LOW_FREQUENCY_TEST_CRONS.market]: Object.freeze({ job: 'market', profile: 'low-frequency-test' }),
  [LOW_FREQUENCY_TEST_CRONS.news]: Object.freeze({ job: 'news', profile: 'low-frequency-test' }),
})

// Best-effort in-isolate guard. The GitHub run check below is the cross-isolate guard.
const inFlight = new Map()

class SchedulerFailure extends Error {
  constructor(code, { operation = null, status = null, causeName = null } = {}) {
    super(code)
    this.name = 'SchedulerFailure'
    this.code = code
    this.operation = operation
    this.status = status
    this.causeName = causeName
  }
}

function jsonResponse(value, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  })
}

function writeLog(logger, level, entry) {
  const method = level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log'
  const sink = logger && typeof logger[method] === 'function' ? logger[method].bind(logger) : console[method].bind(console)
  sink(JSON.stringify(entry))
}

function validateConfiguration(env) {
  const repository = typeof env?.GITHUB_REPOSITORY === 'string' && env.GITHUB_REPOSITORY.trim()
    ? env.GITHUB_REPOSITORY.trim()
    : DEFAULT_REPOSITORY
  const ref = typeof env?.GITHUB_REF === 'string' && env.GITHUB_REF.trim() ? env.GITHUB_REF.trim() : DEFAULT_REF
  const token = typeof env?.GITHUB_ACTIONS_TOKEN === 'string' ? env.GITHUB_ACTIONS_TOKEN.trim() : ''

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) {
    throw new SchedulerFailure('invalid-repository')
  }
  if (!/^[A-Za-z0-9_.\/-]+$/.test(ref)) throw new SchedulerFailure('invalid-ref')
  if (!token) throw new SchedulerFailure('missing-github-secret')
  return { repository, ref, token }
}

function githubHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': GITHUB_API_VERSION,
    'User-Agent': SERVICE,
  }
}

async function githubFetch(fetchImpl, operation, url, init) {
  let response
  try {
    response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  } catch (error) {
    const code = operation === 'dispatch-workflow' ? 'dispatch-outcome-unknown' : 'github-network-error'
    throw new SchedulerFailure(code, { operation, causeName: error?.name || 'Error' })
  }
  if (!response || !response.ok) {
    throw new SchedulerFailure(operation === 'dispatch-workflow' ? 'dispatch-rejected' : 'github-http-error', {
      operation,
      status: response?.status ?? null,
    })
  }
  return response
}

async function findBlockingRun(fetchImpl, configuration, job, scheduledTime) {
  const url = new URL(`https://api.github.com/repos/${configuration.repository}/actions/workflows/${encodeURIComponent(job.workflow)}/runs`)
  url.searchParams.set('branch', configuration.ref)
  url.searchParams.set('per_page', '10')
  const response = await githubFetch(fetchImpl, 'list-workflow-runs', url, {
    method: 'GET',
    headers: githubHeaders(configuration.token),
  })

  let payload
  try {
    payload = await response.json()
  } catch (error) {
    throw new SchedulerFailure('invalid-github-response', { operation: 'list-workflow-runs', causeName: error?.name || 'Error' })
  }
  const runs = Array.isArray(payload?.workflow_runs) ? payload.workflow_runs : null
  if (!runs) throw new SchedulerFailure('invalid-github-response', { operation: 'list-workflow-runs' })

  const recentThreshold = scheduledTime - job.recentWindowMs
  for (const run of runs) {
    if (ACTIVE_RUN_STATUSES.has(run?.status)) {
      return {
        reason: 'workflow-run-active',
        runId: run.id ?? null,
        runNumber: run.run_number ?? null,
        runStatus: run.status,
        runConclusion: run.conclusion ?? null,
        runCreatedAt: run.created_at ?? null,
      }
    }
    const createdAt = typeof run?.created_at === 'string' ? Date.parse(run.created_at) : Number.NaN
    if (Number.isFinite(createdAt) && createdAt >= recentThreshold) {
      return {
        reason: 'recent-workflow-run',
        runId: run.id ?? null,
        runNumber: run.run_number ?? null,
        runStatus: run.status ?? null,
        runConclusion: run.conclusion ?? null,
        runCreatedAt: run.created_at,
      }
    }
  }
  return null
}

async function dispatchWorkflow(fetchImpl, configuration, job) {
  const url = `https://api.github.com/repos/${configuration.repository}/actions/workflows/${encodeURIComponent(job.workflow)}/dispatches`
  await githubFetch(fetchImpl, 'dispatch-workflow', url, {
    method: 'POST',
    headers: {
      ...githubHeaders(configuration.token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref: configuration.ref }),
  })
}

export async function handleScheduled(controller, env = {}, dependencies = {}) {
  const fetchImpl = dependencies.fetchImpl || globalThis.fetch
  const logger = dependencies.logger || console
  const now = dependencies.now || Date.now
  const startedMs = now()
  const cron = typeof controller?.cron === 'string' ? controller.cron : ''
  const scheduledTime = Number(controller?.scheduledTime)
  const binding = CRON_BINDINGS[cron]

  const emit = (level, outcome, extra = {}) => {
    const jobBinding = binding ? JOBS[binding.job] : null
    writeLog(logger, level, {
      timestamp: new Date(startedMs).toISOString(),
      service: SERVICE,
      outcome,
      cron: cron || null,
      profile: binding?.profile || null,
      job: jobBinding?.key || null,
      workflow: jobBinding?.workflow || null,
      scheduledAt: Number.isFinite(scheduledTime) ? new Date(scheduledTime).toISOString() : null,
      durationMs: Math.max(0, now() - startedMs),
      ...extra,
    })
  }

  if (!binding) {
    emit('warn', 'ignored', { reason: 'unknown-cron' })
    return { outcome: 'ignored', reason: 'unknown-cron' }
  }
  if (!Number.isFinite(scheduledTime) || scheduledTime <= 0) {
    emit('error', 'error', { reason: 'invalid-scheduled-time' })
    return { outcome: 'error', reason: 'invalid-scheduled-time' }
  }
  const job = JOBS[binding.job]
  if (inFlight.has(job.key)) {
    emit('warn', 'skipped', { reason: 'duplicate-in-flight' })
    return { outcome: 'skipped', reason: 'duplicate-in-flight', job: job.key }
  }

  const task = (async () => {
    try {
      const configuration = validateConfiguration(env)
      const blockingRun = await findBlockingRun(fetchImpl, configuration, job, scheduledTime)
      if (blockingRun) {
        emit('log', 'skipped', blockingRun)
        return { outcome: 'skipped', job: job.key, ...blockingRun }
      }
      await dispatchWorkflow(fetchImpl, configuration, job)
      emit('log', 'dispatched', { githubStatus: 204 })
      return { outcome: 'dispatched', job: job.key }
    } catch (error) {
      const failure = error instanceof SchedulerFailure ? error : new SchedulerFailure('unexpected-error', { causeName: error?.name || 'Error' })
      emit('error', 'error', {
        reason: failure.code,
        operation: failure.operation,
        githubStatus: failure.status,
        errorName: failure.causeName,
      })
      return { outcome: 'error', job: job.key, reason: failure.code }
    }
  })()

  inFlight.set(job.key, task)
  try {
    return await task
  } finally {
    if (inFlight.get(job.key) === task) inFlight.delete(job.key)
  }
}

export default {
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({ service: SERVICE, error: 'method_not_allowed', scheduling: 'cron-only' }, 405, { Allow: 'GET, HEAD' })
    }
    const body = request.method === 'HEAD' ? null : JSON.stringify({ service: SERVICE, status: 'ok', scheduling: 'cron-only' })
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  },

  async scheduled(controller, env, context) {
    return handleScheduled(controller, env)
  },
}
