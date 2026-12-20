import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent, type WebContents } from 'electron'
import { join } from 'node:path'
import { execFile, fork, type ChildProcess } from 'node:child_process'
import { promisify } from 'node:util'
import { homedir } from 'node:os'
import { executable } from '../workbench-cli/herdr.ts'
import palette from './eventide-flat.json' with { type: 'json' }
import type { CliResults, ProviderRequest, ProviderWorkerEvent, WorkbenchApi } from '../contracts.ts'

const root = app.getAppPath()
const herdrPath = executable(root)
const devPort = !app.isPackaged && process.send && process.env.WORKBENCH_DEV_PORT

const node = process.env.npm_node_execpath || 'node'
const cli = join(root, '..', 'workbench-cli', 'bin.ts')
const execute = promisify(execFile)
const options = { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }
const terminals = new Map<string, { child?: ChildProcess; session?: string }>()
const iconPath = join(root, 'assets', process.platform === 'win32' ? 'twilight.ico' : 'twilight.png')

if (process.platform === 'win32') app.setAppUserModelId('Workbench.Desktop')

async function wb<K extends keyof CliResults>(command: K, ...args: string[]): Promise<CliResults[K]> {
  try {
    const { stdout } = await execute(node, [cli, command, ...args], options)
    return JSON.parse(stdout)
  } catch (error) {
    if (!(error instanceof Error)) throw error
    const stderr = 'stderr' in error ? String(error.stderr ?? '') : ''
    throw Error(stderr.replace(/\(node:\d+\) ExperimentalWarning:.*\n.*\n?/g, '').trim() || error.message)
  }
}

// Stream structured activity independently of the CLI's final JSON and diagnostics.
async function runWithActivity(sender: WebContents, command: 'suggest' | 'attach', id: string, ...args: string[]) {
  const child = fork(cli, [command, id, ...args], {
    execPath: node, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe', 'ipc']
  })
  let diagnostics = ''
  child.stderr!.setEncoding('utf8').on('data', chunk => { diagnostics = (diagnostics + chunk).slice(-4096) })
  child.on('message', entry => {
    if (!sender.isDestroyed()) sender.send('activity', id, entry)
  })
  await new Promise<void>((resolve, reject) => {
    child.once('error', reject)
    child.once('close', code => {
      if (code === 0) resolve()
      else reject(Error(diagnostics.replace(/\(node:\d+\) ExperimentalWarning:.*\n.*\n?/g, '').trim() || 'Orchestration failed'))
    })
  })
  return wb('show', id)
}

async function hasHerdr() {
  if (!herdrPath) return false
  try {
    await execute(herdrPath, ['--version'], { ...options, timeout: 3000 })
    return true
  } catch { return false }
}

async function snapshot() {
  const [items, repos, herdr] = await Promise.all([wb('list'), wb('repos'), hasHerdr()])
  return { items, repos, herdr }
}

function closeTerminal(id: string) {
  const child = terminals.get(id)?.child
  terminals.delete(id)
  if (child?.connected) child.disconnect()
}

async function openTerminal(event: IpcMainInvokeEvent, id: string, repo: string, cols: number, rows: number) {
  closeTerminal(id)
  const pending = {}
  terminals.set(id, pending)
  let session = '', cwd = homedir()
  if (id && !repo && await hasHerdr()) {
    const prepared = await wb('prepare-session', id)
    session = prepared.session
    cwd = prepared.cwd
  } else {
    const item = id ? await wb('show', id) : null
    const tree = repo ? item?.trees.find(t => t.id === repo) : item?.trees[0]
    if (repo && !tree) throw Error('Unknown worktree')
    cwd = tree?.path ?? cwd
  }
  if (terminals.get(id) !== pending || event.sender.isDestroyed()) return
  const child = fork(join(root, 'terminal.ts'), [session, String(cols), String(rows), herdrPath || ''], {
    execPath: node, cwd, windowsHide: true
  })
  terminals.set(id, { child, session })
  const send = (data: unknown) => {
    if (terminals.get(id)?.child === child && !event.sender.isDestroyed()) event.sender.send('output', id, data)
  }
  child.on('message', send)
  child.on('error', e => send({ error: e.message }))
  child.on('exit', () => {
    send({ exit: true })
    if (terminals.get(id)?.child === child) terminals.delete(id)
  })
  return { session, cwd }
}

// Electron's generic handler otherwise drops both the argument and result types.
function handle<K extends keyof WorkbenchApi>(channel: K,
  listener: (event: IpcMainInvokeEvent, ...args: Parameters<WorkbenchApi[K]>) => ReturnType<WorkbenchApi[K]>) {
  ipcMain.handle(channel, listener)
}

handle('snapshot', snapshot)
// Keep browser destinations in the main process. Only Pi can supply a URL,
// and opening it requires a separate click in the active settings dialog.
type ProviderSession = { child: ChildProcess; url: string | null }
const providerSessions = new Map<WebContents, ProviderSession>()
function closeProviders(sender: WebContents) {
  const session = providerSessions.get(sender)
  providerSessions.delete(sender)
  if (session?.child.connected) session.child.disconnect()
}
ipcMain.on('providers', ({ sender }, request: ProviderRequest | { type: 'open' | 'close' }) => {
  if (request.type === 'close') return closeProviders(sender)
  if (request.type === 'open') {
    closeProviders(sender)
    const child = fork(join(root, 'provider-worker.ts'), [], {
      execPath: node, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc']
    })
    const session: ProviderSession = { child, url: null }
    providerSessions.set(sender, session)
    const active = () => providerSessions.get(sender) === session && !sender.isDestroyed()
    const fail = () => {
      if (!active()) return
      closeProviders(sender)
      sender.send('provider-event', { type: 'error', message: 'Could not start Pi. Reopen Providers to retry.' })
    }
    child.once('error', fail)
    child.once('exit', fail)
    child.on('message', (event: ProviderWorkerEvent) => {
      if (!active()) return
      if (event.type === 'browser') {
        if (!URL.canParse(event.url) || new URL(event.url).protocol !== 'https:') return fail()
        session.url = event.url
        return sender.send('provider-event', { type: 'browser', host: new URL(event.url).host, code: event.code })
      }
      if (['catalog', 'cancelled', 'error'].includes(event.type)) session.url = null
      sender.send('provider-event', event)
    })
    return
  }
  const session = providerSessions.get(sender)
  if (!session?.child.connected) return
  if (request.type === 'browser' && session.url) {
    shell.openExternal(session.url).catch(() => {
      if (!sender.isDestroyed()) sender.send('provider-event', { type: 'info', message: 'Could not open the browser.' })
    })
  } else if (['answer', 'change', 'cancel'].includes(request.type)) session.child.send(request)
})
handle('models', () => wb('models'))
handle('setModel', (_, model) => {
  if (model === null) return wb('model', 'local')
  if (typeof model?.provider !== 'string' || typeof model.modelId !== 'string') throw Error('Invalid model')
  return wb('model', model.provider, model.modelId)
})
handle('register', async event => {
  const parent = BrowserWindow.fromWebContents(event.sender)
  if (!parent) return
  const { filePaths } = await dialog.showOpenDialog(parent, {
    title: 'Register Git repository', properties: ['openDirectory']
  })
  if (filePaths.length) return wb('register', filePaths[0])
})
handle('create', (_, description) => wb('create', description))
handle('activity', (_, id) => wb('activity', id))
handle('suggest', (event, id) => runWithActivity(event.sender, 'suggest', id))
handle('attach', async (event, id, ids) => {
  const item = await runWithActivity(event.sender, 'attach', id, ...ids)
  if (terminals.get(id)?.session) await wb('prepare-session', id)
  return item
})
handle('archive', (_, id, archived) => wb(archived ? 'archive' : 'restore', id))
handle('reveal', async (_, id, repo) => {
  const tree = (await wb('show', id)).trees.find(t => t.id === repo)
  if (tree) {
    const message = await shell.openPath(tree.path)
    if (message) throw Error(message)
  }
})
handle('terminal', openTerminal)
ipcMain.on('input', (_, id: string, data: Parameters<WorkbenchApi['input']>[1]) => {
  const child = terminals.get(id)?.child
  if (child?.connected) child.send(data)
})
ipcMain.on('close-terminal', (_, id: string) => closeTerminal(id))

function launch() {
  app.dock?.setIcon(iconPath)
  const win = new BrowserWindow({
    icon: iconPath,
    width: 1280, height: 850, minWidth: 850, minHeight: 600, backgroundColor: palette.base,
    autoHideMenuBar: true, titleBarStyle: process.platform === 'darwin' ? 'default' : 'hidden',
    titleBarOverlay: process.platform === 'darwin' ? false : {
      color: palette.mantle, symbolColor: palette.sub, height: 48
    },
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.webContents.on('will-attach-webview', event => event.preventDefault())
  const closeTerminals = () => { for (const id of terminals.keys()) closeTerminal(id) }
  win.on('closed', closeTerminals)
  win.webContents.on('did-start-loading', closeTerminals)
  const sender = win.webContents
  sender.on('did-start-loading', () => closeProviders(sender))
  sender.on('render-process-gone', () => closeProviders(sender))
  sender.once('destroyed', () => closeProviders(sender))
  if (devPort && /^\d+$/.test(devPort)) win.loadURL('http://127.0.0.1:' + devPort)
  else win.loadFile(join(root, 'dist', 'index.html'))
}
if (devPort) {
  process.on('message', message => { if (message === 'quit') app.quit() })
  process.on('disconnect', () => app.quit())
}
app.whenReady().then(launch)
app.on('window-all-closed', () => app.quit())
