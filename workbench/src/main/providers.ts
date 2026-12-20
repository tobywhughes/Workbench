import { shell, type WebContents } from 'electron'
import { fork, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import type { ProviderRequest, ProviderWorkerEvent } from '../../../contracts.ts'
import { node, workers } from './runtime.ts'

// Keep browser destinations in the main process. Only Pi can supply a URL,
// and opening it requires a separate click in the active settings dialog.
type ProviderSession = { child: ChildProcess; url: string | null }
const providerSessions = new Map<WebContents, ProviderSession>()

export function closeProviders(sender: WebContents) {
  const session = providerSessions.get(sender)
  providerSessions.delete(sender)
  if (session?.child.connected) session.child.disconnect()
}

export function handleProviderRequest(
  sender: WebContents,
  request: ProviderRequest | { type: 'open' | 'close' },
) {
  if (request.type === 'close') return closeProviders(sender)
  if (request.type === 'open') {
    closeProviders(sender)
    const child = fork(join(workers, 'provider.ts'), [], {
      execPath: node,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    })
    const session: ProviderSession = { child, url: null }
    providerSessions.set(sender, session)
    const active = () => providerSessions.get(sender) === session && !sender.isDestroyed()
    const fail = () => {
      if (!active()) return
      closeProviders(sender)
      sender.send('provider-event', {
        type: 'error',
        message: 'Could not start Pi. Reopen Providers to retry.',
      })
    }
    child.once('error', fail)
    child.once('exit', fail)
    child.on('message', (event: ProviderWorkerEvent) => {
      if (!active()) return
      if (event.type === 'browser') {
        if (!URL.canParse(event.url) || new URL(event.url).protocol !== 'https:') return fail()
        session.url = event.url
        return sender.send('provider-event', {
          type: 'browser',
          host: new URL(event.url).host,
          code: event.code,
        })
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
      if (!sender.isDestroyed())
        sender.send('provider-event', { type: 'info', message: 'Could not open the browser.' })
    })
  } else if (['answer', 'change', 'cancel'].includes(request.type)) session.child.send(request)
}
