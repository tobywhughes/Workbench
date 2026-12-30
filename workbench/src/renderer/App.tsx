import type { Item, Repo, Snapshot } from '../../../contracts.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Archive,
  ArchiveRestore,
  ArrowUp,
  Bug,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  ClipboardList,
  Compass,
  FolderGit2,
  FolderOpen,
  GitBranch,
  GitFork,
  Image,
  Layers,
  LoaderCircle,
  PanelLeft,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  SquareTerminal,
  Workflow,
  X,
} from 'lucide-react'
import { Artwork, Mark } from './Artwork'
import { Console } from './Terminal'
import { Settings } from './Settings'
import { ActivityLog } from './ActivityLog'
import { Renders } from './Renders'

const api = window.workbench
const starters = [
  { icon: Bug, label: 'Fix a bug', prompt: 'Fix a bug where ' },
  { icon: Sparkles, label: 'Build a feature', prompt: 'Build a feature that ' },
  { icon: Compass, label: 'Explore code', prompt: 'Explore how ' },
]

function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} closedby="any" onCancel={close}>
      <div className="dialog-body">
        <div className="row">
          <h2>{title}</h2>
          <button title="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function Plan({
  item,
  repos,
  busy,
  run,
  openCatalog,
}: {
  item: Item
  repos: Repo[]
  busy: string
  run: (label: string, work: () => Promise<unknown>) => void
  openCatalog: () => void
}) {
  const [choice, setChoice] = useState<string[]>()
  const [showAll, setShowAll] = useState(false)
  const remaining = repos.filter((r) => !item.trees.some((t) => t.id === r.id))
  const matched = (item.proposal ?? []).flatMap((m) => remaining.filter((r) => r.id === m.id))
  const others = remaining.filter((r) => !matched.includes(r))
  const selected =
    choice?.filter((id) => remaining.some((r) => r.id === id)) ?? matched.map((r) => r.id)
  const reviewing = busy === 'Matching repositories'
  const visible = reviewing
    ? []
    : [...matched, ...others.filter((r) => showAll || selected.includes(r.id))]
  const description =
    item.description.startsWith(item.title + '\n') ||
    item.description.startsWith(item.title + '\r\n')
      ? item.description.slice(item.title.length).trimStart()
      : item.description
  const refresh = () =>
    run('Matching repositories', async () => {
      await api.suggest(item.id)
      setChoice(undefined)
      setShowAll(false)
    })
  return (
    <div className="scroll">
      <article className="plan">
        <div className="row">
          <h1 title={item.id}>{item.title}</h1>
          <button
            disabled={!!busy}
            onClick={() => run('Saving', () => api.archive(item.id, !item.archived))}
          >
            {item.archived ? <ArchiveRestore /> : <Archive />}
            {item.archived ? 'Restore' : 'Archive'}
          </button>
        </div>
        {description !== item.title && <p className="description">{description}</p>}
        {!!item.trees.length && (
          <>
            <h2>Worktrees</h2>
            {item.trees.map((tree) => (
              <div className="entry" key={tree.id}>
                <GitBranch />
                <div className="grow">
                  <strong>{tree.name}</strong>
                  <small>{tree.branch}</small>
                  <small title={tree.path} className="ellipsis">
                    {tree.path}
                  </small>
                </div>
                <button
                  title="Open folder"
                  onClick={() => run('Opening folder', () => api.reveal(item.id, tree.id))}
                >
                  <FolderOpen />
                </button>
              </div>
            ))}
          </>
        )}
        {!item.archived && (
          <>
            {!!remaining.length && (
              <div className="row">
                <h2>Repositories</h2>
                <button disabled={!!busy} onClick={refresh}>
                  <RefreshCw />
                  Find matches
                </button>
              </div>
            )}
            {!reviewing && !!remaining.length && !!item.proposal && !visible.length && (
              <p>{item.trees.length ? 'No additional matches.' : 'No matching repositories.'}</p>
            )}
            {visible.map((repo) => (
              <label className="entry" key={repo.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(repo.id)}
                  disabled={!!busy}
                  onChange={(e) =>
                    setChoice(
                      e.target.checked
                        ? [...selected, repo.id]
                        : selected.filter((id) => id !== repo.id),
                    )
                  }
                />
                <FolderGit2 />
                <div className="grow">
                  <strong>{repo.name}</strong>
                  <small className="ellipsis" title={repo.path}>
                    {repo.path}
                  </small>
                </div>
              </label>
            ))}
            {!reviewing && !!others.length && (
              <button aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
                <ChevronDown style={{ transform: showAll ? 'rotate(180deg)' : undefined }} />
                {showAll
                  ? 'Hide unselected repositories'
                  : 'Show all repositories (' + remaining.length + ')'}
              </button>
            )}
            {!reviewing && (
              <div className="row actions">
                <button onClick={openCatalog}>
                  <Plus />
                  Add repository
                </button>
                {!!selected.length && (
                  <button
                    className="primary"
                    disabled={!!busy}
                    onClick={() =>
                      run('Creating worktrees', async () => {
                        await api.attach(item.id, selected)
                        setChoice(undefined)
                        setShowAll(false)
                      })
                    }
                  >
                    <GitFork />
                    {selected.length === 1
                      ? 'Create worktree'
                      : `Create ${selected.length} worktrees`}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </article>
    </div>
  )
}

export function App() {
  const [{ items, repos, herdr }, setData] = useState<Snapshot>({
    items: [],
    repos: [],
    herdr: false,
  })
  const [id, select] = useState('')
  const [collapsed, collapse] = useState(false)
  const [archived, showArchive] = useState(false)
  const [query, search] = useState('')
  const [modal, setModal] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [draft, write] = useState('')
  const [tab, setTab] = useState<'plan' | 'renders' | 'terminal'>('plan')
  const [renderItems, setRenderItems] = useState<string[]>([])
  const [open, setOpen] = useState<string[]>([])
  const input = useRef<HTMLTextAreaElement>(null)
  const current = items.find((i) => i.id === id)
  const visible = items.filter((i) => i.archived === archived)
  const results = items.filter((i) =>
    [i.title, i.description, i.id].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  const catalog = () => setModal('Repositories')
  const close = () => setModal('')
  const reload = async () => setData(await api.snapshot())
  const fail = (e: Error) =>
    setError(e.message.replace(/^Error invoking remote method .*?: Error: /, ''))
  function navigate(key: string) {
    select(key)
    setTab('plan')
    close()
    if (!key) {
      showArchive(false)
      requestAnimationFrame(() => input.current?.focus())
    }
  }
  function openTerminal() {
    if (!open.includes(id)) setOpen([...open, id])
    setTab('terminal')
  }
  async function run(label: string, work: () => Promise<unknown>) {
    if (busy) return
    setBusy(label)
    setError('')
    try {
      await work()
    } catch (e) {
      fail(e as Error)
    } finally {
      await reload().catch(fail)
      setBusy('')
    }
  }
  function create() {
    if (!draft.trim()) return
    void run('Matching repositories', async () => {
      const item = await api.create(draft)
      write('')
      showArchive(false)
      await reload()
      navigate(item.id)
      await api.suggest(item.id)
    })
  }
  function find() {
    search('')
    setModal('Search work items')
  }

  useEffect(() => {
    const sync = () => reload().catch(fail)
    void sync()
    window.addEventListener('focus', sync)
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || (event.target as Element)?.closest('.xterm')) return
      if (event.key === 'n') navigate('')
      if (event.key === 'k') find()
    }
    window.addEventListener('keydown', keys)
    return () => {
      window.removeEventListener('focus', sync)
      window.removeEventListener('keydown', keys)
    }
  }, [])

  const itemRow = (item: Item) => (
    <button
      key={item.id}
      className={'item ' + (id === item.id ? 'selected' : '')}
      title={item.title}
      onClick={() => {
        showArchive(item.archived)
        navigate(item.id)
      }}
    >
      {item.archived ? <Archive /> : item.trees.length ? <GitBranch /> : <CircleDashed />}
      <span className="ellipsis">{item.title}</span>
      {open.includes(item.id) && <SquareTerminal />}
    </button>
  )
  const warning = error && (
    <div role="alert">
      {error}
      <button title="Dismiss" onClick={() => setError('')}>
        <X />
      </button>
    </div>
  )
  return (
    <div className={'app' + (collapsed ? ' compact' : '')}>
      <header>
        {!collapsed && (
          <div className="brand">
            <Mark />
            Workbench
          </div>
        )}
        <button title="Toggle sidebar" onClick={() => collapse(!collapsed)}>
          <PanelLeft />
        </button>
        <button className="crumb" onClick={find}>
          Work items
        </button>
        <ChevronRight />
        <span className="ellipsis">{current?.title ?? 'New work item'}</span>
        <div className="spacer" />
        <button
          title="Refresh workspace"
          onClick={() => run('Refreshing', reload)}
          disabled={!!busy}
        >
          <RefreshCw />
        </button>
        <button title="Settings" onClick={() => setModal('Settings')}>
          <Settings2 />
        </button>
      </header>
      {!collapsed && (
        <aside>
          <button className="new" onClick={() => navigate('')}>
            <Plus />
            New work item<kbd>Ctrl N</kbd>
          </button>
          <button onClick={find}>
            <Search />
            Search<kbd>Ctrl K</kbd>
          </button>
          <div className="row section">
            <span>{archived ? 'Archived' : 'Work items'}</span>
            <button
              title={archived ? 'Show active items' : 'Show archive'}
              onClick={() => showArchive(!archived)}
            >
              {archived ? <Layers /> : <Archive />}
            </button>
          </div>
          <div className="items">
            {visible.map(itemRow)}
            {!visible.length && (
              <div className="empty">
                <ClipboardList />
                {archived ? 'No archived items' : 'No work items yet'}
              </div>
            )}
          </div>
          <div className="foot">
            <button onClick={catalog}>
              <FolderGit2 />
              Repositories<span className="count">{repos.length}</span>
            </button>
          </div>
        </aside>
      )}
      <main>
        <nav>
          <button className={tab === 'plan' ? 'active' : ''} onClick={() => setTab('plan')}>
            <Workflow />
            Orchestrator
          </button>
          {current && (
            <button
              className={tab === 'renders' ? 'active' : ''}
              onClick={() => {
                if (!renderItems.includes(id)) setRenderItems([...renderItems, id])
                setTab('renders')
              }}
            >
              <Image />
              Renders
            </button>
          )}
          <button className={tab === 'terminal' ? 'active' : ''} onClick={openTerminal}>
            <SquareTerminal />
            Terminal
          </button>
          <div className="spacer" />
          {busy && (
            <span className="busy">
              <LoaderCircle className="spin" />
              {busy}…
            </span>
          )}
        </nav>
        {!modal && warning}
        {tab === 'plan' &&
          (current ? (
            <>
              <Plan
                key={current.id + JSON.stringify(current.proposal)}
                item={current}
                repos={repos}
                busy={busy}
                run={run}
                openCatalog={catalog}
              />
              <ActivityLog key={current.id} item={current} />
            </>
          ) : (
            <div className="landing">
              <section className="compose">
                <Artwork />
                <h1>What are we working on?</h1>
                <div className="editor">
                  <textarea
                    ref={input}
                    rows={3}
                    aria-label="Work item description"
                    maxLength={8000}
                    placeholder="Describe a task, feature, or bug…"
                    value={draft}
                    onChange={(e) => write(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault()
                        create()
                      }
                    }}
                  />
                  <div className="row">
                    <button onClick={catalog}>
                      <FolderGit2 />
                      {repos.length || 'Add'} {repos.length === 1 ? 'repository' : 'repositories'}
                      <ChevronDown />
                    </button>
                    <button className="primary" disabled={!!busy || !draft.trim()} onClick={create}>
                      Create work item
                      <ArrowUp />
                    </button>
                  </div>
                </div>
                <div className="starters">
                  {starters.map(({ icon: Icon, label, prompt }) => (
                    <button
                      key={label}
                      onClick={() => {
                        write((existing) => (existing ? existing + '\n' + prompt : prompt))
                        input.current?.focus()
                      }}
                    >
                      <Icon />
                      {label}
                    </button>
                  ))}
                </div>
              </section>
            </div>
          ))}
        {renderItems.map((key) => {
          const item = items.find((i) => i.id === key)
          return (
            item && (
              <Renders
                key={key}
                item={item}
                visible={key === id && tab === 'renders'}
                settingsOpen={modal === 'Settings'}
                settings={() => setModal('Settings')}
              />
            )
          )
        })}
        {open.map((key) => (
          <Console
            key={key}
            item={items.find((i) => i.id === key)}
            visible={tab === 'terminal' && key === id}
            close={() => {
              setOpen(open.filter((k) => k !== key))
              if (key === id && tab === 'terminal') setTab('plan')
            }}
          />
        ))}
      </main>
      {modal && (
        <Dialog title={modal} close={close}>
          {warning}
          {modal === 'Repositories' ? (
            <>
              <p>
                The orchestrator matches your description against these local Git repositories. You
                choose which worktrees to create.
              </p>
              {repos.map((r) => (
                <div className="entry" key={r.id}>
                  <FolderGit2 />
                  <div className="grow">
                    <strong>{r.name}</strong>
                    <small className="ellipsis" title={r.path}>
                      {r.path}
                    </small>
                    {r.hints && <small>{r.hints}</small>}
                  </div>
                </div>
              ))}
              <div className="row actions">
                <button
                  disabled={!!busy}
                  onClick={() =>
                    run('Adding repository', async () => {
                      if ((await api.register()) && current && !current.archived)
                        await api.suggest(current.id)
                    })
                  }
                >
                  <Plus />
                  Add repository
                </button>
                <button className="primary" onClick={close}>
                  <Check />
                  Done
                </button>
              </div>
            </>
          ) : modal === 'Settings' ? (
            <Settings
              herdr={herdr}
              catalog={catalog}
              initialTab={tab === 'renders' ? 'Orchestrator' : 'Providers'}
            />
          ) : (
            <>
              <input
                // oxlint-disable-next-line jsx-a11y/no-autofocus -- Ctrl+K opens this dialog for immediate typing.
                autoFocus
                type="search"
                placeholder="Search titles, descriptions and IDs"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {results.map(itemRow)}
              {!results.length && <p>No matching work items.</p>}
            </>
          )}
        </Dialog>
      )}
    </div>
  )
}
