import { _electron as electron } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fixture } from './fixture.mjs'
import herdr from '../workbench-cli/herdr.cjs'
import palette from '../workbench/eventide-flat.json' with { type: 'json' }

const { env, dir, repo, wb } = fixture()
const screenshots = process.env.WORKBENCH_SCREENSHOTS
const testHerdr = !!process.env.WORKBENCH_TEST_HERDR
if (!testHerdr) env.WORKBENCH_HERDR = 'off'
const errors = []
let session
let app
try {
  wb('register', repo('checkout', 'billing refunds'))
  wb('register', repo('docs', 'documentation'))
  if (screenshots) mkdirSync(screenshots, { recursive: true })
  app = await electron.launch({ args: [resolve('workbench'), '--user-data-dir=' + join(dir, 'profile')], env })
  const page = await app.firstWindow()
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => errors.push(error.message))
  const snap = name => screenshots && page.screenshot({ path: join(screenshots, name + '.png') })
  const button = name => page.getByRole('button', { name, exact: true })
  await button('2 repositories').waitFor()
  const workspace = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--base').trim())
  assert.equal(workspace, palette.base)
  await snap('home')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(850, 600))
  await page.waitForFunction(() => innerWidth <= 850)
  await snap('small')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1280, 850))
  await button('Fix a bug').click()
  await page.getByRole('textbox').fill('Fix duplicate refunds in checkout')
  await button('Create work item').click()
  await button('Create worktree (1)').waitFor()
  await snap('plan')
  await button('Create worktree (1)').click()
  await page.getByText('Worktrees', { exact: true }).waitFor()
  const [item] = wb('list')
  assert.equal(item.trees.length, 1)
  await button('Open terminal').click()
  const screen = page.locator('.xterm-screen')
  if (testHerdr) {
    session = item.session
    await page.getByText('herdr · ' + session).waitFor()
    await page.waitForFunction(() => document.querySelector('.xterm-rows')?.textContent.includes('herdr') ||
      document.querySelector('.xterm-rows')?.textContent.includes('checkout'))
    console.log(execFileSync(herdr, ['--session', session, 'status', 'server'], { encoding: 'utf8', env }))
  } else {
    await page.getByLabel('Terminal target').selectOption(item.trees[0].id)
    await page.getByText('Local shell', { exact: true }).last().waitFor()
    await page.waitForFunction(() => document.querySelector('.xterm-rows')?.textContent.trim())
  }
  await screen.click()
  if (testHerdr) {
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector('.xterm-rows')?.textContent.includes('agent integrations'))
  }
  await page.keyboard.type('echo WORKBENCH_OK')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('.xterm-rows')?.textContent.split('WORKBENCH_OK').length >= 3)
  await snap('terminal')
  await button('Orchestrator').click()
  await button('Archive').click()
  await button('Restore').click()
  await button('Archive').waitFor()
  await button('New work item Ctrl N').click()
  await page.getByRole('textbox').waitFor()
  await button('Search Ctrl K').click()
  await page.getByRole('searchbox').fill('refunds')
  await page.getByRole('dialog').getByText(item.title).click()
  await button('Open terminal').waitFor()
  await button('Settings').click()
  await page.getByRole('dialog').getByText('Eventide Flat', { exact: true }).waitFor()
  await snap('settings')
  assert.deepEqual(errors, [])
} catch (error) {
  const page = app?.windows()[0]
  if (page) {
    console.log(errors, (await page.locator('body').innerText()).slice(0, 1600))
    if (screenshots) await page.screenshot({ path: join(screenshots, 'failure.png') })
  }
  throw error
} finally {
  await app?.close()
  if (session) {
    for (const command of ['stop', 'delete']) {
      try { execFileSync(herdr, ['session', command, session], { env, stdio: 'pipe', timeout: 5000 }) } catch {}
    }
  }
  await rm(dir, { recursive: true, force: true, maxRetries: 12 })
}
console.log('Desktop smoke test passed.')
