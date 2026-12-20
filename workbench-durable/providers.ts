import type { ModelRuntime } from '@earendil-works/pi-coding-agent'
import type { AuthInteraction } from '@earendil-works/pi-ai'
import type { AuthMethod } from '../contracts.ts'

type CatalogRuntime = Pick<
  ModelRuntime,
  'listCredentials' | 'getProviderAuthStatus' | 'checkAuth' | 'getError'
> & {
  getProviders(): readonly {
    id: string
    name: string
    auth: { oauth?: { login: unknown }; apiKey?: { login?: unknown } }
  }[]
}

// Only the fields in this projection can leave the Pi process. Provider objects
// can contain keys, request headers and arbitrary endpoint configuration.
export async function providerCatalog(runtime: CatalogRuntime, onlyId?: string) {
  const stored = new Map((await runtime.listCredentials()).map((c) => [c.providerId, c.type]))
  const targets = runtime.getProviders().filter((p) => onlyId === undefined || p.id === onlyId)
  const providers = await Promise.all(
    targets.map(async ({ id, name, auth }) => {
      const credential = stored.get(id)
      const config = runtime.getProviderAuthStatus(id)
      let source = null
      let method = credential
      if (credential) source = 'Pi'
      else if (config.configured) {
        source =
          config.source === 'environment' ? config.label || 'Environment' : 'Pi · models.json'
        method = 'api_key'
      } else {
        const check = await runtime.checkAuth(id)
        if (check) {
          source = check.source || 'Environment'
          method = check.type
        }
      }
      const methods: AuthMethod[] = []
      // Claude account sign-in belongs to Anthropic's own apps. Existing Pi
      // credentials remain visible, but new Anthropic connections use API keys.
      if (auth.oauth?.login && id !== 'anthropic') methods.push('oauth')
      if (auth.apiKey?.login) methods.push('api_key')
      return { id, name, methods, source, method, stored: !!credential }
    }),
  )
  return {
    providers: providers.sort((a, b) => a.name.localeCompare(b.name)),
    warning: runtime.getError()
      ? 'Some Pi providers could not be loaded. Check models.json.'
      : null,
  }
}

export async function changeProvider(
  runtime: CatalogRuntime & Pick<ModelRuntime, 'login' | 'logout'>,
  id: string,
  action: AuthMethod | 'disconnect',
  interaction: AuthInteraction,
) {
  if (typeof id !== 'string') throw Error('Invalid provider')
  const {
    providers: [provider],
  } = await providerCatalog(runtime, id)
  if (!provider || (provider.source && !provider.stored)) throw Error('Externally managed provider')
  if (action === 'disconnect' && provider.stored) {
    await runtime.logout(id, { signal: interaction.signal })
  } else if (action !== 'disconnect' && provider.methods.includes(action)) {
    await runtime.login(id, action, interaction)
  } else throw Error('Unsupported authentication method')
}
