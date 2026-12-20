import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fixture } from './fixture.ts'

test('an interrupted save resumes with the checkpointed catalog', async (t) => {
  const { dir, env, wb, repo } = fixture()
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }))
  const source = repo('service', 'refunds')
  const registered = wb('register', source)
  const item = wb('create', 'Investigate refunds')
  const proxy = join(dir, 'pause-before-write.ts')
  const marker = join(dir, 'saving')
  writeFileSync(
    proxy,
    `
    import { writeFileSync, existsSync } from 'node:fs'
    import { setTimeout as delay } from 'node:timers/promises'
    if (process.argv[2] === 'propose') {
      writeFileSync(process.env.MARKER, 'ready')
      for (let i = 0; i < 100 && !existsSync(process.env.RELEASE); i++) await delay(50)
    } else {
      await import(${JSON.stringify(new URL('../workbench-cli/bin.ts', import.meta.url).href)})
    }
  `,
  )
  const release = join(dir, 'release')
  const runner = spawn(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
    import { suggest } from 'workbench-durable'
    await suggest({ home: process.env.WORKBENCH_HOME, id: process.env.ITEM, cli: process.env.PROXY })
  `,
    ],
    {
      env: { ...env, ITEM: item.id, PROXY: proxy, MARKER: marker, RELEASE: release },
      windowsHide: true,
    },
  )
  const exited = once(runner, 'exit')
  try {
    for (let i = 0; i < 150 && !existsSync(marker) && runner.exitCode === null; i++) await delay(50)
    assert.ok(existsSync(marker), 'flow did not reach the save checkpoint')
  } finally {
    runner.kill()
    await exited
    writeFileSync(release, '')
  }
  assert.equal(wb('show', item.id).proposal, null)
  wb('register', source, 'unrelated')
  assert.equal(wb('suggest', item.id).proposal?.[0]?.id, registered.id)
  assert.deepEqual(wb('suggest', item.id).proposal, [])
})
