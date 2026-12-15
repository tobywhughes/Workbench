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
    if (failure?.code === 'server_not_running' && args[0] === 'pane' && args[1] === 'list') return null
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
    const result = run('pane', 'list')
    if (result) return result.panes
  } while (Date.now() < deadline)
  throw Error('Timed out starting herdr session ' + session)
}

function inDirectory(pane, cwd) {
  return pane.cwd && relative(cwd, pane.cwd) === ''
}

export function ensurePanes({ session, directory, trees }, panes, run) {
  const checkout = pane => trees.find(tree => inDirectory(pane, tree.path))
  const rename = (pane, name) => run('pane', 'rename', pane.pane_id, name).pane
  const split = (pane, direction, ratio, cwd, focus = false) =>
    run('pane', 'split', pane.pane_id, '--direction', direction, '--ratio', String(ratio),
      '--cwd', cwd, focus ? '--focus' : '--no-focus').pane

  let main = panes.find(p => p.label === 'coordinator' && inDirectory(p, directory))
    ?? panes.find(p => p.label === 'coordinator' && checkout(p)?.name !== 'coordinator')
    ?? panes.find(p => !p.label && inDirectory(p, directory))
  if (!main) {
    // Earlier Workbench sessions opened directly in the first checkout. Keep that shell alive.
    const existing = panes.find(checkout)
    main = existing
      ? split(existing, 'right', 0.5, directory, true)
      : run('workspace', 'create', '--cwd', directory, '--label', session, '--focus').root_pane
  }
  if (main.label !== 'coordinator') main = rename(main, 'coordinator')

  const available = panes.filter(p => p.tab_id === main.tab_id && p.pane_id !== main.pane_id)
  const missing = []
  let last
  for (const tree of trees) {
    // A shell may have changed directory. Prefer the original checkout, then the pane label.
    const pane = available.find(p => p.label === tree.name && inDirectory(p, tree.path))
      ?? available.find(p => !p.label && inDirectory(p, tree.path))
      ?? available.find(p => p.label === tree.name && checkout(p)?.name !== tree.name)
    if (!pane) {
      missing.push(tree)
      continue
    }
    available.splice(available.indexOf(pane), 1)
    last = pane.label ? pane : rename(pane, tree.name)
  }
  for (const [i, tree] of missing.entries()) {
    const pane = last
      ? split(last, 'down', 1 / (missing.length - i + 1), tree.path)
      : split(main, 'right', 0.5, tree.path)
    last = rename(pane, tree.name)
  }
}

export async function prepareSession(item, home) {
  if (!herdr) throw Error('Install herdr on PATH or set WORKBENCH_HERDR to its absolute path.')
  const { session, directory: cwd } = item
  mkdirSync(cwd, { recursive: true })
  // A desktop and CLI launch can race between listing and splitting. A per-item
  // SQLite lock covers startup too, without blocking writes to the catalog.
  const state = join(home, 'flows', item.id)
  mkdirSync(state, { recursive: true })
  const lock = new DatabaseSync(join(state, 'herdr.sqlite'), { timeout: 10000 })
  try {
    lock.exec('BEGIN IMMEDIATE')
    const run = client(session, cwd)
    const panes = run('pane', 'list')?.panes ?? await startServer(session, cwd, run)
    ensurePanes(item, panes, run)
    return { session, cwd }
  } finally {
    lock.close()
  }
}
