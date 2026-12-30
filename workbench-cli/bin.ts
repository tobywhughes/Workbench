#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { executable } from './herdr.ts'
import { prepareSession } from './session.ts'
import * as store from './store.ts'

const usage = `workbench <command> [arguments]    (JSON output except help and session)

  create "description"               Create a work item
  list | show ID                     Inspect items, proposals and worktrees
  renders ID                         Read render options and round history
  render ID                          Apply a render action from JSON on stdin
  context ID                         Read coordinator context and approved artwork
  register PATH ["keywords"]         Register a local Git repo or update its hints
  repos                              List registered repositories
  models                             List available Pi models and selections
  model [PROVIDER MODEL_ID | local]  Show or change the orchestrator model
  render-model [PROVIDER MODEL_ID | inherit]  Set a render model or follow the orchestrator
  suggest ID                         Run or resume repository discovery
  activity ID                        Show recent orchestrator events
  attach ID REPO_ID [REPO_ID ...]    Create selected Git worktrees from HEAD
  session ID                         Launch or attach the named herdr session
  prepare-session ID                 Set up the item's herdr spaces without attaching
  archive ID | restore ID            Hide or restore the item without deleting files`

async function main([command, arg, ...rest]: string[]) {
  switch (command) {
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      console.log(usage)
      return
    case 'list':
      return store.list()
    case 'show':
      return store.show(arg)
    case 'renders':
    case 'render-images':
    case 'render':
    case 'context': {
      const renders = await import('./renders.ts')
      if (command === 'renders') return renders.load(arg)
      if (command === 'render-images') return renders.images(arg, Number(rest[0]))
      if (command === 'context') return renders.context(arg)
      let input = ''
      for await (const chunk of process.stdin.setEncoding('utf8')) {
        input += chunk
        if (input.length > 32000) throw Error('Render request too large.')
      }
      return renders.apply(arg, JSON.parse(input))
    }
    case 'create':
      return store.create([arg, ...rest].join(' '))
    case 'repos':
      return store.repos()
    case 'models':
    case 'render-model':
    case 'model': {
      const scope = command === 'render-model' ? 'renders' : 'orchestrator'
      if (command !== 'models' && arg === undefined) return store.settings(scope)
      if (
        !rest.length &&
        ((command === 'model' && arg === 'local') ||
          (command === 'render-model' && arg === 'inherit'))
      )
        return store.setModel(null, scope)
      const { modelCatalog } = await import('workbench-durable')
      const catalog = await modelCatalog()
      if (command === 'models')
        return { ...store.settings(), renderModel: store.settings('renders').model, ...catalog }
      if (
        rest.length !== 1 ||
        !catalog.models.some((m) => m.provider === arg && m.modelId === rest[0])
      ) {
        throw Error('Unavailable Pi model. Run workbench models to see available choices.')
      }
      return store.setModel({ provider: arg, modelId: rest[0] }, scope)
    }
    case 'register':
      return store.register(arg, rest.join(' '))
    case 'archive':
    case 'restore':
      return store.archive(arg, command === 'archive')
    case 'activity':
      return store.activity(arg)
    case 'propose':
      return store.propose(arg, rest[0], rest[1])
    case 'inspect': {
      const repo = store.repos().find((r) => r.id === arg)
      if (!repo) throw Error('Unknown repository')
      const { inspect } = await import('./inspect.ts')
      return inspect(repo.path, rest)
    }
    case 'attach':
    case 'suggest': {
      const { id } = store.show(arg)
      let reported = false
      const log = (kind: string, text: string) => {
        if (kind === 'error') reported = true
        const entry = store.record(id, kind, text)
        if (process.connected) process.send?.(entry)
      }
      try {
        if (command === 'attach') return store.attach(id, rest, log)
        const { suggest } = await import('workbench-durable')
        await suggest({ home: store.home, id, cli: import.meta.filename, ...store.settings(), log })
        return store.show(id)
      } catch (error) {
        if (!reported)
          log(
            'error',
            command === 'attach'
              ? 'Worktree setup failed.'
              : 'Discovery stopped before saving a proposal.',
          )
        throw error
      }
    }
    case 'prepare-session':
    case 'session': {
      const herdr = executable(import.meta.dirname)
      if (!herdr) throw Error('Install herdr on PATH or set WORKBENCH_HERDR to its absolute path.')
      const { session, cwd } = await prepareSession(store.show(arg), store.home, herdr)
      if (command === 'prepare-session') return { session, cwd }
      const result = spawnSync(herdr, ['--session', session], { stdio: 'inherit', cwd })
      if (result.error) throw result.error
      process.exitCode = result.status ?? 1
      return
    }
    default:
      throw Error(usage)
  }
}

try {
  const data = await main(process.argv.slice(2))
  if (data !== undefined) console.log(JSON.stringify(data, null, 2))
} catch (error) {
  const stderr =
    error instanceof Error && 'stderr' in error && typeof error.stderr === 'string'
      ? error.stderr.trim()
      : ''
  console.error(stderr || (error instanceof Error ? error.message : String(error)))
  process.exitCode = 1
}
