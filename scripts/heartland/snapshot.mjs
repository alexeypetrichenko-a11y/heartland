import { isMission, replay, roles, select, verifyReview } from './queue.mjs'
import { pathToFileURL } from 'node:url'

function github(repo, token) {
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    throw Error('GITHUB_TOKEN and GITHUB_REPOSITORY are required')
  }
  return async path => {
    const response = await fetch('https://api.github.com/repos/' + repo + '/' + path, {
      headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' },
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    if (response.status === 404 && path.startsWith('pulls/')) return null
    if (!response.ok) throw Error('GitHub API ' + response.status + ' on ' + path)
    return response.json()
  }
}

async function pages(get, path) {
  const result = []
  for (let page = 1; ; page++) {
    const data = await get(path + (path.includes('?') ? '&' : '?') + 'per_page=100&page=' + page)
    if (!Array.isArray(data)) throw Error('Incomplete GitHub response')
    result.push(...data)
    if (data.length < 100) return result
  }
}

export async function snapshot(get, options) {
  const issues = await pages(get, 'issues?state=all&sort=created&direction=asc')
  const tasks = []
  for (const issue of issues.filter(isMission)) {
    const comments = options.config
      ? await pages(get, 'issues/' + issue.number + '/comments') : []
    const task = replay(issue, comments, { ...options, now: options.now ?? Date.now() })
    if (task.pr) {
      const pr = await get('pulls/' + task.pr)
      if (pr?.merged || task.status === 'AWAITING_REVIEW') verifyReview(task, pr, options)
    }
    tasks.push(task)
  }
  return select(tasks)
}

export function holds(queue, number, run, lease, now) {
  const task = queue.tasks.find(t => t.number === number)
  return queue.active.length === 1 && queue.active[0] === number &&
    task?.lease?.run === run && task.lease.id === lease && task.lease.until > now
}

// Only fixed strings, generated hashes and numeric identifiers reach Actions logs.
export function summary(queue, configured) {
  const lines = [
    '# Heartland queue',
    configured ? 'Separate roles configured' : 'DISABLED — configure distinct approver and worker IDs',
    'Next: ' + (queue.next ?? 'none') + ' | Active: ' + (queue.active.join(', ') || 'none'),
    '',
    'Issue | Status | Revision | Approval ID | Lease ID | PR | Ignored comment IDs',
    '--- | --- | --- | --- | --- | --- | ---',
  ]
  for (const t of queue.tasks) {
    lines.push([t.number, t.status, t.revision, t.approval, t.lease?.id, t.pr, t.ignored.join(', ')].join(' | '))
  }
  return lines.join('\n')
}

async function main([mode, number, run, lease], env) {
  const repo = env.GITHUB_REPOSITORY
  const config = roles(env.HEARTLAND_APPROVERS, env.HEARTLAND_WORKER)
  const get = github(repo, env.GITHUB_TOKEN)
  const queue = await snapshot(get, { repo, config })
  if (mode === '--summary') console.log(summary(queue, config))
  else if (mode === '--json') console.log(JSON.stringify(queue, null, 2))
  else if (mode === '--verify') {
    if (!holds(queue, Number(number), run, Number(lease), Date.now())) {
      throw Error('Lease not held. Stop and refresh the queue.')
    }
    console.log('Lease confirmed')
  } else throw Error('Use --summary, --json or --verify ISSUE RUN LEASE')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2), process.env)
}
