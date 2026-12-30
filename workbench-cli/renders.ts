import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  renderTypes,
  type RenderOption,
  type RenderBrief,
  type RenderRequest,
  type RenderState,
  type ItemContext,
} from '../contracts.ts'
import { db, home, settings, show } from './store.ts'

export function load(id: string): RenderState {
  show(id)
  const saved = db.prepare('SELECT state FROM renders WHERE item=?').get(id)
  const state = saved
    ? JSON.parse(String(saved.state))
    : { revision: 0, prepared: null, rounds: [], approval: null }
  return { ...state, model: settings('renders').model ?? settings().model }
}
const pathFor = (id: string, option: string) => join(home, 'renders', id, option + '.svg')
const digest = (svg: string) => createHash('sha256').update(svg).digest('hex')
function read(id: string, option: RenderOption) {
  try {
    const svg = readFileSync(pathFor(id, option.id), 'utf8')
    if (digest(svg) === option.digest) return svg
  } catch {
    /* Report a missing or changed artifact by name. */
  }
  throw Error('Missing or changed render: ' + option.title)
}
function locate(state: RenderState, key: string) {
  for (const round of state.rounds) {
    const option = round.options.find((o) => o.id === key)
    if (option) return { option, round }
  }
  throw Error('Unknown render for this item.')
}
export function images(id: string, number: number) {
  const round = load(id).rounds.find((r) => r.number === number)
  if (!round) throw Error('Unknown round.')
  return Object.fromEntries(
    round.options.map((o) => {
      try {
        return [o.id, 'data:image/svg+xml;base64,' + Buffer.from(read(id, o)).toString('base64')]
      } catch {
        return [o.id, null]
      }
    }),
  )
}
export function context(id: string): ItemContext {
  const { description, trees } = show(id)
  const state = load(id)
  const result: ItemContext = { id, description, trees, approvedRender: null }
  if (state.approval) {
    const { option, round } = locate(state, state.approval.option)
    read(id, option)
    result.approvedRender = {
      ...state.approval,
      round: round.number,
      title: option.title,
      path: pathFor(id, option.id),
      width: 1200,
      height: 720,
    }
  }
  return result
}

function field(value: unknown, max: number, required = false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
    throw Error('Invalid render input.')
  return value.trim()
}
function validateBrief(input: RenderBrief): RenderBrief {
  if (typeof input?.kind !== 'string' || !Object.hasOwn(renderTypes, input.kind))
    throw Error('Invalid render type.')
  return {
    request: field(input.request, 8000, true),
    reference: field(input.reference, 4000),
    kind: input.kind,
    question: field(input.question, 400),
    notes: field(input.notes, 4000),
  }
}

function check(id: string, request: RenderRequest) {
  if (show(id).archived) throw Error('Restore this item before changing its renders.')
  const state = load(id)
  if (state.revision !== request?.revision)
    throw Error('Render history changed. Refresh and try again.')
  return state
}

async function update(dir: string, id: string, state: RenderState, action: RenderRequest) {
  if (action.type === 'withdraw') {
    if (!state.approval) throw Error('No render is approved.')
    state.approval = null
    return
  }
  if (action.type === 'approve') {
    const { option } = locate(state, action.option)
    read(id, option)
    state.approval = {
      option: option.id,
      notes: field(action.notes, 2000),
      revision: state.revision + 1,
    }
    return
  }
  const model = state.model
  if (!model || !action.model)
    throw Error('Choose a Pi model in Settings → Renders to create renders.')
  if (action.model.provider !== model.provider || action.model.modelId !== model.modelId)
    throw Error('The render model changed. Refresh before continuing.')
  const { runRender } = await import('workbench-durable/renders')
  if (action.type === 'prepare') {
    const request = field(action.request, 8000, true)
    const reference = field(action.reference, 4000)
    const result = await runRender(dir, state.revision, {
      type: 'prepare',
      request,
      reference,
      model,
    })
    if (!('kind' in result)) throw Error('Invalid brief.')
    state.prepared = { request, reference, ...result, notes: '' }
    return
  }
  if (action.type !== 'iterate' && action.type !== 'generate') throw Error('Invalid render action.')
  const source = action.type === 'iterate' ? locate(state, action.option) : null
  const feedback = action.type === 'iterate' ? field(action.feedback, 1500) : ''
  const brief =
    action.type === 'generate'
      ? validateBrief(action.brief)
      : feedback
        ? source!.round.brief
        : state.rounds.at(-1)!.brief
  const selected =
    source && feedback ? { title: source.option.title, svg: read(id, source.option) } : undefined
  const result = await runRender(dir, state.revision, {
    type: 'generate',
    model,
    brief,
    feedback,
    selected,
  })
  if (!('options' in result)) throw Error('Invalid render results.')
  mkdirSync(join(home, 'renders', id), { recursive: true, mode: 0o700 })
  const options = result.options.map(({ title, detail, svg }) => {
    const key = randomUUID()
    writeFileSync(pathFor(id, key), svg, { flag: 'wx', mode: 0o600 })
    return { id: key, title, detail, digest: digest(svg) }
  })
  state.rounds.push({
    number: state.rounds.length + 1,
    model,
    brief,
    feedback,
    parent: result.refine && selected ? source!.option.id : null,
    options,
  })
  state.prepared = null
}

export async function apply(id: string, request: RenderRequest) {
  show(id)
  const dir = join(home, 'flows', id)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  // Serialize render requests without blocking discovery or the shared item database.
  const lock = new DatabaseSync(join(dir, 'render-lock.sqlite'))
  try {
    try {
      lock.exec('BEGIN IMMEDIATE')
    } catch {
      throw Error('A render is already running for this item.')
    }
    const state = check(id, request)
    await update(dir, id, state, request)
    db.exec('BEGIN IMMEDIATE')
    try {
      // A new preference applies to future requests. Keep this round's actual model.
      state.model = check(id, request).model
      state.revision++
      db.prepare('INSERT OR REPLACE INTO renders(item,state) VALUES(?,?)').run(
        id,
        JSON.stringify(state),
      )
      db.exec('COMMIT')
      return state
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  } finally {
    lock.close()
  }
}
