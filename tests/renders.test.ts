import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { rm, writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { RenderAction, RenderState } from '../contracts.ts'
import { parseRenders } from '../workbench-durable/renders.ts'
import { fixture } from './fixture.ts'
import { previews, renderProvider } from './render-provider.ts'

test('drawing commands cannot inject markup, scripts or external resources', () => {
  const data = previews()
  data.options[0].draw.push([
    'text',
    20,
    50,
    24,
    400,
    '#fff',
    'start',
    '</text><script>unsafe()</script>',
  ])
  const result = parseRenders(JSON.stringify(data), 'generate')
  assert.ok('options' in result)
  assert.match(result.options[0].svg, /&lt;script&gt;/)
  for (const command of [
    ['image', 'https://example.com'],
    ['circle', 1, 1, 2, 'url(example)'],
    ['path', 'M2 2" onload="evil', 'none', '#fff', 2],
  ]) {
    data.options[0].draw.push(command)
    assert.throws(() => parseRenders(JSON.stringify(data), 'generate'), /Invalid preview/)
    data.options[0].draw.pop()
  }
})

test('model-driven render history and coordinator approval are isolated and durable', async (t) => {
  const { env, dir, wb } = fixture()
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 6 }))
  const { calls, model, close } = await renderProvider(env.PI_CODING_AGENT_DIR, (count) => {
    // Revert the preference while the final round is still at the provider.
    if (count === 4) wb('render-model', 'inherit')
  })
  t.after(() => {
    close()
  })
  const item = wb('create', 'Show trends')
  const other = wb('create', 'Another item')
  const run = async (
    action: RenderAction,
    revision: number,
    id = item.id,
  ): Promise<RenderState> => {
    const child = spawn(process.execPath, [resolve('workbench-cli/bin.ts'), 'render', id], {
      env,
      windowsHide: true,
    })
    let output = '',
      error = ''
    child.stdout.setEncoding('utf8').on('data', (data) => {
      output += data
    })
    child.stderr.setEncoding('utf8').on('data', (data) => {
      error += data
    })
    child.stdin.end(JSON.stringify({ ...action, revision }))
    const [code] = await once(child, 'close')
    if (code !== 0) throw Error(error)
    return JSON.parse(output)
  }
  assert.equal(wb('context', item.id).approvedRender, null)
  const discovery = { provider: model.provider, modelId: 'discovery' }
  wb('model', discovery.provider, discovery.modelId)
  assert.equal(wb('render-model').model, null)
  assert.deepEqual(wb('renders', item.id).model, discovery)
  assert.deepEqual(wb('render-model', model.provider, model.modelId).model, model)
  assert.deepEqual(wb('model').model, discovery)
  assert.deepEqual(wb('renders', item.id).model, model)
  const prepare: RenderAction = {
    type: 'prepare',
    request: item.description,
    reference: 'private reference',
    model,
  }
  await assert.rejects(run({ ...prepare, model: discovery }, 0), /render model changed/)
  const prepared = await run(prepare, 0)
  assert.equal(prepared.prepared?.question, 'Which time interval?')
  const brief = { ...prepared.prepared!, notes: 'Private design notes' }
  const first = await run({ type: 'generate', brief, model }, 1)
  const option = first.rounds[0].options[1].id
  const approve: RenderAction = { type: 'approve', option, notes: 'Use this exact label' }
  await assert.rejects(run(approve, 0, other.id), /Unknown render/)
  await run(approve, 2)
  const context = wb('context', item.id)
  assert.equal(context.approvedRender?.option, option)
  assert.equal(context.approvedRender?.notes, approve.notes)
  assert.doesNotMatch(
    JSON.stringify(context),
    /Private design|private reference|fixture-key|Markers/,
  )
  assert.match(await readFile(context.approvedRender!.path, 'utf8'), /Monthly trends/)
  await assert.rejects(run({ type: 'withdraw' }, 2), /history changed/)
  const second = await run({ type: 'iterate', option, feedback: 'Keep the layout', model }, 3)
  assert.equal(second.rounds[1].parent, option)
  assert.match(calls[2], /<svg/)
  const third = await run({ type: 'iterate', option, feedback: 'Start over', model }, 4)
  assert.equal(third.rounds[2].parent, null)
  assert.deepEqual(wb('context', item.id), context)
  assert.equal(calls.length, 4)
  assert.ok(calls.every((body) => JSON.parse(body).model === model.modelId))
  assert.equal(wb('render-model').model, null)
  assert.deepEqual(third.model, discovery)
  assert.deepEqual(third.rounds[2].model, model)
  assert.deepEqual(wb('renders', item.id).model, discovery)
  assert.deepEqual(wb('renders', item.id).rounds[0].model, model)
  assert.ok(calls.every((c) => !c.includes('Use this exact label') && !c.includes('Another item')))
  assert.equal(wb('context', other.id).approvedRender, null)
  wb('archive', item.id)
  await assert.rejects(run({ type: 'withdraw' }, 5), /Restore/)
  assert.equal(wb('renders', item.id).rounds.length, 3)
  wb('restore', item.id)
  await run({ ...approve, option: second.rounds[1].options[0].id }, 5)
  const replacement = wb('context', item.id).approvedRender!
  assert.equal(replacement.round, 2)
  await writeFile(replacement.path, 'modified')
  assert.throws(() => wb('context', item.id), /Missing or changed/)
  assert.equal(wb('render-images', item.id, '2')[replacement.option], null)
  await run({ type: 'withdraw' }, 6)
  assert.equal(wb('context', item.id).approvedRender, null)
})
