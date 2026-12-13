const { contextBridge, ipcRenderer } = require('electron')
const invoke = channel => (...args) => ipcRenderer.invoke(channel, ...args)
contextBridge.exposeInMainWorld('workbench', {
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
