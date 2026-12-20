import { test } from 'node:test'
import assert from 'node:assert/strict'
import { providerCatalog, changeProvider } from '../workbench-durable/providers.mjs'

function fixture() {
  const auth = { apiKey: { login() {} }, oauth: { login() {} } }
  return {
    getProviders: () => ['openai-codex', 'anthropic', 'env', 'custom'].map(id => ({
      id, name: id, auth, headers: { Authorization: 'private-header' },
      getModels() { assert.fail('The provider pane must not request models') }
    })),
    listCredentials: async () => [{ providerId: 'openai-codex', type: 'oauth', access: 'private-token' }],
    getProviderAuthStatus: id => id === 'custom' ? { configured: true, source: 'models_json_key' } : {},
    checkAuth: async id => id === 'env' ? { source: 'TEST_API_KEY', type: 'api_key', key: 'private-key' } : undefined,
    getError: () => 'private-diagnostic'
  }
}

test('provider pane lists auth metadata without querying models or forwarding secrets', async () => {
  const catalog = await providerCatalog(fixture())
  const byId = Object.fromEntries(catalog.providers.map(p => [p.id, p]))
  assert.equal(byId['openai-codex'].method, 'oauth')
  assert.equal(byId['openai-codex'].stored, true)
  assert.equal(byId.env.source, 'TEST_API_KEY')
  assert.equal(byId.custom.source, 'Pi · models.json')
  assert.deepEqual(byId.anthropic.methods, ['api_key'])
  assert.doesNotMatch(JSON.stringify(catalog), /private-/)
})

test('only Pi-managed credentials can be replaced or removed', async () => {
  const calls = []
  const runtime = { ...fixture(),
    login: async (id, method) => calls.push([id, method]),
    logout: async id => calls.push([id, 'logout'])
  }
  for (const id of ['env', 'custom', 'unknown']) {
    await assert.rejects(changeProvider(runtime, id, 'disconnect', {}))
    await assert.rejects(changeProvider(runtime, id, 'api_key', {}))
  }
  await assert.rejects(changeProvider(runtime, 'anthropic', 'oauth', {}))
  await changeProvider(runtime, 'anthropic', 'api_key', {})
  await changeProvider(runtime, 'openai-codex', 'disconnect', {})
  assert.deepEqual(calls, [['anthropic', 'api_key'], ['openai-codex', 'logout']])
})
