import type { AuthEvent, AuthPrompt } from '@earendil-works/pi-ai'
import type { AuthMethod, ProviderRequest, ProviderWorkerEvent } from '../../../contracts.ts'
import { piRuntime } from '../../../workbench-durable/models.ts'
import { changeProvider, providerCatalog } from '../../../workbench-durable/providers.ts'

// One short-lived Node process per open Providers tab. Pi owns the credential
// store and any OAuth callback server. Never put credentials in argv or logs.
const send = (data: ProviderWorkerEvent) => {
  if (process.connected) process.send?.(data)
}
let runtime: Awaited<ReturnType<typeof piRuntime>>
let operation: AbortController | undefined
let pending: { token: number; answer(value: string): void } | undefined
let sequence = 0

async function refresh() {
  runtime = await piRuntime({ refreshOnCreate: false })
  send({ type: 'catalog', ...(await providerCatalog(runtime)) })
}

function prompt(request: AuthPrompt) {
  const { type, message, signal } = request
  const options = type === 'select' ? request.options : undefined
  const placeholder = type === 'select' ? undefined : request.placeholder
  if (!operation) throw Error('No active login')
  const token = ++sequence
  const cancel = AbortSignal.any([operation.signal, ...(signal ? [signal] : [])])
  return new Promise<string>((resolve, reject) => {
    cancel.throwIfAborted()
    const abort = () => reject(cancel.reason)
    cancel.addEventListener('abort', abort, { once: true })
    pending = {
      token,
      answer(value) {
        if (options && !options.some((o) => o.id === value)) return
        cancel.removeEventListener('abort', abort)
        if (type === 'secret' && value.trim().startsWith('!'))
          reject(Error('Expected a literal secret'))
        else resolve(value.trim())
      },
    }
    send({
      type: 'prompt',
      token,
      input: type,
      message,
      placeholder,
      options: options?.map(({ id, label }) => ({ id, label })),
    })
  }).finally(() => {
    if (pending?.token === token) pending = undefined
  })
}

function notify(event: AuthEvent) {
  if (event.type === 'auth_url' || event.type === 'device_code') {
    send(
      event.type === 'auth_url'
        ? { type: 'browser', url: event.url }
        : { type: 'browser', url: event.verificationUri, code: event.userCode },
    )
  } else if (event.type === 'info' || event.type === 'progress') {
    send({ type: 'info', message: event.message })
  }
}

async function change(id: string, action: AuthMethod | 'disconnect') {
  if (operation || !runtime) return
  operation = new AbortController()
  try {
    await changeProvider(runtime, id, action, { prompt, notify, signal: operation.signal })
    await refresh()
  } catch {
    if (operation.signal.aborted) send({ type: 'cancelled' })
    else
      send({
        type: 'error',
        message: 'Pi could not update this provider. Check your credentials and try again.',
      })
  } finally {
    operation = undefined
  }
}

process.on('message', (event: ProviderRequest) => {
  if (event.type === 'change') void change(event.id, event.action)
  if (
    event.type === 'answer' &&
    pending &&
    event.token === pending.token &&
    typeof event.value === 'string'
  ) {
    pending.answer(event.value)
  }
  if (event.type === 'cancel') operation?.abort()
})
process.on('disconnect', () => {
  operation?.abort()
})
refresh().catch(() =>
  send({ type: 'error', message: 'Could not read Pi providers. Check your Pi configuration.' }),
)
