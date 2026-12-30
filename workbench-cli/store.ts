import type { ActivityEntry, Item, Log, ModelChoice, ModelScope, Repo, Tree } from '../contracts.ts'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { mkdirSync, readFileSync, realpathSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

export const home = resolve(process.env.WORKBENCH_HOME || join(homedir(), '.workbench'))
mkdirSync(home, { recursive: true, mode: 0o700 })
export const db = new DatabaseSync(join(home, 'workbench.sqlite'), { timeout: 5000 })
db.exec(`
  CREATE TABLE IF NOT EXISTS orchestrator (
    singleton INTEGER PRIMARY KEY CHECK(singleton=1), provider TEXT NOT NULL, modelId TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS render_model (
    singleton INTEGER PRIMARY KEY CHECK(singleton=1), provider TEXT NOT NULL, modelId TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS repos (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT UNIQUE NOT NULL, hints TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY, description TEXT NOT NULL, created TEXT NOT NULL,
    archived INTEGER DEFAULT 0, proposal TEXT, title TEXT
  );
  CREATE TABLE IF NOT EXISTS trees (
    item TEXT REFERENCES items(id), repo TEXT REFERENCES repos(id),
    path TEXT UNIQUE, branch TEXT NOT NULL, PRIMARY KEY(item, repo)
  );
  CREATE TABLE IF NOT EXISTS activity (
    seq INTEGER PRIMARY KEY, item TEXT REFERENCES items(id), time INTEGER NOT NULL,
    kind TEXT NOT NULL, message TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS activity_item ON activity(item, seq);
  CREATE TABLE IF NOT EXISTS renders (
    item TEXT PRIMARY KEY REFERENCES items(id), state TEXT NOT NULL
  );
`)
const hasTitle = () =>
  db.prepare("SELECT 1 FROM pragma_table_info('items') WHERE name='title'").get()
if (!hasTitle()) {
  db.exec('BEGIN IMMEDIATE')
  if (!hasTitle()) db.exec('ALTER TABLE items ADD COLUMN title TEXT')
  db.exec('COMMIT')
}
const uid = () => randomUUID().slice(0, 12).replace('-', '')

export function activity(id: string) {
  show(id)
  return db
    .prepare(
      'SELECT seq, time, kind, message FROM activity WHERE item=? ORDER BY seq DESC LIMIT 200',
    )
    .all(id)
    .reverse() as ActivityEntry[]
}

export function record(id: string, kind: string, text: string) {
  // oxlint-disable-next-line no-control-regex -- Strip control characters from activity messages.
  const controls = /[\x00-\x1f\x7f]/g
  const message = text.replace(controls, ' ').trim().slice(0, 500)
  const entry = db
    .prepare(
      'INSERT INTO activity(item,time,kind,message) VALUES(?,?,?,?) RETURNING seq,time,kind,message',
    )
    .get(id, Date.now(), kind, message)
  db.prepare(
    'DELETE FROM activity WHERE item=? AND seq <= (SELECT seq FROM activity WHERE item=? ORDER BY seq DESC LIMIT 1 OFFSET 200)',
  ).run(id, id)
  return entry as ActivityEntry
}

const modelTable = (scope: ModelScope) => (scope === 'renders' ? 'render_model' : 'orchestrator')

export function settings(scope: ModelScope = 'orchestrator') {
  const model = db.prepare(`SELECT provider, modelId FROM ${modelTable(scope)}`).get() as
    | ModelChoice
    | undefined
  return { model: model ?? null }
}

export function setModel(model: ModelChoice | null, scope: ModelScope) {
  const table = modelTable(scope)
  if (model)
    db.prepare(`INSERT OR REPLACE INTO ${table} VALUES (1, ?, ?)`).run(
      model.provider,
      model.modelId,
    )
  else db.exec(`DELETE FROM ${table}`)
  return settings(scope)
}

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()

export function create(description: string) {
  description = description?.trim()
  if (!description || description.length > 8000)
    throw Error('Describe the work in 1 to 8000 characters.')
  const id = 'wb-' + uid()
  db.prepare('INSERT INTO items(id, description, created) VALUES(?,?,?)').run(
    id,
    description,
    new Date().toISOString(),
  )
  return show(id)
}

export function repos() {
  return db.prepare('SELECT * FROM repos ORDER BY name, path').all() as Repo[]
}

export function register(directory: string, keywords = '') {
  if (!directory) throw Error('Choose a local Git repository.')
  const path = realpathSync.native(git(resolve(directory), 'rev-parse', '--show-toplevel'))
  const name = basename(path)
  let hints = keywords.trim()
  if (!hints) {
    try {
      const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'))
      hints = [pkg.name, pkg.description, ...[pkg.keywords].flat()]
        .filter((value) => typeof value === 'string')
        .join(' ')
    } catch {
      /* A Git repository need not contain a package manifest. */
    }
  }
  const prior = db.prepare('SELECT * FROM repos WHERE path = ?').get(path) as Repo | undefined
  if (prior && !keywords) return prior
  return db
    .prepare(`INSERT INTO repos VALUES(?,?,?,?)
    ON CONFLICT(path) DO UPDATE SET hints=excluded.hints RETURNING *`)
    .get(uid(), name, path, hints.slice(0, 1000)) as Repo
}

type ItemRow = Pick<Item, 'id' | 'description' | 'created'> & {
  archived: number
  proposal: string | null
  title: string | null
}

function hydrate(row: ItemRow): Item {
  const trees = db
    .prepare(`SELECT t.repo AS id, r.name, t.path, t.branch
    FROM trees t JOIN repos r ON r.id=t.repo WHERE t.item=? ORDER BY t.rowid`)
    .all(row.id) as Tree[]
  return {
    ...row,
    archived: Boolean(row.archived),
    session: row.id,
    directory: join(home, 'worktrees', row.id),
    trees,
    title: row.title || row.description.split(/\r?\n/)[0].slice(0, 90),
    proposal: row.proposal ? JSON.parse(row.proposal) : null,
  }
}

export function list() {
  const rows = db.prepare('SELECT * FROM items ORDER BY rowid DESC').all() as ItemRow[]
  return rows.map(hydrate)
}

export function show(id: string) {
  const row = id && (db.prepare('SELECT * FROM items WHERE id=?').get(id) as ItemRow | undefined)
  if (!row) throw Error('Unknown work item. Run workbench list to find its ID.')
  return hydrate(row)
}

export function archive(id: string, value: boolean) {
  show(id)
  db.prepare('UPDATE items SET archived=? WHERE id=?').run(Number(value), id)
  return show(id)
}

export function propose(id: string, json: string, title?: string) {
  show(id)
  const matches = JSON.parse(json)
  const known = new Set(repos().map((r) => r.id))
  if (
    !Array.isArray(matches) ||
    matches.some(
      (m) =>
        !known.has(m.id) ||
        !Number.isFinite(m.score) ||
        !Array.isArray(m.terms) ||
        m.terms.some((t: unknown) => typeof t !== 'string'),
    )
  ) {
    throw Error('Invalid repository proposal.')
  }
  if (title && (title.length > 90 || /[\r\n]/.test(title))) throw Error('Invalid work item title.')
  db.prepare('UPDATE items SET proposal=?, title=COALESCE(?, title) WHERE id=?').run(
    JSON.stringify(matches),
    title || null,
    id,
  )
  return show(id)
}

export function attach(id: string, ids: string[], log: Log = () => {}) {
  const item = show(id)
  if (item.archived || !ids.length) throw Error('Select repositories for an active work item.')
  const catalog = repos()
  const selected = [...new Set(ids)].map((key) => {
    const repo = catalog.find((r) => r.id === key)
    if (!repo) throw Error('Unknown repository ' + key)
    return repo
  })
  for (const repo of selected) {
    if (item.trees.some((t) => t.id === repo.id)) continue
    const path = join(item.directory, repo.name + '-' + repo.id.slice(0, 6))
    const branch = 'workbench/' + id
    // A crash may leave a real checkout just before the SQLite insert.
    if (existsSync(path)) {
      const common = (dir: string) =>
        realpathSync.native(git(dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'))
      if (
        common(path) !== common(repo.path) ||
        git(path, 'branch', '--show-current') !== branch ||
        realpathSync.native(git(path, 'rev-parse', '--show-toplevel')) !== realpathSync.native(path)
      ) {
        throw Error('Worktree path is already occupied: ' + path)
      }
    } else {
      git(repo.path, 'worktree', 'add', '-b', branch, path, 'HEAD')
    }
    db.prepare('INSERT OR IGNORE INTO trees VALUES(?,?,?,?)').run(id, repo.id, path, branch)
    log('git', `${repo.name} · Attached ${branch}`)
  }
  return show(id)
}
