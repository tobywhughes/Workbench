const { contextBridge, ipcRenderer } = require('electron')
const invoke = channel => (...args) => ipcRenderer.invoke(channel, ...args)
contextBridge.exposeInMainWorld('workbench', {
  activity: invoke('activity'),
  onActivity: callback => {
    const listener = (_, id, entry) => callback(id, entry)
    ipcRenderer.on('activity', listener)
    return () => ipcRenderer.removeListener('activity', listener)
  },
  models: invoke('models'), setModel: invoke('set-model'),
  providers: request => ipcRenderer.send('providers', request),
  onProvider: callback => {
    const listener = (_, event) => callback(event)
    ipcRenderer.on('provider-event', listener)
    ipcRenderer.send('providers', { type: 'open' })
    return () => {
      ipcRenderer.removeListener('provider-event', listener)
      ipcRenderer.send('providers', { type: 'close' })
    }
  },
  snapshot: invoke('snapshot'), register: invoke('register'), create: invoke('create'),
  suggest: invoke('suggest'), attach: invoke('attach'), archive: invoke('archive'),
  reveal: invoke('reveal'), terminal: invoke('terminal'),
  input: (id, data) => ipcRenderer.send('input', id, data),
  close: id => ipcRenderer.send('close-terminal', id),
  listen: callback => {
    const listener = (_, id, data) => callback(id, data)
    ipcRenderer.on('output', listener)
    return () => ipcRenderer.removeListener('output', listener)
  }
})
