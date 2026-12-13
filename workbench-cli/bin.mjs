#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import herdr from './herdr.cjs'
import * as store from './store.mjs'

const usage = `workbench <command> [arguments]    (JSON output except help and session)

  create "description"               Create a work item
  list | show ID                     Inspect items, proposals and worktrees
  register PATH ["keywords"]         Register a local Git repo or update its hints
  repos                              List registered repositories
  suggest ID                         Run or resume repository discovery
  attach ID REPO_ID [REPO_ID ...]    Create selected Git worktrees from HEAD
  session ID                         Launch or attach the named herdr session
  archive ID | restore ID            Hide or restore the item without deleting files`

async function main([command, arg, ...rest]) {
  switch (command) {
    case undefined: case 'help': case '--help': case '-h': console.log(usage); return
    case 'list': return store.list()
    case 'show': return store.show(arg)
    case 'create': return store.create([arg, ...rest].join(' '))
    case 'repos': return store.repos()
    case 'register': return store.register(arg, rest.join(' '))
    case 'archive': case 'restore': return store.archive(arg, command === 'archive')
    case 'attach': return store.attach(arg, rest)
    case 'propose': return store.propose(arg, rest[0])
    case 'suggest': {
      const { id } = store.show(arg)
      const { suggest } = await import('workbench-durable')
      await suggest({ home: store.home, id, cli: import.meta.filename })
      return store.show(id)
    }
    case 'session': {
      const item = store.show(arg)
      if (!herdr) throw Error('Install herdr on PATH or set WORKBENCH_HERDR to its absolute path.')
      const result = spawnSync(herdr, ['--session', item.session], {
        stdio: 'inherit', cwd: item.trees[0]?.path ?? homedir()
      })
      if (result.error) throw result.error
      process.exitCode = result.status ?? 1
      return
    }
    default: throw Error(usage)
  }
}

try {
  const data = await main(process.argv.slice(2))
  if (data !== undefined) console.log(JSON.stringify(data, null, 2))
} catch (error) {
  console.error(error.stderr?.trim() || error.message)
  process.exitCode = 1
}
