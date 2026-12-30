import { _electron as electron } from 'playwright-core'
import { join, resolve } from 'node:path'
import { rm } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fixture } from './fixture.ts'
import { renderProvider } from './render-provider.ts'

const { env, dir, wb } = fixture()
const { model, close, calls } = await renderProvider(env.PI_CODING_AGENT_DIR)
const screenshots = process.env.WORKBENCH_SCREENSHOTS
env.WORKBENCH_HERDR = 'off'
let app
try {
  const item = wb('create', 'Show monthly trends in a line graph.')
  const other = wb('create', 'Compare delivery routes')
  app = await electron.launch({
    args: [resolve('workbench'), '--user-data-dir=' + join(dir, 'profile')],
    env,
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(45000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const snap = async (name: string) => {
    await page.mouse.move(0, 0)
    await page.evaluate(async () => {
      await Promise.all(
        [...document.querySelectorAll<HTMLImageElement>('.renders img')].map((i) => i.decode()),
      )
    })
    if (screenshots) await page.screenshot({ path: join(screenshots, 'renders-' + name + '.png') })
  }
  const open = async (title: string) => {
    await page.locator('.item').filter({ hasText: title }).click()
    await button('Renders').click()
  }
  await open(item.title)
  const request = page.getByLabel('Render description')
  await request.waitFor()
  assert.equal(await request.inputValue(), item.description)
  assert.equal(calls.length, 0)
  assert.ok(await button('Prepare brief').isDisabled())
  await button('Choose a model in Settings').click()
  await page.getByRole('combobox', { name: 'Provider' }).selectOption(model.provider)
  await page.getByRole('combobox', { name: 'Render model' }).selectOption(model.modelId)
  await button('Save').click()
  await page.getByText('Saved for all work items').waitFor()
  assert.equal(wb('model').model, null)
  assert.deepEqual(wb('render-model').model, model)
  await snap('settings')
  const settings = page.getByRole('dialog')
  await settings.getByRole('button', { name: 'Orchestrator', exact: true }).click()
  await settings.getByText('Local matching enabled').waitFor()
  await settings.getByRole('button', { name: 'Renders', exact: true }).click()
  await settings.getByText('Saved for all work items').waitFor()
  assert.equal(
    await settings.getByRole('combobox', { name: 'Render model' }).inputValue(),
    model.modelId,
  )
  await button('Close').click()
  await page.getByText(model.provider + ' / ' + model.modelId).waitFor()
  await snap('brief')
  await button('Prepare brief').click()
  const chart = page.getByRole('radio', { name: 'Data visualization' })
  await chart.waitFor()
  assert.ok(await chart.isChecked())
  await snap('options')
  await page.getByLabel('Design notes').fill('Use monthly sample data.')
  await button('Generate 4 previews').click()
  await open(other.title)
  await request.waitFor()
  assert.equal(await request.inputValue(), other.description)
  await open(item.title)
  const tiles = page.locator('.render-grid button')
  await tiles.locator('img').last().waitFor()
  assert.equal(await tiles.count(), 4)
  const width = (await tiles.first().boundingBox())!.width
  const feedback = page.getByLabel('Feedback', { exact: true })
  await feedback.fill('Keep the markers and try a few different colors.')
  await button('Render options').click()
  assert.equal(await page.getByLabel('Design notes').inputValue(), 'Use monthly sample data.')
  await button('Previews').click()
  await snap('previews')
  await button('Generate next round').click()
  const rounds = page.locator('.render-history button')
  await rounds.nth(1).locator('img').last().waitFor()
  assert.equal((await tiles.first().boundingBox())!.width, width)
  await button('Full size').click()
  await button('Show Markers').click()
  await button('Close preview').click()
  await rounds.first().click()
  await tiles.nth(1).click()
  await feedback.fill('Start over')
  await button('Generate next round').click()
  await rounds.nth(2).locator('img').last().waitFor()
  await rounds.nth(1).click()
  await tiles.nth(1).click()
  await snap('history')
  await button('Review & approve').click()
  await page.getByLabel('Implementation notes').fill('Keep the markers visible at every width.')
  await snap('approval')
  await button('Approve render').click()
  await button('Copy context').waitFor()
  assert.equal(wb('context', item.id).approvedRender?.round, 2)
  assert.equal(wb('context', other.id).approvedRender, null)
  await snap('approved')
  // Exercise Copy context without replacing the user's clipboard.
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: async (value: string) => {
        document.body.dataset.copied = value
      },
    })
  })
  await button('Copy context').click()
  await button('Copied').waitFor()
  assert.deepEqual(
    JSON.parse(await page.evaluate(() => document.body.dataset.copied!)),
    wb('context', item.id),
  )
  await page.reload()
  await open(item.title)
  await button('View current approval').click()
  await button('Withdraw approval').click()
  await feedback.waitFor()
  assert.equal(wb('context', item.id).approvedRender, null)
  assert.equal(calls.length, 4)
  assert.deepEqual(errors, [])
  console.log('Desktop render flow passed')
} catch (e) {
  const page = app?.windows()[0]
  if (page) {
    console.log((await page.locator('body').innerText()).slice(0, 1600))
    if (screenshots) await page.screenshot({ path: join(screenshots, 'renders-failure.png') })
  }
  throw e
} finally {
  close()
  await app?.close()
  await rm(dir, { recursive: true, force: true, maxRetries: 10 })
}
