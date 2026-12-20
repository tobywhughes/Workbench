const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron')
const { join } = require('node:path')
const { execFile, fork } = require('node:child_process')
const { promisify } = require('node:util')
const { homedir } = require('node:os')
const herdrPath = require('../workbench-cli/herdr.cjs')
const palette = require('./eventide-flat.json')
const devPort = !app.isPackaged && process.send && process.env.WORKBENCH_DEV_PORT

const node = process.env.npm_node_execpath || 'node'
const cli = join(__dirname, '..', 'workbench-cli', 'bin.mjs')
const execute = promisify(execFile)
const options = { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }
const terminals = new Map()
const iconPath = join(__dirname, 'assets', process.platform === 'win32' ? 'twilight.ico' : 'twilight.png')

if (process.platform === 'win32') app.setAppUserModelId('Workbench.Desktop')

async function wb(...args) {
  try {
    const { stdout } = await execute(node, [cli, ...args], options)
    return JSON.parse(stdout)
  } catch (error) {
    throw Error(error.stderr?.replace(/\(node:\d+\) ExperimentalWarning:.*\n.*\n?/g, '').trim() || error.message)
  }
}

// Stream structured activity independently of the CLI's final JSON and diagnostics.
async function runWithActivity(sender, command, id, ...args) {
  const child = fork(cli, [command, id, ...args], {
    execPath: node, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe', 'ipc']
  })
  let diagnostics = ''
  child.stderr.setEncoding('utf8').on('data', chunk => { diagnostics = (diagnostics + chunk).slice(-4096) })
  child.on('message', entry => {
    if (!sender.isDestroyed()) sender.send('activity', id, entry)
  })
  await new Promise((resolve, reject) => {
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

function closeTerminal(id) {
  const child = terminals.get(id)
  terminals.delete(id)
  if (child?.connected) child.disconnect()
}

async function openTerminal(event, id, repo, cols, rows) {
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
  const child = fork(join(__dirname, 'terminal.cjs'), [session, String(cols), String(rows), herdrPath || ''], {
    execPath: node, cwd, windowsHide: true
  })
  terminals.set(id, child)
  child.session = session
  const send = data => {
    if (terminals.get(id) === child && !event.sender.isDestroyed()) event.sender.send('output', id, data)
  }
  child.on('message', send)
  child.on('error', e => send({ error: e.message }))
  child.on('exit', () => {
    send({ exit: true })
    if (terminals.get(id) === child) terminals.delete(id)
  })
  return { session, cwd }
}

ipcMain.handle('snapshot', snapshot)
// Keep browser destinations in the main process. Only Pi can supply a URL,
// and opening it requires a separate click in the active settings dialog.
const providerSessions = new Map()
function closeProviders(sender) {
  const session = providerSessions.get(sender)
  providerSessions.delete(sender)
  if (session?.child.connected) session.child.disconnect()
}
ipcMain.on('providers', ({ sender }, request) => {
  if (request.type === 'close') return closeProviders(sender)
  if (request.type === 'open') {
    closeProviders(sender)
    const child = fork(join(__dirname, 'provider-worker.mjs'), [], {
      execPath: node, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc']
    })
    const session = { child, url: null }
    providerSessions.set(sender, session)
    const active = () => providerSessions.get(sender) === session && !sender.isDestroyed()
    const fail = () => {
      if (!active()) return
      closeProviders(sender)
      sender.send('provider-event', { type: 'error', message: 'Could not start Pi. Reopen Providers to retry.' })
    }
    child.once('error', fail)
    child.once('exit', fail)
    child.on('message', event => {
      if (!active()) return
      if (event.type === 'browser') {
        if (!URL.canParse(event.url) || new URL(event.url).protocol !== 'https:') return fail()
        session.url = event.url
        event = { type: 'browser', host: new URL(event.url).host, code: event.code }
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
ipcMain.handle('models', () => wb('models'))
ipcMain.handle('set-model', (_, model) => {
  if (model === null) return wb('model', 'local')
  if (typeof model?.provider !== 'string' || typeof model.modelId !== 'string') throw Error('Invalid model')
  return wb('model', model.provider, model.modelId)
})
ipcMain.handle('register', async event => {
  const { filePaths } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
    title: 'Register Git repository', properties: ['openDirectory']
  })
  if (filePaths.length) return wb('register', filePaths[0])
})
ipcMain.handle('create', (_, description) => wb('create', description))
ipcMain.handle('activity', (_, id) => wb('activity', id))
ipcMain.handle('suggest', (event, id) => runWithActivity(event.sender, 'suggest', id))
ipcMain.handle('attach', async (event, id, ids) => {
  const item = await runWithActivity(event.sender, 'attach', id, ...ids)
  if (terminals.get(id)?.session) await wb('prepare-session', id)
  return item
})
ipcMain.handle('archive', (_, id, archived) => wb(archived ? 'archive' : 'restore', id))
ipcMain.handle('reveal', async (_, id, repo) => {
  const tree = (await wb('show', id)).trees.find(t => t.id === repo)
  if (tree) {
    const message = await shell.openPath(tree.path)
    if (message) throw Error(message)
  }
})
ipcMain.handle('terminal', openTerminal)
ipcMain.on('input', (_, id, data) => {
  const child = terminals.get(id)
  if (child?.connected) child.send(data)
})
ipcMain.on('close-terminal', (_, id) => closeTerminal(id))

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
  else win.loadFile(join(__dirname, 'dist', 'index.html'))
}
if (devPort) {
  process.on('message', message => { if (message === 'quit') app.quit() })
  process.on('disconnect', () => app.quit())
}
app.whenReady().then(launch)
app.on('window-all-closed', () => app.quit())
