import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join, resolve } from 'node:path'
import { ensureSpaces } from '../workbench-cli/session.ts'

const directory = resolve('worktrees', 'wb-test')
const trees = ['api service', 'docs', 'ui'].map((name) => ({
  name,
  path: join(directory, name + '-abc123'),
}))
const item = { directory, session: 'wb-test', trees }

test('a fresh session focuses coordinator and creates a space at each checkout', () => {
  const calls: string[][] = []
  ensureSpaces(item, { workspaces: [], panes: [] }, (...args) => calls.push(args))
  assert.deepEqual(calls, [
    ['workspace', 'create', '--cwd', directory, '--label', 'coordinator', '--focus'],
    ...trees.map((t) => ['workspace', 'create', '--cwd', t.path, '--label', t.name, '--no-focus']),
  ])
})

test('reuse spaces after cd and restore only the missing same-name checkout', () => {
  const pair = [trees[1], { name: 'docs', path: join(directory, 'docs-def456') }]
  const calls: string[][] = []
  ensureSpaces(
    { ...item, trees: pair },
    {
      workspaces: [
        { workspace_id: 'a', label: 'coordinator' },
        { workspace_id: 'b', label: 'docs' },
      ],
      panes: [
        { workspace_id: 'a', cwd: resolve('elsewhere') },
        { workspace_id: 'b', cwd: pair[1].path },
      ],
    },
    (...args) => calls.push(args),
  )
  assert.deepEqual(calls, [
    ['workspace', 'create', '--cwd', pair[0].path, '--label', 'docs', '--no-focus'],
  ])
})

test('move old checkout panes into spaces without replacing shells or moving custom panes', () => {
  const old = { workspace_id: 'a', tab_id: 'a:1' }
  const calls: string[][] = []
  ensureSpaces(
    { ...item, trees: [trees[1]] },
    {
      workspaces: [{ workspace_id: 'a', label: item.session }],
      panes: [
        { ...old, pane_id: '1', label: 'coordinator', cwd: directory },
        { ...old, pane_id: '2', label: 'docs', cwd: trees[1].path },
        { ...old, pane_id: '3', label: 'scratch' },
      ],
    },
    (...args) => {
      calls.push(args)
      if (args[0] === 'api')
        return {
          snapshot: {
            workspaces: [
              { workspace_id: 'a', label: 'coordinator' },
              { workspace_id: 'b', label: 'docs' },
            ],
            panes: [],
          },
        }
    },
  )
  assert.deepEqual(calls, [
    ['pane', 'move', '2', '--new-workspace', '--label', 'docs', '--no-focus'],
    ['workspace', 'rename', 'a', 'coordinator'],
    ['api', 'snapshot'],
  ])
})
