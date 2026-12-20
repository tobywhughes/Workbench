import type { TaskId } from '@earendil-works/pi-durable'
import type { ModelRuntime } from '@earendil-works/pi-coding-agent'
import type { CliResults, Log, Match, ModelChoice, Repo } from '../contracts.ts'
import type { Evidence, Search, Selection } from './models.ts'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { BACKGROUND_CONTEXT as context } from '@earendil-works/chord/context'
import { createModels } from '@earendil-works/pi-ai/models'
import {
  createRegistry,
  defineDoc,
  defineExtension,
  defineTask,
  Harness,
} from '@earendil-works/pi-durable'
import { openNodeSqliteStorage } from '@earendil-works/pi-durable/storage/sqlite/node'
import { matchRepositories } from './match.ts'
import { piRuntime, rankWithModel } from './models.ts'
export { modelCatalog } from './models.ts'

const run = promisify(execFile)
const Current = defineDoc<{ id: TaskId<Match[]> | null }>({
  kind: 'workbench.discovery',
  version: 1,
  scope: 'conversation',
  history: 'latest',
  fork: 'initial',
  initial: () => ({ id: null }),
  checkpointWhen: () => true,
})

type Options = { home: string; id: string; cli: string; model?: ModelChoice | null; log?: Log }
type Inventory = { description: string; repos: Repo[]; model: ModelChoice | null }
type Checkpoint =
  | { phase: 'inventory' }
  | ({ phase: 'rank'; evidence?: Evidence[] } & Inventory)
  | ({ phase: 'inspect' } & Inventory & Search)
  | ({ phase: 'save' } & Selection)

function discovery(cli: string, models: ModelRuntime | null, model: ModelChoice | null, log: Log) {
  async function tool<K extends keyof CliResults>(
    command: K,
    ...args: string[]
  ): Promise<CliResults[K]> {
    const { stdout } = await run(process.execPath, [cli, command, ...args], {
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024,
    })
    return JSON.parse(stdout)
  }
  return defineTask<string, Checkpoint, Match[]>({
    name: 'workbench.select-repositories',
    version: 1,
    initial: () => ({ phase: 'inventory' }),
    phases: {
      async inventory(task, runtime, ctx) {
        const item = await tool('show', task.input)
        const repos = await tool('repos')
        log(
          'catalog',
          `Found ${repos.length} registered ${repos.length === 1 ? 'repository' : 'repositories'}`,
        )
        await runtime.commit(
          () => ({
            status: 'running',
            checkpoint: { phase: 'rank', description: item.description, repos, model },
          }),
          ctx,
        )
      },
      async rank(task, runtime, ctx) {
        const { description, repos, model: selected, evidence } = task.state.checkpoint
        let result: Search | Selection
        try {
          if (
            selected &&
            (!models ||
              selected.provider !== model?.provider ||
              selected.modelId !== model?.modelId)
          ) {
            throw Error(
              'The orchestrator model changed during discovery. Run again to use the new setting.',
            )
          }
          if (selected)
            log(
              'model',
              evidence
                ? 'Evaluating search results'
                : 'Selecting repositories and drafting a title',
            )
          result =
            selected && models
              ? await rankWithModel(models, selected, description, repos, evidence, log)
              : { matches: matchRepositories(description, repos) }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Repository discovery failed'
          log('error', message)
          await runtime.commit(
            () => ({
              status: 'terminal',
              outcome: { status: 'failed', error: { message } },
            }),
            ctx,
          )
          return
        }
        if ('inspect' in result) {
          const checkpoint: Checkpoint = { ...task.state.checkpoint, phase: 'inspect', ...result }
          await runtime.commit(() => ({ status: 'running', checkpoint }), ctx)
          return
        }
        if (result.title) log('title', result.title)
        if (result.summary) log('summary', result.summary)
        for (const match of result.matches) {
          const repo = repos.find((r) => r.id === match.id)
          if (!repo) throw Error('Unknown repository in proposal')
          log('match', `${repo.name} · ${match.reason ?? 'Matched ' + match.terms.join(', ')}`)
        }
        const checkpoint: Checkpoint = { phase: 'save', ...result }
        await runtime.commit(() => ({ status: 'running', checkpoint }), ctx)
      },
      async inspect(task, runtime, ctx) {
        const { inspect, terms, ...state } = task.state.checkpoint
        log('search', `${inspect.map((i) => state.repos[i].name).join(', ')} · ${terms.join(', ')}`)
        const evidence = await Promise.all(
          inspect.map(async (index) => ({
            index,
            terms,
            ...(await tool('inspect', state.repos[index].id, ...terms)),
          })),
        )
        for (const hit of evidence) {
          const files = [
            ...new Set([...(hit.filenameMatches ?? []), ...(hit.contentMatches ?? [])]),
          ]
          const output = hit.unavailable
            ? 'Unavailable'
            : files.slice(0, 5).join(', ') ||
              (hit.contentMatches === null ? 'Content search unavailable' : 'No matching files')
          log('files', `${state.repos[hit.index].name} · ${output}${files.length > 5 ? ' …' : ''}`)
        }
        await runtime.commit(
          () => ({ status: 'running', checkpoint: { ...state, phase: 'rank', evidence } }),
          ctx,
        )
      },
      async save(task, runtime, ctx) {
        const { matches, title } = task.state.checkpoint
        await tool('propose', task.input, JSON.stringify(matches), title ?? '')
        await runtime.commit(
          () => ({
            status: 'terminal',
            outcome: { status: 'completed', result: matches },
          }),
          ctx,
        )
      },
    },
    abort: (_, runtime, ctx) =>
      runtime.commit(
        () => ({
          status: 'terminal',
          outcome: { status: 'aborted' },
        }),
        ctx,
      ),
  })
}

export async function suggest({ home, id, cli, model = null, log = () => {} }: Options) {
  const dir = join(home, 'flows', id)
  mkdirSync(dir, { recursive: true })
  // One scheduler per work item. A process exit releases the SQLite lock.
  const lock = new DatabaseSync(join(dir, 'scheduler.sqlite'))
  let harness
  try {
    lock.exec('BEGIN IMMEDIATE')
    log('start', model ? `${model.provider} / ${model.modelId}` : 'Local keyword matching')
    const registry = createRegistry()
    const models = model ? await piRuntime() : null
    const flow = discovery(cli, models, model, log)
    registry.install(defineExtension({ name: 'workbench', tasks: [flow] }))
    const storage = await openNodeSqliteStorage(join(dir, 'discovery.sqlite'))
    harness = await Harness.open(storage, { registry, models: models ?? createModels() }, context)
    const root = await harness.root(context)
    const taskId = await root.commit(async (tx) => {
      const current = await tx.doc(Current, root.id)
      if (current.id) {
        const prior = await tx.task(current.id)
        if (prior && prior.state.status !== 'terminal') return current.id
      }
      current.id = await tx.createTask(flow, id, { ownership: { kind: 'conversation' } })
      return current.id
    }, context)
    harness.resume()
    const {
      state: { outcome },
    } = await harness.waitForTask(taskId, context)
    if (outcome.status !== 'completed')
      throw Error(outcome.status === 'failed' ? outcome.error.message : outcome.status)
    const count = outcome.result.length
    log('done', `Saved proposal · ${count} ${count === 1 ? 'match' : 'matches'}`)
    return outcome.result
  } finally {
    try {
      await harness?.close(context)
    } finally {
      lock.close()
    }
  }
}
