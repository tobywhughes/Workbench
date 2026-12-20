import { test } from 'node:test'
import assert from 'node:assert/strict'
import { providerCatalog, changeProvider } from '../workbench-durable/providers.ts'

function fixture() {
  const auth = { apiKey: { login() {} }, oauth: { login() {} } }
  return {
    getProviders: () =>
      ['openai-codex', 'anthropic', 'env', 'custom'].map((id) => ({
        id,
        name: id,
        auth,
        headers: { Authorization: 'private-header' },
        getModels() {
          assert.fail('The provider pane must not request models')
        },
      })),
    listCredentials: async () => [
      { providerId: 'openai-codex', type: 'oauth' as const, access: 'private-token' },
    ],
    getProviderAuthStatus: (id: string) =>
      id === 'custom'
        ? { configured: true, source: 'models_json_key' as const }
        : { configured: false },
    checkAuth: async (id: string) =>
      id === 'env'
        ? { source: 'TEST_API_KEY', type: 'api_key' as const, key: 'private-key' }
        : undefined,
    getError: () => 'private-diagnostic',
  }
}

test('provider pane lists auth metadata without querying models or forwarding secrets', async () => {
  const catalog = await providerCatalog(fixture())
  const byId = Object.fromEntries(catalog.providers.map((p) => [p.id, p]))
  assert.equal(byId['openai-codex'].method, 'oauth')
  assert.equal(byId['openai-codex'].stored, true)
  assert.equal(byId.env.source, 'TEST_API_KEY')
  assert.equal(byId.custom.source, 'Pi · models.json')
  assert.deepEqual(byId.anthropic.methods, ['api_key'])
  assert.doesNotMatch(JSON.stringify(catalog), /private-/)
})

test('only Pi-managed credentials can be replaced or removed', async () => {
  const calls: string[][] = []
  const interaction = { prompt: async () => 'test', notify() {} }
  const runtime = {
    ...fixture(),
    login: async (id: string, method: string) => {
      calls.push([id, method])
      return { type: 'api_key' as const, key: 'test' }
    },
    logout: async (id: string) => {
      calls.push([id, 'logout'])
    },
  }
  for (const id of ['env', 'custom', 'unknown']) {
    await assert.rejects(changeProvider(runtime, id, 'disconnect', interaction))
    await assert.rejects(changeProvider(runtime, id, 'api_key', interaction))
  }
  await assert.rejects(changeProvider(runtime, 'anthropic', 'oauth', interaction))
  await changeProvider(runtime, 'anthropic', 'api_key', interaction)
  await changeProvider(runtime, 'openai-codex', 'disconnect', interaction)
  assert.deepEqual(calls, [
    ['anthropic', 'api_key'],
    ['openai-codex', 'logout'],
  ])
})
