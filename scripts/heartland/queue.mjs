import { createHash } from 'node:crypto'

const positive = n => Number.isSafeInteger(n) && n > 0
const text = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 4000
const sha = s => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s)
const required = ['npm test', 'npm run build']
const leaseMs = 2 * 60 * 60 * 1000

export function roles(approvers = '', worker = '') {
  const ids = approvers.split(',').map(s => Number(s.trim()))
  const executor = Number(worker)
  if (!ids.every(positive) || !positive(executor) || ids.includes(executor)) return null
  return { ids, executor }
}

// Approval of a mission and activation of the queue are separate decisions.
// An administrator must explicitly open a new UTC window. Never renew it here.
export function activation({ config, enabled, activatedAt, now = Date.now() }) {
  if (!config || enabled !== 'true' || typeof activatedAt !== 'string' || activatedAt.length !== 20) return null
  const start = Date.parse(activatedAt)
  if (!Number.isFinite(start) || new Date(start).toISOString().replace('.000Z', 'Z') !== activatedAt) {
    return null
  }
  const until = start + 24 * 60 * 60 * 1000
  return now >= start && now < until ? { start, until } : null
}

export function isMission(issue) {
  return !issue.pull_request && issue.title?.startsWith('[Mission] ')
}

function parse(raw) {
  try { return JSON.parse(raw) } catch { return null }
}

function mission(issue, repo) {
  const { number, title, body } = issue
  const spec = parse(body)
  const revision = createHash('sha256').update(JSON.stringify([repo, number, title, body])).digest('hex')
  const task = {
    number, revision, branch: 'agent/mission-' + number, status: 'BACKLOG',
    attempts: 0, failures: 0, checks: [], ignored: [],
  }
  if (!text(spec?.description) || !Number.isInteger(spec.priority) ||
      spec.priority < 0 || spec.priority > 3 ||
      !Array.isArray(spec.dependsOn) || !spec.dependsOn.every(positive) ||
      spec.dependsOn.includes(number) || !Array.isArray(spec.acceptance) ||
      !spec.acceptance.length || !spec.acceptance.every(text)) {
    return block(task, 'Invalid mission JSON, priority, dependencies or acceptance criteria')
  }
  task.spec = spec
  return task
}

function block(task, reason) {
  task.status = 'BLOCKED'
  task.reason = reason
  delete task.lease
  return task
}

function expire(task, now) {
  if (!task.lease || task.lease.until > now) return
  delete task.lease
  if (task.attempts >= 3) block(task, 'Three leases expired. Human intervention required')
  else task.status = 'APPROVED'
}

function approve(task, event) {
  task.status = 'APPROVED'
  task.approval = event.id
  task.approvedAt = Date.parse(event.created_at)
  task.attempts = task.failures = 0
  delete task.reason
  delete task.stop
}

function apply(task, event, cmd, config, at) {
  const human = config.ids.includes(event.user.id) && event.user.type === 'User'
  if (human && cmd.revision === task.revision) {
    if (cmd.op === 'approve' && task.status === 'BACKLOG') {
      approve(task, event)
      return true
    }
    if (cmd.op === 'stop' && task.approval && text(cmd.reason)) {
      block(task, cmd.reason)
      task.stop = event.id
      return true
    }
    if (cmd.op === 'retry' && task.status === 'BLOCKED' && task.approval &&
        cmd.approval === task.approval && cmd.stop === task.stop && text(cmd.reason)) {
      approve(task, event)
      task.retryReason = cmd.reason
      return true
    }
  }

  if (config.executor !== event.user.id || !task.approval) return false
  if (cmd.op === 'claim' && cmd.approval === task.approval &&
      task.status === 'APPROVED' && typeof cmd.run === 'string' &&
      /^[a-zA-Z0-9_-]{12,80}$/.test(cmd.run)) {
    task.lease = { id: event.id, run: cmd.run, until: at + leaseMs }
    task.attempts++
    task.status = 'IN_PROGRESS'
    return true
  }
  if (!task.lease || cmd.lease !== task.lease.id) return false
  if (cmd.op === 'block' && text(cmd.reason)) {
    block(task, cmd.reason)
    return true
  }
  if (cmd.op === 'progress' && [cmd.plan, cmd.work, cmd.decision, cmd.next].every(text) &&
      (cmd.commit === undefined || sha(cmd.commit))) {
    const { plan, work, decision, next } = cmd
    task.memory = { plan, work, decision, next }
    if (cmd.commit) task.commit = cmd.commit
    task.status = 'IN_PROGRESS'
    return true
  }

  if (!task.commit || cmd.commit !== task.commit) return false
  const checks = task.checks.filter(c => c.commit === task.commit)
  if (cmd.op === 'check' && text(cmd.suite) && text(cmd.evidence) &&
      ['pass', 'fail'].includes(cmd.result)) {
    // A human retry can explicitly release a failed check on the same SHA.
    if (checks.some(c => c.suite === cmd.suite &&
        (c.result === 'pass' || c.approval === task.approval))) return false
    const { suite, result, evidence, commit } = cmd
    task.checks.push({ suite, result, evidence, commit, approval: task.approval })
    task.status = 'TESTING'
    if (result === 'fail' && ++task.failures >= 3) block(task, 'Three failed checks. See evidence')
    return true
  }
  if (cmd.op === 'review' && positive(cmd.pr)) {
    const passed = suite => checks.some(c => c.suite === suite && c.result === 'pass')
    if (!required.every(passed) || checks.some(c => !passed(c.suite))) return false
    task.status = 'AWAITING_REVIEW'
    task.pr = cmd.pr
    task.reviewedAt = at
    delete task.lease
    return true
  }
  return false
}

// Rebuild from GitHub facts. Untrusted issue text never becomes a shell command.
export function replay(issue, comments, { repo, config, now }) {
  const task = mission(issue, repo)
  if (!task.spec) return task
  if (!config) return block(task, 'Configure distinct approver and worker IDs')
  for (const event of [...comments].sort((a, b) => a.id - b.id)) {
    if (!event.body?.startsWith('/heartland ') || !positive(event.id) ||
        ![...config.ids, config.executor].includes(event.user?.id)) continue
    const at = Date.parse(event.created_at)
    if (!Number.isFinite(at) || at > now) return block(task, 'Check runner clock and event timestamps')
    expire(task, at)
    const cmd = parse(event.body.slice('/heartland '.length))
    if (event.updated_at !== event.created_at || !cmd ||
        !apply(task, event, cmd, config, at)) task.ignored.push(event.id)
  }
  expire(task, now)
  if (issue.state !== 'open' && task.status !== 'AWAITING_REVIEW') block(task, 'Issue closed')
  return task
}

export function verifyReview(task, pr, { repo, config }) {
  // A stopped review cannot release dependants. Retrying work on an already
  // merged PR requires human reconciliation, never automatic completion.
  if (task.status !== 'AWAITING_REVIEW') {
    if (task.status === 'BLOCKED') return task
    if (!pr || pr.merged) return block(task, 'Previous PR missing or already merged. Reconcile manually')
    return task
  }
  if (!pr || pr.number !== task.pr || pr.base?.repo?.full_name !== repo ||
      pr.base.ref !== 'main' || pr.head?.repo?.full_name !== repo ||
      pr.head.ref !== task.branch || pr.head.sha !== task.commit) {
    return block(task, 'PR missing, wrong branch or untested revision')
  }
  if (pr.merged && Date.parse(pr.merged_at) >= task.reviewedAt &&
      pr.merged_by?.type === 'User' && config.ids.includes(pr.merged_by.id)) {
    task.status = 'COMPLETED'
    delete task.lease
    delete task.reason
  } else if (pr.state !== 'open') block(task, 'Closed or unverified merge')
  return task
}

export function select(tasks, options = {}) {
  const window = activation(options)
  const satisfied = new Set()
  // Fixed point excludes missing dependencies and cycles, even through merged tasks.
  for (let size = -1; size !== satisfied.size;) {
    size = satisfied.size
    for (const t of tasks) {
      if (t.status === 'COMPLETED' && t.spec.dependsOn.every(n => satisfied.has(n))) {
        satisfied.add(t.number)
      }
    }
  }
  for (const task of tasks) {
    if (!task.spec || ['BACKLOG', 'BLOCKED'].includes(task.status)) continue
    const missing = task.spec.dependsOn.filter(n => !satisfied.has(n))
    if (missing.length) block(task, 'Unresolved dependencies: ' + missing.join(', '))
    // Keep past evidence and review results. Never inherit running work across sessions.
    if (!window && task.lease) block(task, 'Queue disabled. Lease cannot be used')
    if (window && (task.lease || task.status === 'APPROVED') &&
        !(task.approvedAt >= window.start && task.approvedAt < window.until)) {
      block(task, 'Previous session. Request human stop and retry in this session')
    }
  }
  if (!window) return { window: null, active: [], next: null, tasks }
  const active = tasks.filter(t => t.lease)
  const ready = tasks.filter(t => t.status === 'APPROVED')
    .sort((a, b) => a.spec.priority - b.spec.priority || a.number - b.number)
  return { window, active: active.map(t => t.number), next: active.length ? null : ready[0]?.number ?? null, tasks }
}
