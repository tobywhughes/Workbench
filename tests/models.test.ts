import type { Search, Evidence } from '../workbench-durable/models.ts'
import type { Repo } from '../contracts.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createServer } from 'node:http'
import { rm, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { fixture } from './fixture.ts'
import { rankWithModel } from '../workbench-durable/models.ts'

test('generate a title with an empty catalog and reject invalid investigation requests', async () => {
  const selected = { provider: 'test', modelId: 'rank' }
  let reply: { title: string; matches: never[] } | Search = { title: 'Contact page', matches: [] }
  const runtime = {
    getAvailableSnapshot: () => [{ provider: 'test', id: 'rank' }],
    completeSimple: async () => ({
      stopReason: 'stop',
      content: [{ type: 'text', text: JSON.stringify(reply) }],
    }),
  }
  const rank = (repos: Repo[], evidence?: Evidence[]) =>
    rankWithModel(runtime, selected, 'Please change our contact page', repos, evidence)
  assert.deepEqual(await rank([]), reply)
  reply.title = 'Update the contact page layout'
  assert.deepEqual(await rank([]), { title: 'Update contact page', matches: [] })
  reply = { inspect: [0], terms: ['contact'] }
  await assert.rejects(rank([]), /final selection is required/)
  await assert.rejects(
    rank([{ id: 'site', name: 'site', path: '.', hints: '' }], [{ index: 0, terms: ['contact'] }]),
    /final selection is required/,
  )
})

test('single-repo discovery separates Codex commentary and retries an invalid index once', async () => {
  const prompts: string[] = []
  const activity: { kind: string; message: string }[] = []
  const runtime = {
    getAvailableSnapshot: () => [{ provider: 'test', id: 'rank' }],
    completeSimple: async (_: unknown, { systemPrompt }: { systemPrompt: string }) => {
      prompts.push(systemPrompt)
      return {
        stopReason: 'stop',
        content: [
          {
            type: 'text',
            text: 'Checking the website.',
            textSignature: '{"v":1,"id":"a","phase":"commentary"}',
          },
          {
            type: 'text',
            textSignature: '{"v":1,"id":"b","phase":"final_answer"}',
            text: JSON.stringify({
              title: 'Website chat',
              matches: [{ index: prompts.length === 1 ? 1 : 0, reason: 'Website frontend' }],
            }),
          },
        ],
      }
    },
  }
  const result = await rankWithModel(
    runtime,
    { provider: 'test', modelId: 'rank' },
    'Add chat to the Assensio website',
    [{ name: 'assensio-website', id: 'site', hints: '' }],
    undefined,
    (kind, message) => activity.push({ kind, message }),
  )
  assert.equal(prompts.length, 2)
  assert.match(prompts[0], /only valid repository index is the number 0/)
  assert.match(prompts[1], /invalid repository index/)
  assert.equal(activity.length, 1)
  assert.match(activity[0].message, /invalid repository index/)
  assert.ok('matches' in result)
  assert.equal(result.matches[0].id, 'site')
  assert.equal(result.title, 'Website chat')
})

test('Pi provider settings drive durable discovery without exposing credentials or paths', async (t) => {
  const { wb, repo, dir, env } = fixture()
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 4 }))
  const calls: { body: string; auth?: string }[] = []
  let index = 0
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    calls.push({ body, auth: req.headers.authorization })
    const content = JSON.stringify(
      calls.length === 1
        ? { inspect: [0], terms: ['refund'] }
        : {
            title: 'Reverse the payment',
            summary: 'The billing package supports refunds.',
            matches: [{ index, reason: 'Owns refund handling' }],
          },
    )
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const chunk = {
      id: 'test',
      model: 'rank',
      object: 'chat.completion.chunk',
      choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: 'stop' }],
    }
    res.end('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n')
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  t.after(() => server.close())
  const provider = 'workbench-test'
  const model = { provider, modelId: 'rank' }
  await writeFile(
    join(env.PI_CODING_AGENT_DIR, 'models.json'),
    JSON.stringify({
      providers: {
        [provider]: {
          baseUrl: 'http://127.0.0.1:' + address.port + '/v1',
          api: 'openai-completions',
          apiKey: 'fixture-key',
          models: [{ id: 'rank' }],
        },
      },
    }),
  )
  const catalog = wb('models')
  assert.equal(catalog.model, null)
  assert.ok(catalog.models.some((m) => m.provider === provider && m.modelId === 'rank'))
  assert.ok(!JSON.stringify(catalog).includes('fixture-key'))
  assert.deepEqual(wb('model', provider, 'rank').model, model)
  assert.deepEqual(wb('model').model, model)
  const source = wb('register', repo('billing', 'private refund implementation'), 'payments')
  const item = wb('create', 'Reverse a transaction')
  const suggest = () =>
    promisify(execFile)(process.execPath, [resolve('workbench-cli/bin.ts'), 'suggest', item.id], {
      env,
      windowsHide: true,
      timeout: 30000,
    })
  await suggest()
  const followup = JSON.parse(calls[1].body).messages.find(
    (m: { role: string }) => m.role === 'user',
  )
  assert.deepEqual(JSON.parse(followup.content).evidence[0].contentMatches, ['package.json'])
  assert.doesNotMatch(calls[1].body, /private refund implementation/)
  assert.equal(calls[0].auth, 'Bearer fixture-key')
  assert.match(calls[0].body, /Reverse a transaction/)
  assert.match(calls[0].body, /payments/)
  assert.ok(!calls[0].body.includes(source.id) && !calls[0].body.includes(basename(dir)))
  const saved = wb('show', item.id)
  assert.equal(saved.title, 'Reverse the payment')
  assert.equal(saved.description, item.description)
  assert.equal(wb('list')[0].title, saved.title)
  assert.equal(saved.proposal?.[0].id, source.id)
  assert.equal(saved.proposal?.[0].reason, 'Owns refund handling')
  assert.deepEqual(saved.trees, [])
  const history = wb('activity', item.id)
  assert.deepEqual(
    history.map((row) => row.kind),
    ['start', 'catalog', 'model', 'search', 'files', 'model', 'title', 'summary', 'match', 'done'],
  )
  assert.match(history.find((row) => row.kind === 'files')!.message, /package.json/)
  assert.match(history.find((row) => row.kind === 'summary')!.message, /supports refunds/)
  assert.match(history.find((row) => row.kind === 'match')!.message, /Owns refund handling/)
  assert.doesNotMatch(
    JSON.stringify(history),
    /private refund implementation|fixture-key|Reverse a transaction/,
  )
  assert.deepEqual(wb('activity', wb('create', 'Another task').id), [])
  index = 99
  await assert.rejects(suggest(), /after retry.*invalid repository index/)
  assert.equal(wb('activity', item.id).at(-1)?.kind, 'error')
  assert.deepEqual(wb('show', item.id).proposal, saved.proposal)
  assert.equal(wb('model', 'local').model, null)
  assert.deepEqual(wb('suggest', item.id).proposal, [])
  assert.equal(calls.length, 4)
})
