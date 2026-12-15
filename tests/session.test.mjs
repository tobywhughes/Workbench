import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { ensurePanes } from '../workbench-cli/session.mjs'

const directory = resolve('worktrees', 'wb-test')
const trees = ['api service', 'docs', 'ui'].map(name => ({ name, path: join(directory, name + '-abc123') }))
const item = { directory, session: 'wb-test', trees }

function layout() {
  const panes = []
  const run = (type, action, ...args) => {
    const option = key => args[args.indexOf(key) + 1]
    if (action === 'rename') {
      const pane = panes.find(p => p.pane_id === args[0])
      pane.label = args[1]
      return { pane }
    }
    const pane = { pane_id: String(panes.length), tab_id: 't1', cwd: option('--cwd') }
    if (type === 'workspace' && action === 'create') {
      panes.push(pane)
      return { root_pane: pane }
    }
    assert.equal(action, 'split')
    panes.push({ ...pane, parent: args[0], direction: option('--direction'), focus: args.at(-1) })
    return { pane }
  }
  return { panes, run }
}

test('a new session keeps the coordinator focused and stacks checkout panes beside it', () => {
  const { panes, run } = layout()
  ensurePanes(item, [], run)
  assert.deepEqual(panes.map(p => [p.label, p.cwd]), [
    ['coordinator', directory], ...trees.map(t => [t.name, t.path])
  ])
  assert.deepEqual(panes.slice(1).map(p => [p.parent, p.direction, p.focus]), [
    ['0', 'right', '--no-focus'], ['1', 'down', '--no-focus'], ['2', 'down', '--no-focus']
  ])
  panes[0].cwd = panes[1].cwd = resolve('another directory')
  ensurePanes(item, panes, () => assert.fail('reopening should reuse the running shells'))
})

test('an existing unnamed checkout is reused and unrelated panes are left alone', () => {
  const { panes, run } = layout()
  panes.push({ pane_id: '0', tab_id: 't1', cwd: trees[0].path },
    { pane_id: '1', tab_id: 't2', cwd: trees[1].path, label: 'scratch' })
  ensurePanes(item, [...panes], run)
  assert.deepEqual(panes.map(p => p.label), ['api service', 'scratch', 'coordinator', 'docs', 'ui'])
  assert.equal(panes[2].focus, '--focus')
})

test('same-name checkouts are matched by path when restoring a closed pane', () => {
  const { panes, run } = layout()
  const pair = [trees[1], { name: 'docs', path: join(directory, 'docs-def456') }]
  panes.push({ pane_id: '0', tab_id: 't1', cwd: directory, label: 'coordinator' },
    { pane_id: '1', tab_id: 't1', cwd: pair[1].path, label: 'docs' })
  ensurePanes({ ...item, trees: pair }, [...panes], run)
  assert.deepEqual(panes.map(p => p.cwd), [directory, pair[1].path, pair[0].path])
})
