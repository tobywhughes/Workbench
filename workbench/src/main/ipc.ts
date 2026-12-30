import { BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import type { WorkbenchApi } from '../../../contracts.ts'
import { render, runWithActivity, snapshot, wb } from './cli.ts'
import { handleProviderRequest } from './providers.ts'
import { closeTerminal, openTerminal, refreshSession, sendInput } from './terminals.ts'

// Electron's generic handler otherwise drops both the argument and result types.
function handle<K extends keyof WorkbenchApi>(
  channel: K,
  listener: (
    event: IpcMainInvokeEvent,
    ...args: Parameters<WorkbenchApi[K]>
  ) => ReturnType<WorkbenchApi[K]>,
) {
  ipcMain.handle(channel, listener)
}

export function registerIpc() {
  handle('snapshot', snapshot)
  handle('renders', (_, id) => wb('renders', id))
  handle('render', (_, id, request) => render(id, request))
  handle('renderImages', (_, id, round) => wb('render-images', id, String(round)))
  handle('context', (_, id) => wb('context', id))
  ipcMain.on('providers', ({ sender }, request) => handleProviderRequest(sender, request))
  handle('models', () => wb('models'))
  handle('setModel', (_, model, scope) => {
    if (scope !== 'orchestrator' && scope !== 'renders') throw Error('Invalid model scope')
    const command = scope === 'renders' ? 'render-model' : 'model'
    if (model === null) return wb(command, scope === 'renders' ? 'inherit' : 'local')
    if (typeof model?.provider !== 'string' || typeof model.modelId !== 'string')
      throw Error('Invalid model')
    return wb(command, model.provider, model.modelId)
  })
  handle('register', async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    if (!parent) return
    const { filePaths } = await dialog.showOpenDialog(parent, {
      title: 'Register Git repository',
      properties: ['openDirectory'],
    })
    if (filePaths.length) return wb('register', filePaths[0])
  })
  handle('create', (_, description) => wb('create', description))
  handle('activity', (_, id) => wb('activity', id))
  handle('suggest', (event, id) => runWithActivity(event.sender, 'suggest', id))
  handle('attach', async (event, id, ids) => {
    const item = await runWithActivity(event.sender, 'attach', id, ...ids)
    await refreshSession(id)
    return item
  })
  handle('archive', (_, id, archived) => wb(archived ? 'archive' : 'restore', id))
  handle('reveal', async (_, id, repo) => {
    const tree = (await wb('show', id)).trees.find((t) => t.id === repo)
    if (tree) {
      const message = await shell.openPath(tree.path)
      if (message) throw Error(message)
    }
  })
  handle('terminal', openTerminal)
  ipcMain.on('input', (_, id, data) => sendInput(id, data))
  ipcMain.on('close-terminal', (_, id: string) => closeTerminal(id))
}
