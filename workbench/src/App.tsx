import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Archive, ArchiveRestore, ArrowRight, ArrowUp, Box, Bug, Check, ChevronDown,
  ChevronRight, CircleDashed, ClipboardList, Compass, FolderGit2, FolderOpen,
  GitBranch, GitFork, Layers, LoaderCircle, PanelLeft, Plus, RefreshCw,
  Search, Settings2, Sparkles, SquareTerminal, Workflow, X
} from 'lucide-react'
import { Artwork, Mark } from './Artwork'
import { Console } from './Terminal'
import { ModelSettings } from './ModelSettings'
import { ActivityLog } from './ActivityLog'

const api = window.workbench
const starters = [
  { icon: Bug, label: 'Fix a bug', prompt: 'Fix a bug where ' },
  { icon: Sparkles, label: 'Build a feature', prompt: 'Build a feature that ' },
  { icon: Compass, label: 'Explore code', prompt: 'Explore how ' }
]

function Dialog({ title, close, children }: { title: string; close(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} onCancel={close} onClick={e => { if (e.target === ref.current) close() }}>
    <div className="dialog-body">
      <div className="row"><h2>{title}</h2><button title="Close" onClick={close}><X/></button></div>
      {children}
    </div>
  </dialog>
}

function Plan({ item, repos, busy, run, openCatalog, terminal }: {
  item: Item; repos: Repo[]; busy: string; run(label: string, work: () => Promise<unknown>): void
  openCatalog(): void; terminal(): void
}) {
  const [choice, setChoice] = useState<string[]>()
  const [showAll, setShowAll] = useState(false)
  const remaining = repos.filter(r => !item.trees.some(t => t.id === r.id))
  const matched = (item.proposal ?? []).flatMap(m => remaining.filter(r => r.id === m.id))
  const others = remaining.filter(r => !matched.includes(r))
  const selected = choice?.filter(id => remaining.some(r => r.id === id)) ?? matched.map(r => r.id)
  const reviewing = busy === 'Matching repositories'
  const visible = reviewing ? [] : [...matched, ...others.filter(r => showAll || selected.includes(r.id))]
  const description = item.description.startsWith(item.title + '\n') || item.description.startsWith(item.title + '\r\n')
    ? item.description.slice(item.title.length).trimStart() : item.description
  const refresh = () => run('Matching repositories', async () => {
    await api.suggest(item.id)
    setChoice(undefined)
    setShowAll(false)
  })
  return <div className="scroll"><article className="plan">
    <div className="row">
      <span className="eyebrow"><CircleDashed/>{item.archived ? 'Archived' : 'Work item'} · {item.id}</span>
      <button disabled={!!busy} onClick={() => run('Saving', () => api.archive(item.id, !item.archived))}>
        {item.archived ? <ArchiveRestore/> : <Archive/>}{item.archived ? 'Restore' : 'Archive'}
      </button>
    </div>
    <h1>{item.title}</h1>
    {description !== item.title && <p className="description">{description}</p>}
    <div className="session">
      <SquareTerminal/><div><strong>Session</strong><small>{item.session}</small></div>
      <div className="spacer"/><button onClick={terminal}>Open terminal <ArrowRight/></button>
    </div>
    {!!item.trees.length && <>
      <h2>Worktrees</h2>
      {item.trees.map(tree => <div className="entry" key={tree.id}>
        <GitBranch/><div className="grow"><strong>{tree.name}</strong><small>{tree.branch}</small>
          <small title={tree.path} className="ellipsis">{tree.path}</small></div>
        <button title="Open folder" onClick={() => run('Opening folder', () => api.reveal(item.id, tree.id))}><FolderOpen/></button>
      </div>)}
    </>}
    {!item.archived && <>
      <div className="row">
        <h2>Repository selection</h2>
        <button disabled={!!busy} onClick={refresh}><RefreshCw/>Run again</button>
      </div>
      <p>{reviewing ? 'Reviewing the task and matching repositories…'
        : !remaining.length ? (repos.length ? 'All registered repositories have worktrees.' : 'Add a local Git repository to start matching.')
        : !item.proposal ? 'Run discovery or select repositories manually.'
        : !matched.length ? 'No new matches. Show all repositories to choose manually.'
        : 'Review the suggested repositories before creating worktrees.'}</p>
      {visible.map(repo => {
        const match = item.proposal?.find(m => m.id === repo.id)
        return <label className="entry" key={repo.id}>
          <input type="checkbox" checked={selected.includes(repo.id)} disabled={!!busy}
            onChange={e => setChoice(e.target.checked ? [...selected, repo.id] : selected.filter(id => id !== repo.id))}/>
          <FolderGit2/><div className="grow"><strong>{repo.name}</strong><small className="ellipsis" title={repo.path}>{repo.path}</small></div>
          {match && <span className="match">{match.reason ?? 'Matched ' + match.terms.join(', ')}</span>}
        </label>
      })}
      {!reviewing && !!others.length && <button aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
        <ChevronDown style={{ transform: showAll ? 'rotate(180deg)' : undefined }}/>
        {showAll ? 'Hide unselected repositories' : 'Show all repositories (' + remaining.length + ')'}
      </button>}
      {!reviewing && <div className="row actions">
        <button onClick={openCatalog}><Plus/>Add repository</button>
        {!!selected.length && <button className="primary" disabled={!!busy}
          onClick={() => run('Creating worktrees', async () => {
            await api.attach(item.id, selected)
            setChoice(undefined)
            setShowAll(false)
          })}>
          <GitFork/>Create worktree{selected.length === 1 ? '' : 's'} ({selected.length})
        </button>}
      </div>}
    </>}
  </article></div>
}

export function App() {
  const [{ items, repos, herdr }, setData] = useState<Snapshot>({ items: [], repos: [], herdr: false })
  const [id, select] = useState('')
  const [collapsed, collapse] = useState(false)
  const [archived, showArchive] = useState(false)
  const [query, search] = useState('')
  const [modal, setModal] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [draft, write] = useState('')
  const [terminal, showTerminal] = useState(false)
  const [open, setOpen] = useState<string[]>([])
  const input = useRef<HTMLTextAreaElement>(null)
  const current = items.find(i => i.id === id)
  const visible = items.filter(i => i.archived === archived)
  const results = items.filter(i => [i.title, i.description, i.id].join(' ').toLowerCase().includes(query.toLowerCase()))
  const catalog = () => setModal('Repositories')
  const close = () => setModal('')
  const reload = async () => setData(await api.snapshot())
  const fail = (e: Error) => setError(e.message.replace(/^Error invoking remote method .*?: Error: /, ''))
  function navigate(key: string) {
    select(key)
    showTerminal(false)
    close()
    if (!key) {
      showArchive(false)
      requestAnimationFrame(() => input.current?.focus())
    }
  }
  function openTerminal() {
    if (!open.includes(id)) setOpen([...open, id])
    showTerminal(true)
  }
  async function run(label: string, work: () => Promise<unknown>) {
    if (busy) return
    setBusy(label)
    setError('')
    try { await work() } catch (e) { fail(e as Error) }
    finally { await reload().catch(fail); setBusy('') }
  }
  function create() {
    if (!draft.trim()) return
    run('Matching repositories', async () => {
      const item = await api.create(draft)
      write('')
      showArchive(false)
      await reload()
      navigate(item.id)
      await api.suggest(item.id)
    })
  }
  function find() { search(''); setModal('Search work items') }

  useEffect(() => {
    const sync = () => reload().catch(fail)
    sync()
    window.addEventListener('focus', sync)
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || (event.target as Element)?.closest('.xterm')) return
      if (event.key === 'n') navigate('')
      if (event.key === 'k') find()
    }
    window.addEventListener('keydown', keys)
    return () => { window.removeEventListener('focus', sync); window.removeEventListener('keydown', keys) }
  }, [])

  const itemRow = (item: Item) => <button key={item.id} className={'item ' + (id === item.id ? 'selected' : '')}
    title={item.title} onClick={() => { showArchive(item.archived); navigate(item.id) }}>
    {item.archived ? <Archive/> : item.trees.length ? <GitBranch/> : <CircleDashed/>}
    <span className="ellipsis">{item.title}</span>
    {open.includes(item.id) && <SquareTerminal/>}
  </button>
  const warning = error && <div role="alert">{error}<button title="Dismiss" onClick={() => setError('')}><X/></button></div>
  return <div className={'app' + (collapsed ? ' compact' : '')}>
    <header>
      {!collapsed && <div className="brand"><Mark/>Workbench</div>}
      <button title="Toggle sidebar" onClick={() => collapse(!collapsed)}><PanelLeft/></button>
      <button className="crumb" onClick={find}>Work items</button><ChevronRight/>
      <span className="ellipsis">{current?.title ?? 'New work item'}</span>
      <div className="spacer"/>
      <button title="Refresh workspace" onClick={() => run('Refreshing', reload)} disabled={!!busy}><RefreshCw/></button>
      <button title="Settings" onClick={() => setModal('Settings')}><Settings2/></button>
    </header>
    {!collapsed && <aside>
      <button className="new" onClick={() => navigate('')}><Plus/>New work item<kbd>Ctrl N</kbd></button>
      <button onClick={find}><Search/>Search<kbd>Ctrl K</kbd></button>
      <div className="row section">
        <span>{archived ? 'Archived' : 'Work items'}</span>
        <button title={archived ? 'Show active items' : 'Show archive'} onClick={() => showArchive(!archived)}>
          {archived ? <Layers/> : <Archive/>}
        </button>
      </div>
      <div className="items">
        {visible.map(itemRow)}
        {!visible.length && <div className="empty"><ClipboardList/>{archived ? 'No archived items' : 'No work items yet'}</div>}
      </div>
      <div className="foot">
        <button onClick={catalog}><FolderGit2/>Repositories<span className="count">{repos.length}</span></button>
        <button onClick={() => setModal('Settings')}><span className="dot" data-off={!herdr}/>{herdr ? 'herdr available' : 'Local shell'}<ChevronRight/></button>
      </div>
    </aside>}
    <main>
      <nav>
        <button className={!terminal ? 'active' : ''} onClick={() => showTerminal(false)}><Workflow/>Orchestrator</button>
        <button className={terminal ? 'active' : ''} onClick={openTerminal}><SquareTerminal/>Terminal</button>
        <div className="spacer"/>
        {busy && <span className="busy"><LoaderCircle className="spin"/>{busy}…</span>}
      </nav>
      {!modal && warning}
      {!terminal && (current
        ? <>
          <Plan key={current.id + JSON.stringify(current.proposal)} item={current} repos={repos} busy={busy} run={run} openCatalog={catalog} terminal={openTerminal}/>
          <ActivityLog key={current.id} item={current}/>
        </>
        : <div className="landing">
          <section className="compose">
            <Artwork/>
            <h1>What are we working on?</h1>
            <div className="editor">
              <textarea ref={input} rows={3} aria-label="Work item description" maxLength={8000}
                placeholder="Describe a task, feature, or bug…" value={draft} onChange={e => write(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); create() }
                }}/>
              <div className="row">
                <button onClick={catalog}><FolderGit2/>{repos.length || 'Add'} {repos.length === 1 ? 'repository' : 'repositories'}<ChevronDown/></button>
                <button className="primary" disabled={!!busy || !draft.trim()} onClick={create}>Create work item<ArrowUp/></button>
              </div>
            </div>
            <div className="starters">
              {starters.map(({icon: Icon, label, prompt}) => <button key={label} onClick={() => {
                write(existing => existing ? existing + '\n' + prompt : prompt)
                input.current?.focus()
              }}><Icon/>{label}</button>)}
            </div>
          </section>
        </div>)}
      {open.map(key => <Console key={key} item={items.find(i => i.id === key)} visible={terminal && key === id}
        close={() => { setOpen(open.filter(k => k !== key)); showTerminal(false) }}/>)}
    </main>
    {modal && <Dialog title={modal} close={close}>
      {warning}
      {modal === 'Repositories' ? <>
        <p>The orchestrator matches your description against these local Git repositories. You choose which worktrees to create.</p>
        {repos.map(r => <div className="entry" key={r.id}><FolderGit2/><div className="grow"><strong>{r.name}</strong>
          <small className="ellipsis" title={r.path}>{r.path}</small>{r.hints && <small>{r.hints}</small>}</div></div>)}
        <div className="row actions">
          <button disabled={!!busy} onClick={() => run('Adding repository', async () => {
            if (await api.register() && current && !current.archived) await api.suggest(current.id)
          })}><Plus/>Add repository</button>
          <button className="primary" onClick={close}><Check/>Done</button>
        </div>
      </> : modal === 'Settings' ? <>
        <ModelSettings/>
        <div className="entry"><Box/><div><strong>Eventide Flat</strong><small>Workspace theme</small></div></div>
        <div className="entry"><SquareTerminal/><div><strong>{herdr ? 'herdr available' : 'Using the local shell'}</strong>
          <small>{herdr ? 'Opening an item terminal launches its named session.' : 'Install the herdr CLI on PATH and restart Workbench to enable persistent sessions.'}</small></div></div>
        <button onClick={catalog}><FolderGit2/>Manage repositories <ArrowRight/></button>
      </> : <>
        <input autoFocus type="search" placeholder="Search titles, descriptions and IDs" value={query} onChange={e => search(e.target.value)}/>
        {results.map(itemRow)}
        {!results.length && <p>No matching work items.</p>}
      </>}
    </Dialog>}
  </div>
}
