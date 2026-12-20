import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'
import palette from '../../eventide-flat.json' with { type: 'json' }
import { registerIpc } from './ipc.ts'
import { closeProviders } from './providers.ts'
import { root } from './runtime.ts'
import { closeTerminals } from './terminals.ts'

const devPort = !app.isPackaged && process.send && process.env.WORKBENCH_DEV_PORT
const iconPath = join(
  root,
  'assets',
  process.platform === 'win32' ? 'twilight.ico' : 'twilight.png',
)

if (process.platform === 'win32') app.setAppUserModelId('Workbench.Desktop')
registerIpc()

async function launch() {
  app.dock?.setIcon(iconPath)
  const win = new BrowserWindow({
    icon: iconPath,
    width: 1280,
    height: 850,
    minWidth: 850,
    minHeight: 600,
    backgroundColor: palette.base,
    autoHideMenuBar: true,
    titleBarStyle: process.platform === 'darwin' ? 'default' : 'hidden',
    titleBarOverlay:
      process.platform === 'darwin'
        ? false
        : {
            color: palette.mantle,
            symbolColor: palette.sub,
            height: 48,
          },
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.on('will-attach-webview', (event) => event.preventDefault())
  win.on('closed', closeTerminals)
  win.webContents.on('did-start-loading', closeTerminals)
  const sender = win.webContents
  sender.on('did-start-loading', () => closeProviders(sender))
  sender.on('render-process-gone', () => closeProviders(sender))
  sender.once('destroyed', () => closeProviders(sender))
  if (devPort && /^\d+$/.test(devPort)) await win.loadURL('http://127.0.0.1:' + devPort)
  else await win.loadFile(join(root, 'dist', 'index.html'))
}

if (devPort) {
  process.on('message', (message) => {
    if (message === 'quit') app.quit()
  })
  process.on('disconnect', () => app.quit())
}
app
  .whenReady()
  .then(launch)
  .catch((error) => {
    console.error('Could not start Workbench', error)
    app.quit()
  })
app.on('window-all-closed', () => app.quit())
