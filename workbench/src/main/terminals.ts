import type { IpcMainInvokeEvent } from 'electron'
import { fork, type ChildProcess } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { WorkbenchApi } from '../../../contracts.ts'
import { hasHerdr, wb } from './cli.ts'
import { herdrPath, node, workers } from './runtime.ts'

const terminals = new Map<string, { child?: ChildProcess; session?: string }>()

export function closeTerminal(id: string) {
  const child = terminals.get(id)?.child
  terminals.delete(id)
  if (child?.connected) child.disconnect()
}

export function closeTerminals() {
  for (const id of terminals.keys()) closeTerminal(id)
}

export function sendInput(id: string, data: Parameters<WorkbenchApi['input']>[1]) {
  const child = terminals.get(id)?.child
  if (child?.connected) child.send(data)
}

export async function refreshSession(id: string) {
  if (terminals.get(id)?.session) await wb('prepare-session', id)
}

export async function openTerminal(
  event: IpcMainInvokeEvent,
  id: string,
  repo: string,
  cols: number,
  rows: number,
) {
  closeTerminal(id)
  const pending = {}
  terminals.set(id, pending)
  let session = '',
    cwd = homedir()
  if (id && !repo && (await hasHerdr())) {
    const prepared = await wb('prepare-session', id)
    session = prepared.session
    cwd = prepared.cwd
  } else {
    const item = id ? await wb('show', id) : null
    const tree = repo ? item?.trees.find((t) => t.id === repo) : item?.trees[0]
    if (repo && !tree) throw Error('Unknown worktree')
    cwd = tree?.path ?? cwd
  }
  if (terminals.get(id) !== pending || event.sender.isDestroyed()) return
  const child = fork(
    join(workers, 'terminal.ts'),
    [session, String(cols), String(rows), herdrPath || ''],
    {
      execPath: node,
      cwd,
      windowsHide: true,
    },
  )
  terminals.set(id, { child, session })
  const send = (data: unknown) => {
    if (terminals.get(id)?.child === child && !event.sender.isDestroyed())
      event.sender.send('output', id, data)
  }
  child.on('message', send)
  child.on('error', (e) => send({ error: e.message }))
  child.on('exit', () => {
    send({ exit: true })
    if (terminals.get(id)?.child === child) terminals.delete(id)
  })
  return { session, cwd }
}
