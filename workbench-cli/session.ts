import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import type { Item, Tree } from '../contracts.ts'

type Session = Pick<Item, 'session' | 'directory'> & { trees: Pick<Tree, 'path' | 'name'>[] }
type Space = { workspace_id: string; label: string; focused?: boolean }
type Pane = {
  workspace_id: string
  cwd?: string
  label?: string
  tab_id?: string
  pane_id?: string
  terminal_id?: string
}
export type HerdrSnapshot = { workspaces: Space[]; panes: Pane[] }
type Run = (...args: string[]) => unknown

function snapshot(run: Run) {
  const result = run('api', 'snapshot') as { snapshot: HerdrSnapshot } | null
  return result?.snapshot
}

function client(herdr: string, session: string, cwd: string): Run {
  return (...args) => {
    const { status, error, stdout, stderr } = spawnSync(herdr, ['--session', session, ...args], {
      cwd,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 5000,
    })
    if (error) throw error
    if (status === 0) return JSON.parse(stdout).result
    let failure
    try {
      failure = JSON.parse(stderr).error
    } catch {
      /* Older CLIs print plain text. */
    }
    if (failure?.code === 'server_not_running' && args[0] === 'api' && args[1] === 'snapshot')
      return null
    throw Error(failure?.message || stderr.trim() || 'herdr command failed: ' + args.join(' '))
  }
}

async function startServer(herdr: string, session: string, cwd: string, run: Run) {
  // Start headless so the initial workspace exists before a client can create a default shell.
  const server = spawn(herdr, ['--session', session, 'server'], {
    cwd,
    detached: true,
    windowsHide: true,
    stdio: 'ignore',
  })
  let failure: Error | undefined
  server.on('error', (error) => {
    failure = error
  })
  server.unref()
  const deadline = Date.now() + 5000
  do {
    await delay(75)
    if (failure) throw failure
    const result = snapshot(run)
    if (result) return result
  } while (Date.now() < deadline)
  throw Error('Timed out starting herdr session ' + session)
}

function inDirectory(pane: Pane, cwd: string) {
  return pane.cwd && relative(cwd, pane.cwd) === ''
}

function migratePanes(
  { session, directory, trees }: Session,
  { workspaces, panes }: HerdrSnapshot,
  run: Run,
) {
  // The old layout put all the shells in one workspace named after the session.
  // Move those shells intact. Rename the original last so an interrupted move can resume.
  const legacy = workspaces.find(
    (w) =>
      w.label === session &&
      panes.some((p) => p.workspace_id === w.workspace_id && p.label === 'coordinator'),
  )
  if (legacy) {
    const remaining = panes.filter((p) => p.workspace_id === legacy.workspace_id)
    const main =
      remaining.find((p) => p.label === 'coordinator' && inDirectory(p, directory)) ??
      remaining.find((p) => p.label === 'coordinator')
    if (!main) return false
    for (const tree of trees) {
      const matches = remaining.filter(
        (p) => p !== main && p.tab_id === main.tab_id && p.label === tree.name,
      )
      const pane = matches.find((p) => inDirectory(p, tree.path)) ?? matches[0]
      if (!pane?.pane_id) continue
      run('pane', 'move', pane.pane_id, '--new-workspace', '--label', tree.name, '--no-focus')
      remaining.splice(remaining.indexOf(pane), 1)
    }
    run('workspace', 'rename', legacy.workspace_id, 'coordinator')
    return true
  }
  return false
}

export function ensureSpaces(item: Session, initial: HerdrSnapshot, run: Run) {
  const current = migratePanes(item, initial, run) ? snapshot(run) : initial
  if (!current) throw Error('herdr stopped during workspace migration')
  const coordinator = { name: 'coordinator', path: item.directory }
  const targets = [coordinator, ...item.trees]
  const available = [...current.workspaces]
  const contains = (space: Space, path: string) =>
    current.panes.some((p) => p.workspace_id === space.workspace_id && inDirectory(p, path))

  // Reserve exact matches first, so two repos with the same basename stay distinct.
  const missing = targets.filter((target) => {
    const index = available.findIndex((w) => w.label === target.name && contains(w, target.path))
    if (index < 0) return true
    available.splice(index, 1)
    return false
  })
  for (const target of missing) {
    // A running shell may have changed directories since launch.
    const index = available.findIndex((w) => w.label === target.name)
    if (index >= 0) available.splice(index, 1)
    else
      run(
        'workspace',
        'create',
        '--cwd',
        target.path,
        '--label',
        target.name,
        target === coordinator ? '--focus' : '--no-focus',
      )
  }
}

export async function prepareSession(item: Item, home: string, herdr: string) {
  const { session, directory: cwd } = item
  mkdirSync(cwd, { recursive: true })
  // A desktop and CLI launch can race between listing and creating spaces. A per-item
  // SQLite lock covers startup too, without blocking writes to the catalog.
  const state = join(home, 'flows', item.id)
  mkdirSync(state, { recursive: true })
  const lock = new DatabaseSync(join(state, 'herdr.sqlite'), { timeout: 10000 })
  try {
    lock.exec('BEGIN IMMEDIATE')
    const run = client(herdr, session, cwd)
    const initial = snapshot(run) ?? (await startServer(herdr, session, cwd, run))
    ensureSpaces(item, initial, run)
    return { session, cwd }
  } finally {
    lock.close()
  }
}
