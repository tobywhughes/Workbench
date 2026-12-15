import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import herdr from './herdr.cjs'

function client(session, cwd) {
  return (...args) => {
    const { status, error, stdout, stderr } = spawnSync(herdr, ['--session', session, ...args], {
      cwd, encoding: 'utf8', windowsHide: true, timeout: 5000
    })
    if (error) throw error
    if (status === 0) return JSON.parse(stdout).result
    let failure
    try { failure = JSON.parse(stderr).error } catch { /* Older CLIs print plain text. */ }
    if (failure?.code === 'server_not_running' && args[0] === 'api' && args[1] === 'snapshot') return null
    throw Error(failure?.message || stderr.trim() || 'herdr command failed: ' + args.join(' '))
  }
}

async function startServer(session, cwd, run) {
  // Start headless so the initial workspace exists before a client can create a default shell.
  const server = spawn(herdr, ['--session', session, 'server'], {
    cwd, detached: true, windowsHide: true, stdio: 'ignore'
  })
  let failure
  server.on('error', error => { failure = error })
  server.unref()
  const deadline = Date.now() + 5000
  do {
    await delay(75)
    if (failure) throw failure
    const result = run('api', 'snapshot')
    if (result) return result.snapshot
  } while (Date.now() < deadline)
  throw Error('Timed out starting herdr session ' + session)
}

function inDirectory(pane, cwd) {
  return pane.cwd && relative(cwd, pane.cwd) === ''
}

function migratePanes({ session, directory, trees }, { workspaces, panes }, run) {
  // The old layout put all the shells in one workspace named after the session.
  // Move those shells intact. Rename the original last so an interrupted move can resume.
  const legacy = workspaces.find(w => w.label === session &&
    panes.some(p => p.workspace_id === w.workspace_id && p.label === 'coordinator'))
  if (legacy) {
    const remaining = panes.filter(p => p.workspace_id === legacy.workspace_id)
    const main = remaining.find(p => p.label === 'coordinator' && inDirectory(p, directory))
      ?? remaining.find(p => p.label === 'coordinator')
    for (const tree of trees) {
      const matches = remaining.filter(p => p !== main && p.tab_id === main.tab_id && p.label === tree.name)
      const pane = matches.find(p => inDirectory(p, tree.path)) ?? matches[0]
      if (!pane) continue
      run('pane', 'move', pane.pane_id, '--new-workspace', '--label', tree.name, '--no-focus')
      remaining.splice(remaining.indexOf(pane), 1)
    }
    run('workspace', 'rename', legacy.workspace_id, 'coordinator')
    return true
  }
  return false
}

export function ensureSpaces(item, snapshot, run) {
  if (migratePanes(item, snapshot, run)) snapshot = run('api', 'snapshot').snapshot
  const coordinator = { name: 'coordinator', path: item.directory }
  const targets = [coordinator, ...item.trees]
  const available = [...snapshot.workspaces]
  const contains = (space, path) =>
    snapshot.panes.some(p => p.workspace_id === space.workspace_id && inDirectory(p, path))

  // Reserve exact matches first, so two repos with the same basename stay distinct.
  const missing = targets.filter(target => {
    const index = available.findIndex(w => w.label === target.name && contains(w, target.path))
    if (index < 0) return true
    available.splice(index, 1)
    return false
  })
  for (const target of missing) {
    // A running shell may have changed directories since launch.
    const index = available.findIndex(w => w.label === target.name)
    if (index >= 0) available.splice(index, 1)
    else run('workspace', 'create', '--cwd', target.path, '--label', target.name,
      target === coordinator ? '--focus' : '--no-focus')
  }
}

export async function prepareSession(item, home) {
  if (!herdr) throw Error('Install herdr on PATH or set WORKBENCH_HERDR to its absolute path.')
  const { session, directory: cwd } = item
  mkdirSync(cwd, { recursive: true })
  // A desktop and CLI launch can race between listing and creating spaces. A per-item
  // SQLite lock covers startup too, without blocking writes to the catalog.
  const state = join(home, 'flows', item.id)
  mkdirSync(state, { recursive: true })
  const lock = new DatabaseSync(join(state, 'herdr.sqlite'), { timeout: 10000 })
  try {
    lock.exec('BEGIN IMMEDIATE')
    const run = client(session, cwd)
    const snapshot = run('api', 'snapshot')?.snapshot ?? await startServer(session, cwd, run)
    ensureSpaces(item, snapshot, run)
    return { session, cwd }
  } finally {
    lock.close()
  }
}
