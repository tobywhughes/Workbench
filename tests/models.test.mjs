import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createServer } from 'node:http'
import { rm, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { fixture } from './fixture.mjs'

test('Pi provider settings drive durable discovery without exposing credentials or paths', async t => {
  const { wb, repo, dir, env } = fixture()
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 4 }))
  const calls = []
  let index = 0
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    calls.push({ body, auth: req.headers.authorization })
    const content = JSON.stringify([{ index, reason: 'Owns refund handling' }])
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const chunk = { id: 'test', model: 'rank', object: 'chat.completion.chunk',
      choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: 'stop' }] }
    res.end('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n')
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  const provider = 'workbench-test'
  const model = { provider, modelId: 'rank' }
  await writeFile(join(env.PI_CODING_AGENT_DIR, 'models.json'), JSON.stringify({
    providers: { [provider]: { baseUrl: 'http://127.0.0.1:' + server.address().port + '/v1',
      api: 'openai-completions', apiKey: 'fixture-key', models: [{ id: 'rank' }] } }
  }))
  const catalog = wb('models')
  assert.equal(catalog.model, null)
  assert.ok(catalog.models.some(m => m.provider === provider && m.modelId === 'rank'))
  assert.ok(!JSON.stringify(catalog).includes('fixture-key'))
  assert.deepEqual(wb('model', provider, 'rank').model, model)
  assert.deepEqual(wb('model').model, model)
  const source = wb('register', repo('billing', 'payments'))
  const item = wb('create', 'Reverse a transaction')
  const suggest = () => promisify(execFile)(process.execPath, [resolve('workbench-cli/bin.mjs'), 'suggest', item.id],
    { env, windowsHide: true, timeout: 30000 })
  await suggest()
  assert.equal(calls[0].auth, 'Bearer fixture-key')
  assert.match(calls[0].body, /Reverse a transaction/)
  assert.match(calls[0].body, /payments/)
  assert.ok(!calls[0].body.includes(source.id) && !calls[0].body.includes(basename(dir)))
  const saved = wb('show', item.id)
  assert.equal(saved.proposal[0].id, source.id)
  assert.equal(saved.proposal[0].reason, 'Owns refund handling')
  assert.deepEqual(saved.trees, [])
  index = 99
  await assert.rejects(suggest(), /invalid repository list/)
  assert.deepEqual(wb('show', item.id).proposal, saved.proposal)
  assert.equal(wb('model', 'local').model, null)
  assert.deepEqual(wb('suggest', item.id).proposal, [])
  assert.equal(calls.length, 2)
})
