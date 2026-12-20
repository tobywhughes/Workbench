import { _electron as electron } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { resolve, join, relative } from 'node:path'
import { mkdirSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fixture } from './fixture.ts'
import { executable } from '../workbench-cli/herdr.ts'
import type { HerdrSnapshot } from '../workbench-cli/session.ts'
import type { Item } from '../contracts.ts'
import palette from '../workbench/eventide-flat.json' with { type: 'json' }

const { env, dir, repo, wb } = fixture()
const herdr = executable(resolve('workbench-cli')) ?? 'herdr'
env.OPENAI_API_KEY = 'example-env-key'
delete env.ANTHROPIC_API_KEY
delete env.ANTHROPIC_AUTH_TOKEN
delete env.ANTHROPIC_OAUTH_TOKEN
const screenshots = process.env.WORKBENCH_SCREENSHOTS
const testHerdr = !!process.env.WORKBENCH_TEST_HERDR
if (!testHerdr) env.WORKBENCH_HERDR = 'off'
const errors: string[] = []
let session: string | undefined
let app
const reply = Promise.withResolvers<void>()
const server = createServer(async (request, response) => {
  request.resume()
  await reply.promise
  const content = JSON.stringify({
    title: 'Refund retries',
    summary: 'Only the checkout service processes refunds.',
    matches: [{ index: 0, reason: 'Handles billing and refunds' }],
  })
  const chunk = {
    id: 'test',
    model: 'rank',
    object: 'chat.completion.chunk',
    choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: 'stop' }],
  }
  response.writeHead(200, { 'Content-Type': 'text/event-stream' })
  response.end('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n')
})

function checkSpaces(item: Item) {
  const { workspaces, panes }: HerdrSnapshot = JSON.parse(
    execFileSync(herdr, ['--session', item.session, 'api', 'snapshot'], {
      env,
      encoding: 'utf8',
      timeout: 5000,
    }),
  ).result.snapshot
  const expected = [
    { name: 'coordinator', path: join(env.WORKBENCH_HOME, 'worktrees', item.id) },
    ...item.trees,
  ]
  assert.equal(workspaces.length, expected.length)
  assert.equal(panes.length, expected.length)
  for (const { name, path } of expected) {
    const space = workspaces.find((w) => w.label === name)
    assert.ok(
      space &&
        panes.some(
          (p) => p.workspace_id === space.workspace_id && p.cwd && relative(p.cwd, path) === '',
        ),
      name + ' at ' + path,
    )
  }
  return workspaces.map((w) => ({
    ...w,
    terminal_id: panes.find((p) => p.workspace_id === w.workspace_id)?.terminal_id,
  }))
}

try {
  wb('register', repo('checkout', 'billing refunds'))
  wb('register', repo('docs', 'documentation'))
  if (screenshots) mkdirSync(screenshots, { recursive: true })
  app = await electron.launch({
    args: [resolve('workbench'), '--user-data-dir=' + join(dir, 'profile')],
    env,
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(12000)
  page.on('pageerror', (error) => errors.push(error.message))
  const snap = (name: string) =>
    screenshots && page.screenshot({ path: join(screenshots, name + '.png') })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('2 repositories').waitFor()
  const workspace = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--base').trim(),
  )
  assert.equal(workspace, palette.base)
  await snap('home')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(850, 600))
  await page.waitForFunction(() => innerWidth <= 850)
  await snap('small')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1280, 850))
  await button('Fix a bug').click()
  await page.getByRole('textbox').fill('Fix duplicate refunds in checkout')
  await button('Create work item').click()
  await button('Create worktree').waitFor()
  const log = page.getByRole('log', { name: 'Orchestrator output' })
  await log.getByText('Saved proposal · 1 match').waitFor()
  assert.equal(await log.getByText('Local keyword matching').count(), 1)
  const toggle = page.getByRole('button', { name: /^Activity log/ })
  await toggle.click()
  assert.ok(await log.isHidden())
  await toggle.click()
  assert.ok(await log.isVisible())
  assert.equal(await page.getByRole('checkbox').count(), 1)
  assert.ok(await page.getByRole('checkbox').isChecked())
  await button('Show all repositories (2)').click()
  assert.equal(await page.getByRole('checkbox').count(), 2)
  await button('Hide unselected repositories').click()
  await button('Find matches').waitFor()
  await snap('plan')
  if (testHerdr) {
    const [empty] = wb('list')
    session = empty.session
    await button('Terminal').click()
    await page.getByText('herdr · ' + session).waitFor()
    assert.ok(checkSpaces(empty)[0].focused)
    await button('Orchestrator').click()
  }
  await button('Create worktree').click()
  await page.getByText('Worktrees', { exact: true }).waitFor()
  await log.getByText(/checkout · Attached/).waitFor()
  const [item] = wb('list')
  assert.equal(item.trees.length, 1)
  await button('Terminal').click()
  const screen = page.locator('.xterm-screen')
  if (testHerdr) {
    await page.getByText('herdr · ' + session).waitFor()
    await page.waitForFunction(() =>
      document.querySelector('.xterm-rows')?.textContent.includes('checkout'),
    )
    assert.equal(checkSpaces(item).find((p) => p.focused)?.label, 'coordinator')
  } else {
    await page.getByLabel('Terminal target').selectOption(item.trees[0].id)
    await page.locator('.console .tools').filter({ hasText: 'Local shell' }).waitFor()
    assert.equal(await page.locator('aside').getByText('Local shell').count(), 0)
    await page.waitForFunction(() => document.querySelector('.xterm-rows')?.textContent.trim())
  }
  await screen.click()
  if (testHerdr) {
    await page.keyboard.press('Escape')
    await page.waitForFunction(
      () => !document.querySelector('.xterm-rows')?.textContent.includes('agent integrations'),
    )
  }
  await page.keyboard.type('echo WORKBENCH_OK')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.xterm-rows > div')].some(
      (row) => row.textContent.split('│').at(-1)?.trim() === 'WORKBENCH_OK',
    ),
  )
  await snap('terminal')
  await button('Orchestrator').click()
  await button('Show all repositories (1)').click()
  await page.getByRole('checkbox').check()
  await button('Create worktree').click()
  await page.getByTitle('Open folder').nth(1).waitFor()
  assert.equal(await button('Find matches').count(), 0)
  await snap('worktrees')
  if (testHerdr) {
    const updated = wb('show', item.id)
    assert.equal(updated.trees.length, 2)
    const ids = () =>
      checkSpaces(updated)
        .map((p) => p.terminal_id)
        .sort((a, b) => (a ?? '').localeCompare(b ?? ''))
    const before = ids()
    assert.equal(wb('prepare-session', item.id).cwd, updated.directory)
    await button('Terminal').click()
    await page.getByTitle('Reconnect terminal').click()
    await page.waitForFunction(() =>
      document.querySelector('.xterm-rows')?.textContent.includes('docs'),
    )
    assert.deepEqual(ids(), before)
    await snap('reconnected')
    await button('Orchestrator').click()
  }
  await button('Archive').click()
  await button('Restore').click()
  await button('Archive').waitFor()
  await button('New work item Ctrl N').click()
  await page.getByRole('textbox').waitFor()
  await button('Search Ctrl K').click()
  await page.getByRole('searchbox').waitFor()
  await page.mouse.click(10, 300)
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  await button('Search Ctrl K').click()
  await page.getByRole('searchbox').fill('refunds')
  await page.getByRole('dialog').getByText(item.title).click()
  await page.getByRole('heading', { name: item.title, exact: true }).waitFor()
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  await writeFile(
    join(env.PI_CODING_AGENT_DIR, 'models.json'),
    JSON.stringify({
      providers: {
        'test-provider': {
          baseUrl: 'http://127.0.0.1:' + address.port + '/v1',
          api: 'openai-completions',
          apiKey: 'test',
          models: [{ id: 'rank', name: 'Repository ranker' }],
        },
      },
    }),
  )
  await button('Settings').click()
  const settings = page.getByRole('dialog')
  const tab = (name: string) => settings.getByRole('button', { name, exact: true })
  const search = settings.getByRole('searchbox')
  await tab('OpenAI').click()
  await settings.getByText('OPENAI_API_KEY', { exact: true }).waitFor()
  assert.equal(await tab('Disconnect').count(), 0)
  await tab('test-provider').click()
  await settings.getByText('Pi · models.json', { exact: true }).waitFor()
  await tab('Add provider').click()
  await search.fill('codex')
  await tab('OpenAI Codex').click()
  await tab('Sign in').click()
  await tab('Browser login (default)').click()
  await tab('Open auth.openai.com').waitFor()
  await tab('Cancel').click()
  await tab('Choose another provider').click()
  await search.fill('anthropic')
  await tab('Anthropic').click()
  await tab('Use API key').click()
  const key = settings.locator('input[type=password]')
  await key.fill('example-key')
  await snap('add-provider')
  await tab('Save in Pi').click()
  await settings.getByText('Managed by Pi').waitFor()
  const auth = async () =>
    JSON.parse(await readFile(join(env.PI_CODING_AGENT_DIR, 'auth.json'), 'utf8'))
  assert.equal((await auth()).anthropic.key, 'example-key')
  await snap('providers')
  await tab('Orchestrator').click()
  await settings.getByRole('combobox', { name: 'Provider' }).selectOption('anthropic')
  await settings.getByRole('combobox', { name: 'Orchestrator model' }).waitFor()
  await tab('Providers').click()
  await tab('Anthropic').click()
  await tab('Update key').click()
  await key.fill('replacement-key')
  await tab('Save in Pi').click()
  await tab('Update key').waitFor()
  assert.equal((await auth()).anthropic.key, 'replacement-key')
  await tab('Disconnect').click()
  await tab('Remove from Pi').click()
  await tab('Anthropic').waitFor({ state: 'detached' })
  assert.equal((await auth()).anthropic, undefined)
  await tab('General').click()
  await settings.getByText('Eventide Flat', { exact: true }).waitFor()
  await tab('Orchestrator').click()
  const provider = page.getByRole('combobox', { name: 'Provider' })
  const picker = page.getByRole('combobox', { name: 'Orchestrator model' })
  await provider.selectOption('test-provider')
  await picker.selectOption('rank')
  await button('Save').click()
  await page.getByText('Saved for all work items').waitFor()
  await button('Close').click()
  await button('New work item Ctrl N').click()
  await page.getByRole('textbox').fill('Prevent duplicate refunds when a payment is retried.')
  await button('Create work item').click()
  await log.getByText('Selecting repositories and drafting a title').waitFor()
  assert.equal(await log.getByText('Local keyword matching').count(), 0)
  reply.resolve()
  await log.getByText('Only the checkout service processes refunds.').waitFor()
  await page.getByRole('heading', { name: 'Refund retries' }).waitFor()
  await log.getByText('Saved proposal · 1 match').waitFor()
  await log.getByText(/Handles billing and refunds/).waitFor()
  await snap('model-activity')
  await button('Settings').click()
  await tab('Orchestrator').click()
  await picker.waitFor()
  assert.equal(await picker.inputValue(), 'rank')
  await snap('settings')
  await provider.selectOption('')
  await button('Save').click()
  await page.getByText('Local matching enabled').waitFor()
  assert.equal(wb('model').model, null)
  assert.deepEqual(errors, [])
} catch (error) {
  const page = app?.windows()[0]
  if (page) {
    console.log(errors, (await page.locator('body').innerText()).slice(0, 1600))
    if (screenshots) await page.screenshot({ path: join(screenshots, 'failure.png') })
  }
  throw error
} finally {
  reply.resolve()
  server.close()
  if (session) {
    for (const command of ['stop', 'delete']) {
      try {
        execFileSync(herdr, ['session', command, session], { env, stdio: 'pipe', timeout: 5000 })
      } catch {}
    }
  }
  await app?.close()
  await rm(dir, { recursive: true, force: true, maxRetries: 12 })
}
console.log('Desktop smoke test passed.')
