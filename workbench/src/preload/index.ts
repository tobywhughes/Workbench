import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { WorkbenchApi, ProviderEvent, ActivityEntry } from '../../../contracts.ts'
const invoke =
  <K extends keyof WorkbenchApi>(channel: K) =>
  (...args: Parameters<WorkbenchApi[K]>) =>
    ipcRenderer.invoke(channel, ...args)
const api: WorkbenchApi = {
  activity: invoke('activity'),
  onActivity: (callback) => {
    const listener = (_: IpcRendererEvent, id: string, entry: ActivityEntry) => callback(id, entry)
    ipcRenderer.on('activity', listener)
    return () => ipcRenderer.removeListener('activity', listener)
  },
  models: invoke('models'),
  setModel: invoke('setModel'),
  providers: (request) => ipcRenderer.send('providers', request),
  onProvider: (callback) => {
    const listener = (_: IpcRendererEvent, event: ProviderEvent) => callback(event)
    ipcRenderer.on('provider-event', listener)
    ipcRenderer.send('providers', { type: 'open' })
    return () => {
      ipcRenderer.removeListener('provider-event', listener)
      ipcRenderer.send('providers', { type: 'close' })
    }
  },
  snapshot: invoke('snapshot'),
  renders: invoke('renders'),
  render: invoke('render'),
  renderImages: invoke('renderImages'),
  context: invoke('context'),
  register: invoke('register'),
  create: invoke('create'),
  suggest: invoke('suggest'),
  attach: invoke('attach'),
  archive: invoke('archive'),
  reveal: invoke('reveal'),
  terminal: invoke('terminal'),
  input: (id, data) => ipcRenderer.send('input', id, data),
  close: (id) => ipcRenderer.send('close-terminal', id),
  listen: (callback) => {
    const listener = (_: IpcRendererEvent, id: string, data: Parameters<typeof callback>[1]) =>
      callback(id, data)
    ipcRenderer.on('output', listener)
    return () => ipcRenderer.removeListener('output', listener)
  },
}
contextBridge.exposeInMainWorld('workbench', api)
