import test from 'node:test'
import assert from 'node:assert/strict'
import { replay, roles, select, verifyReview } from './queue.mjs'
import { holds, snapshot, summary } from './snapshot.mjs'

const repo = 'example/heartland'
const human = 101
const worker = 202
const run = 'worker-job-0001'
const config = roles(String(human), String(worker))
const now = Date.parse('2026-01-01T00:00:00Z')
const options = { repo, config, now }
const commit = 'a'.repeat(40)
const fixed = 'b'.repeat(40)
const lease = 2
const hour = 3600000
const spec = { description: 'README', priority: 1, dependsOn: [], acceptance: ['Document it'] }
function issue(number = 1, patch = {}) {
  return { number, title: '[Mission] Test', state: 'open', body: JSON.stringify({ ...spec, ...patch }) }
}
function event(id, data, actor = worker, at = now) {
  const date = new Date(at).toISOString()
  return {
    id, body: '/heartland ' + JSON.stringify(data), user: { id: actor, type: 'User' },
    created_at: date, updated_at: date,
  }
}
function approval(target = issue()) {
  const { revision } = replay(target, [], options)
  return event(1, { op: 'approve', revision }, human)
}
const approve = approval()
const claim = event(2, { op: 'claim', approval: 1, run })
const progress = event(3, { op: 'progress', lease, commit, plan: 'Plan', work: 'Implemented',
  decision: 'Keep rules', next: 'Run tests' })
const start = [approve, claim, progress]
const check = (id, suite, result = 'pass', sha = commit, token = lease) =>
  event(id, { op: 'check', suite, lease: token, commit: sha, result, evidence: 'Run ' + id })
const review = event(6, { op: 'review', lease, commit, pr: 88 })
const ready = [...start, check(4, 'npm test'), check(5, 'npm run build'), review]
const pr = {
  number: 88, state: 'open', base: { ref: 'main', repo: { full_name: repo } },
  head: { ref: 'agent/mission-1', sha: commit, repo: { full_name: repo } },
}
const merged = { ...pr, state: 'closed', merged: true, merged_by: { id: human, type: 'User' },
  merged_at: new Date(now + hour).toISOString() }
const read = (events, time = now) => replay(issue(), events, { ...options, now: time })

test('no work, invalid specification, closed issue and missing role configuration fail closed', () => {
  assert.equal(select([]).next, null)
  assert.equal(select([read([])]).next, null)
  assert.equal(replay(issue(1, { acceptance: [] }), [approve], options).status, 'BLOCKED')
  assert.equal(replay({ ...issue(), state: 'closed' }, [approve], options).status, 'BLOCKED')
  for (const invalid of [roles(), roles('101,202', '202'), roles('101', ''), roles('', '202')]) {
    assert.equal(invalid, null)
    assert.equal(replay(issue(), start, { ...options, config: invalid }).status, 'BLOCKED')
  }
})

test('no self-approval, bot approval, edited command, stale revision, or claim by an approver', () => {
  for (const user of [{ id: worker, type: 'User' }, { id: human, type: 'Bot' }, { id: 9, type: 'User' }]) {
    assert.equal(read([{ ...approve, user }, claim]).status, 'BACKLOG')
  }
  assert.equal(read([{ ...approve, updated_at: 'edited' }, claim]).status, 'BACKLOG')
  assert.equal(replay(issue(1, { priority: 0 }), start, options).status, 'BACKLOG')
  assert.equal(replay(issue(2), start, options).status, 'BACKLOG')
  assert.equal(read([approve, { ...claim, user: approve.user }]).status, 'APPROVED')
})

test('highest priority, stable tie break, blocked dependencies, cycles and independent work', () => {
  const tasks = [issue(1, { priority: 0, dependsOn: [99] }), issue(5, { dependsOn: [6] }),
    issue(6, { dependsOn: [5] }), issue(9, { priority: 3 }), issue(8), issue(7)]
    .map(t => replay(t, [approval(t)], options))
  assert.equal(select(tasks).next, 7)
  assert.deepEqual(tasks.slice(0, 3).map(t => t.status), ['BLOCKED', 'BLOCKED', 'BLOCKED'])
  const blocked = read([...start, event(4, { op: 'block', lease, reason: 'Missing scope' })])
  assert.equal(blocked.reason, 'Missing scope')
  assert.equal(select([blocked, tasks[3]]).next, 9)
})

test('only the first concurrent claim is valid. An active lease suspends further work', () => {
  const other = event(3, { op: 'claim', approval: 1, run: 'other-job-002' })
  const task = read([other, claim, approve, claim])
  const queue = select([task, replay(issue(2), [approval(issue(2))], options)])
  assert.equal(queue.next, null)
  assert.equal(holds(queue, 1, run, lease, now), true)
  assert.equal(holds(queue, 1, run, lease, now + 2 * hour), false)
  assert.equal(holds(queue, 1, 'other-job-002', 3, now), false)
})

test('after interruption resume the last checkpoint. Fence stale leases and bound retries', () => {
  const events = [...start, check(4, 'npm test')]
  const expired = read(events, now + 2 * hour)
  assert.equal(expired.memory.next, 'Run tests')
  assert.equal(expired.commit, commit)
  assert.equal(select([expired]).next, 1)
  const second = event(5, { op: 'claim', approval: 1, run: 'worker-job-0002' }, worker, now + 2 * hour)
  const stale = event(6, { op: 'block', lease, reason: 'Late event' }, worker, now + 2 * hour)
  const resumed = read([...events, second, stale], now + 2 * hour)
  assert.equal(resumed.lease.id, 5)
  assert.equal(resumed.checks.length, 1)
  assert.deepEqual(resumed.ignored, [6])
  const third = event(7, { op: 'claim', approval: 1, run: 'worker-job-0003' }, worker, now + 4 * hour)
  assert.equal(read([...events, second, third], now + 6 * hour).status, 'BLOCKED')
})

for (const suite of ['npm run build', 'npm test']) {
  test(suite + ' failure cannot be hidden by repeating the check. Fix and retest a new SHA', () => {
    const other = suite === 'npm test' ? 'npm run build' : 'npm test'
    const failed = [...start, check(4, suite, 'fail'), check(5, other), review, check(7, suite)]
    const task = read(failed)
    assert.equal(task.status, 'TESTING')
    assert.deepEqual(task.ignored, [6, 7])
    const patch = event(8, { op: 'progress', lease, commit: fixed,
      plan: 'Amend', work: 'Fixed', decision: 'Keep thresholds', next: 'Retest' })
    const send = event(11, { op: 'review', lease, commit: fixed, pr: 88 })
    assert.equal(read([...failed, patch, send]).status, 'IN_PROGRESS')
    assert.equal(read([...failed, patch, check(9, suite, 'pass', fixed),
      check(10, other, 'pass', fixed), send]).status, 'AWAITING_REVIEW')
  })
}

test('repeated failures block and only an explicit human retry can resume', () => {
  const failures = [...start, check(4, 'npm test', 'fail'), check(5, 'build', 'fail'),
    check(6, 'Chromium', 'fail')]
  const blocked = read(failures)
  assert.equal(blocked.status, 'BLOCKED')
  const retry = event(7, { op: 'retry', revision: blocked.revision, reason: 'Runner repaired' }, human)
  assert.equal(read([...failures, retry]).status, 'APPROVED')
  assert.equal(read([...failures, retry, { ...claim, id: 8 }]).status, 'APPROVED')
})

test('review does not reopen. Only a verified human merge of the tested head releases dependants', () => {
  const dependent = issue(2, { dependsOn: [1] })
  for (const [actual, status] of [[pr, 'AWAITING_REVIEW'], [merged, 'COMPLETED'],
    [null, 'BLOCKED'], [{ ...pr, state: 'closed' }, 'BLOCKED'],
    [{ ...merged, head: { ...pr.head, sha: fixed } }, 'BLOCKED'],
    [{ ...merged, merged_by: { type: 'User', id: worker } }, 'BLOCKED']]) {
    const task = verifyReview(read([...ready, { ...claim, id: 7 }]), actual, options)
    assert.equal(task.status, status)
    assert.equal(select([task, replay(dependent, [approval(dependent)], options)]).next,
      status === 'COMPLETED' ? 2 : null)
  }
})

test('snapshot reads paginated issue and comment history, skips PRs and never logs issue text', async () => {
  const filler = Array.from({ length: 100 }, () => ({ title: '[Mission] skip', pull_request: {} }))
  const routes = {
    'issues?state=all&sort=created&direction=asc&per_page=100&page=1': filler,
    'issues?state=all&sort=created&direction=asc&per_page=100&page=2': [issue()],
    'issues/1/comments?per_page=100&page=1': Array(100).fill({ body: 'ignored' }),
    'issues/1/comments?per_page=100&page=2': ready,
    'pulls/88': merged,
  }
  const queue = await snapshot(path => routes[path], options)
  assert.equal(queue.tasks.length, 1)
  assert.equal(queue.tasks[0].status, 'COMPLETED')
  assert.doesNotMatch(summary(queue, config), /README|Implemented|Keep rules/)
  await assert.rejects(snapshot(() => null, options), /Incomplete/)
})
