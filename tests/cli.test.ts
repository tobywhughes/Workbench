import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { existsSync, rmSync } from 'node:fs'
import { fixture } from './fixture.ts'
import { matchRepositories } from '../workbench-durable/match.ts'

test('matching uses whole words and ranks name hits above keywords', () => {
  const catalog = [
    { id: 'a', name: 'ui', hints: 'billing' },
    { id: 'b', name: 'BillingAPI', hints: '' },
  ]
  assert.deepEqual(
    matchRepositories('Fix billing', catalog).map((m) => m.id),
    ['b', 'a'],
  )
  assert.deepEqual(matchRepositories('build new app', catalog), [])
})

test('work items, discovery, isolated worktrees and non-destructive archive', (t) => {
  const { dir, env, git, repo, wb } = fixture()
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  const path = repo('checkout service', 'orders refunds')
  const service = wb('register', path)
  const docs = wb('register', repo('docs', 'manuals'))
  assert.equal(wb('register', path).id, service.id)
  assert.equal(wb('repos').length, 2)
  assert.throws(() => wb('create', '  '))
  const item = wb('create', 'Fix duplicate refunds in checkout')
  const other = wb('create', 'Unrelated task')
  assert.notEqual(item.session, other.session)
  assert.deepEqual(wb('suggest', other.id).proposal, [])
  const plan = wb('suggest', item.id)
  assert.deepEqual(
    plan.proposal?.map((m) => m.id),
    [service.id],
  )
  assert.deepEqual(wb('suggest', item.id).proposal, plan.proposal)
  assert.ok(existsSync(join(env.WORKBENCH_HOME, 'flows', item.id, 'discovery.sqlite')))
  assert.deepEqual(plan.trees, [])
  assert.throws(() => wb('attach', item.id, service.id, 'bogus'))
  assert.equal(wb('show', item.id).trees.length, 0)
  const { trees } = wb('attach', item.id, service.id, docs.id)
  assert.equal(trees.length, 2)
  assert.deepEqual(wb('attach', item.id, service.id).trees, trees)
  assert.equal(git(trees[0].path, 'branch', '--show-current'), 'workbench/' + item.id)
  assert.equal(git(path, 'branch', '--show-current'), 'main')
  assert.notEqual(wb('attach', other.id, service.id).trees[0].path, trees[0].path)
  assert.equal(wb('archive', item.id).archived, true)
  assert.ok(existsSync(join(trees[0].path, 'package.json')))
  assert.equal(wb('restore', item.id).archived, false)
  assert.equal(wb('list').length, 2)
})
