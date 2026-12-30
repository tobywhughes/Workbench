import type { WebContents } from 'electron'
import { execFile, fork } from 'node:child_process'
import { promisify } from 'node:util'
import type { CliResults, RenderRequest } from '../../../contracts.ts'
import { cli, herdrPath, node } from './runtime.ts'

const execute = promisify(execFile)
const options = { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }

export function wb<K extends keyof CliResults>(command: K, ...args: string[]) {
  return executeCli(command, args)
}

export function render(id: string, request: RenderRequest) {
  return executeCli('render', [id], JSON.stringify(request))
}

async function executeCli<K extends keyof CliResults>(
  command: K,
  args: string[],
  input?: string,
): Promise<CliResults[K]> {
  try {
    const result = execute(node, [cli, command, ...args], options)
    if (input !== undefined) {
      // Keep briefs out of the process list and avoid the Windows command line limit.
      result.child.stdin?.on('error', () => {}).end(input)
    }
    const { stdout } = await result
    return JSON.parse(stdout)
  } catch (error) {
    if (!(error instanceof Error)) throw error
    const stderr = 'stderr' in error && typeof error.stderr === 'string' ? error.stderr : ''
    throw Error(
      stderr.replace(/\(node:\d+\) ExperimentalWarning:.*\n.*\n?/g, '').trim() || error.message,
    )
  }
}

// Stream structured activity independently of the CLI's final JSON and diagnostics.
export async function runWithActivity(
  sender: WebContents,
  command: 'suggest' | 'attach',
  id: string,
  ...args: string[]
) {
  const child = fork(cli, [command, id, ...args], {
    execPath: node,
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
  })
  let diagnostics = ''
  child.stderr!.setEncoding('utf8').on('data', (chunk) => {
    diagnostics = (diagnostics + chunk).slice(-4096)
  })
  child.on('message', (entry) => {
    if (!sender.isDestroyed()) sender.send('activity', id, entry)
  })
  await new Promise<void>((resolve, reject) => {
    child.once('error', reject)
    child.once('close', (code) => {
      if (code === 0) resolve()
      else
        reject(
          Error(
            diagnostics.replace(/\(node:\d+\) ExperimentalWarning:.*\n.*\n?/g, '').trim() ||
              'Orchestration failed',
          ),
        )
    })
  })
  return wb('show', id)
}

export async function hasHerdr() {
  if (!herdrPath) return false
  try {
    await execute(herdrPath, ['--version'], { ...options, timeout: 3000 })
    return true
  } catch {
    return false
  }
}

export async function snapshot() {
  const [items, repos, herdr] = await Promise.all([wb('list'), wb('repos'), hasHerdr()])
  return { items, repos, herdr }
}
