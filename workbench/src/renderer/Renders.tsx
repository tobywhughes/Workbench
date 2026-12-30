import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, Copy, GitFork, X } from 'lucide-react'
import {
  renderTypes,
  type Item,
  type RenderAction,
  type RenderBrief,
  type RenderKind,
  type RenderOption,
  type RenderRound,
  type RenderState,
} from '../../../contracts.ts'
import './renders.css'

const api = window.workbench
const steps = ['Brief', 'Render options', 'Previews', 'Approval'] as const
const message = (error: unknown) =>
  error instanceof Error
    ? error.message.replace(/^Error invoking remote method .*?: Error: /, '')
    : 'Render failed.'
type Images = Record<string, string | null>
type Selection = { round: RenderRound; option: RenderOption }
const label = ({ round, option }: Selection) => 'Round ' + round.number + ' · ' + option.title

function Preview({ option, images }: { option: RenderOption; images: Images }) {
  const src = images[option.id]
  return src ? (
    <img alt={option.title} src={src} />
  ) : (
    <span className="missing">{src === null ? 'Missing render' : 'Loading…'}</span>
  )
}

function Zoom({
  selection,
  parent,
  images,
  close,
}: {
  selection: Selection
  parent?: Selection
  images: Images
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [compare, setCompare] = useState(false)
  const show = parent && compare ? parent : selection
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog className="render-zoom" ref={dialog} onCancel={close} aria-label="Full size">
      <div className="row">
        <h2>{label(show)}</h2>
        <div className="spacer" />
        {parent && (
          <button onClick={() => setCompare(!compare)}>
            Show {compare ? selection.option.title : parent.option.title}
          </button>
        )}
        <button aria-label="Close preview" onClick={close}>
          <X />
        </button>
      </div>
      <Preview option={show.option} images={images} />
    </dialog>
  )
}

export function Renders({
  item,
  visible,
  settingsOpen,
  settings,
}: {
  item: Item
  visible: boolean
  settingsOpen: boolean
  settings: () => void
}) {
  const [state, setState] = useState<RenderState>()
  const [step, go] = useState(0)
  const [current, selectRound] = useState(0)
  const [picks, setPicks] = useState<Record<number, string>>({})
  const [drafts, setDrafts] = useState<Record<number, RenderBrief>>({})
  const [feedback, setFeedback] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [images, setImages] = useState<Images>({})
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [zoom, setZoom] = useState(false)
  const [copied, setCopied] = useState(false)
  const [refresh, reload] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const revision = state?.revision
  const round = state?.rounds[current]
  const option = round?.options.find((o) => o.id === picks[current]) ?? round?.options[0]

  // Each mounted item owns its drafts and in-flight request, independently of discovery.
  useEffect(() => {
    if (!visible || settingsOpen || busy) return
    let active = true
    async function load() {
      try {
        const data = await api.renders(item.id)
        if (!active) return
        if (revision !== data.revision) {
          const index = Math.max(0, data.rounds.length - 1)
          selectRound(index)
          if (data.prepared) setDrafts((prev) => ({ ...prev, [index]: data.prepared! }))
          go(data.prepared ? 1 : data.rounds.length ? 2 : 0)
        }
        setState(data)
      } catch (e) {
        if (active) setError(message(e))
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [item.id, visible, settingsOpen, refresh, busy, revision])

  useEffect(() => {
    if (!visible || !state) return
    let active = true
    async function load(r: RenderRound) {
      try {
        const data = await api.renderImages(item.id, r.number)
        if (active) setImages((prev) => ({ ...prev, ...data }))
      } catch (e) {
        if (active) setError(message(e))
        return
      }
    }
    const missing = state.rounds.findLast((r) => r.options.some((o) => !(o.id in images)))
    if (missing) void load(missing)
    return () => {
      active = false
    }
  }, [item.id, state, visible, images])
  useEffect(() => {
    if (!visible) return
    if (scroll.current) scroll.current.scrollTop = 0
    const box = list.current
    const active = box?.querySelector<HTMLElement>('[aria-current]')
    if (!box || !active) return
    if (active.offsetTop < box.scrollTop) box.scrollTop = active.offsetTop
    if (active.offsetTop + active.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = active.offsetTop + active.offsetHeight - box.clientHeight
  }, [current, step, visible, revision])

  function retry() {
    setImages({})
    setError('')
    reload((n) => n + 1)
  }
  const alert = error && (
    <div role="alert">
      {error}
      <button onClick={retry}>Refresh</button>
    </div>
  )
  if (!visible) return null
  if (!state) return alert || <div className="empty">Loading renders…</div>
  const { rounds, approval, model } = state
  const draft: RenderBrief = drafts[current] ??
    round?.brief ?? {
      request: item.description,
      reference: '',
      kind: 'interface',
      notes: '',
      question: '',
    }
  const patch = (fields: Partial<RenderBrief>) =>
    setDrafts((prev) => ({ ...prev, [current]: { ...draft, ...fields } }))
  const find = (id: string | null): Selection | undefined => {
    for (const r of rounds) {
      const match = r.options.find((o) => o.id === id)
      if (match) return { round: r, option: match }
    }
  }
  const approved = find(approval?.option ?? null)
  const parent = find(round?.parent ?? null)
  const isApproved = !!option && approval?.option === option.id
  const blocked = !!busy || item.archived
  const changed =
    draft.request !== round?.brief.request || draft.reference !== round?.brief.reference
  const canViewOptions =
    !!draft.request.trim() &&
    (!changed ||
      (!!state.prepared &&
        state.prepared.request === draft.request &&
        state.prepared.reference === draft.reference))
  const useOption = (index: number, id: string) => {
    selectRound(index)
    setPicks((prev) => ({ ...prev, [index]: id }))
  }
  function visit(target: number) {
    setError('')
    setCopied(false)
    go(target)
  }
  async function run(action: RenderAction) {
    if (!state || blocked) return
    setBusy(action.type)
    setError('')
    setCopied(false)
    try {
      const data = await api.render(item.id, { ...action, revision: state.revision })
      setState(data)
      if (action.type === 'prepare' && data.prepared) {
        patch({ ...data.prepared, notes: draft.notes })
        go(1)
      } else if (action.type === 'generate' || action.type === 'iterate') {
        selectRound(data.rounds.length - 1)
        if (action.type === 'iterate') setFeedback((prev) => ({ ...prev, [action.option]: '' }))
        go(2)
      } else if (action.type === 'withdraw') go(2)
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy('')
    }
  }
  async function copy() {
    try {
      const context = await api.context(item.id)
      if (context.approvedRender?.revision !== approval?.revision)
        throw Error('Approval changed. Refresh to copy the current context.')
      await navigator.clipboard.writeText(JSON.stringify(context, null, 2))
      setCopied(true)
    } catch (e) {
      setError(message(e))
    }
  }
  const provider = model ? (
    <small>
      {model.provider} / {model.modelId}
    </small>
  ) : (
    <button onClick={settings}>Choose a model in Settings</button>
  )
  const confirmNotes = isApproved ? approval.notes : option ? (notes[option.id] ?? '') : ''
  const status =
    busy === 'prepare'
      ? 'Preparing brief…'
      : busy === 'generate' || busy === 'iterate'
        ? 'Generating previews…'
        : 'Saving…'
  return (
    <div className="scroll renders" ref={scroll}>
      <nav className="render-steps" aria-label="Render steps">
        {steps.map((name, i) => (
          <button
            key={name}
            aria-current={step === i ? 'step' : undefined}
            className={i < step ? 'done' : ''}
            disabled={!!busy || step === i || (i === 1 && !canViewOptions) || (i >= 2 && !round)}
            onClick={() => visit(i)}
          >
            <span aria-hidden="true">{i < step ? <Check /> : i + 1}</span>
            {name}
          </button>
        ))}
      </nav>
      {alert}
      {busy && <output>{status}</output>}
      {item.archived && <output>Archived · Restore to make changes</output>}
      {step === 0 && (
        <section className="render-form brief">
          <h1>What do you want to explore?</h1>
          <label>
            Render description
            <textarea
              rows={4}
              maxLength={8000}
              readOnly={blocked}
              value={draft.request}
              onChange={(e) => patch({ request: e.target.value })}
            />
          </label>
          <details open={draft.reference ? true : undefined}>
            <summary>Add project context</summary>
            <label>
              Reference notes
              <textarea
                rows={3}
                maxLength={4000}
                readOnly={blocked}
                value={draft.reference}
                onChange={(e) => patch({ reference: e.target.value })}
              />
            </label>
          </details>
          <div className="row">
            {provider}
            <button
              className="primary"
              disabled={blocked || !draft.request.trim() || !model}
              onClick={() =>
                canViewOptions
                  ? visit(1)
                  : model &&
                    void run({
                      type: 'prepare',
                      request: draft.request,
                      reference: draft.reference,
                      model,
                    })
              }
            >
              Prepare brief <ArrowRight />
            </button>
          </div>
        </section>
      )}
      {step === 1 && (
        <section className="render-form">
          <h1>Render options</h1>
          <div className="render-source">
            <small>Request</small>
            {draft.request}
            {draft.reference && (
              <>
                <small>Reference notes</small>
                {draft.reference}
              </>
            )}
          </div>
          <fieldset disabled={blocked}>
            <legend>Render type</legend>
            <div className="render-types">
              {(Object.keys(renderTypes) as RenderKind[]).map((kind) => {
                const illustration = new URL(`./render-types/${kind}.svg`, import.meta.url)
                return (
                  <label key={kind}>
                    <input
                      type="radio"
                      name="render-type"
                      checked={draft.kind === kind}
                      onChange={() => patch({ kind })}
                    />
                    <img alt="" src={illustration.href} />
                    {renderTypes[kind]}
                  </label>
                )
              })}
            </div>
          </fieldset>
          <label>
            {draft.question && <p>{draft.question}</p>}Design notes (optional)
            <textarea
              rows={3}
              maxLength={4000}
              readOnly={blocked}
              placeholder="What should the renders include or avoid?"
              value={draft.notes}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </label>
          <div className="row">
            {provider}
            <button
              className="primary"
              disabled={blocked || !model || !draft.request.trim()}
              onClick={() => model && void run({ type: 'generate', model, brief: draft })}
            >
              {round ? 'Start new round' : 'Generate 4 previews'} <ArrowRight />
            </button>
          </div>
        </section>
      )}
      {step === 2 && round && option && (
        <div className="render-workspace">
          <section>
            <h2>{renderTypes[round.brief.kind]}</h2>
            {round.feedback && <p className="render-guidance">“{round.feedback}”</p>}
            <div className="render-grid">
              {round.options.map((o) => (
                <button
                  key={o.id}
                  aria-pressed={o === option}
                  disabled={!!busy}
                  onClick={() => useOption(current, o.id)}
                >
                  <Preview option={o} images={images} />
                  <span className="row">
                    <strong>{o.title}</strong>
                    {approval?.option === o.id && <small className="approved">✓ Approved</small>}
                    {o === option && <Check />}
                  </span>
                  <small>{o.detail}</small>
                </button>
              ))}
            </div>
          </section>
          <section className="render-controls">
            <div className="row">
              <h2>{option.title}</h2>
              <button onClick={() => setZoom(true)}>
                Full size <ArrowUpRight />
              </button>
            </div>
            <details>
              <summary>Round details</summary>
              <p>{round.brief.request}</p>
              {round.brief.reference && <p>{round.brief.reference}</p>}
              {round.brief.question && <p>{round.brief.question}</p>}
              {round.brief.notes && <p>{round.brief.notes}</p>}
              {round.feedback && <p>{round.feedback}</p>}
              <small>
                {round.model.provider} / {round.model.modelId}
              </small>
              {parent && (
                <button
                  disabled={!!busy}
                  onClick={() => useOption(parent.round.number - 1, parent.option.id)}
                >
                  <GitFork />
                  From {label(parent)}
                </button>
              )}
            </details>
            <hr />
            <label>
              Feedback
              <textarea
                rows={4}
                readOnly={blocked}
                maxLength={1500}
                value={feedback[option.id] ?? ''}
                onChange={(e) => setFeedback({ ...feedback, [option.id]: e.target.value })}
              />
            </label>
            {(!model ||
              model.provider !== round.model.provider ||
              model.modelId !== round.model.modelId) &&
              provider}
            <button
              className="primary"
              disabled={blocked || !model}
              onClick={() =>
                model &&
                void run({
                  type: 'iterate',
                  model,
                  option: option.id,
                  feedback: feedback[option.id] ?? '',
                })
              }
            >
              Generate next round <ArrowRight />
            </button>
            <hr />
            <button disabled={!!busy} onClick={() => visit(3)}>
              {isApproved ? 'View approval' : approval ? 'Review replacement' : 'Review & approve'}
            </button>
            {approved && !isApproved && (
              <button
                disabled={!!busy}
                onClick={() => {
                  useOption(approved.round.number - 1, approved.option.id)
                  visit(3)
                }}
              >
                View current approval
              </button>
            )}
            {rounds.length > 1 && (
              <section className="render-history">
                <h2>Rounds</h2>
                <div ref={list}>
                  {rounds.map((r, index) => {
                    const source = find(r.parent)
                    return (
                      <button
                        key={r.number}
                        disabled={!!busy}
                        aria-current={index === current ? 'true' : undefined}
                        onClick={() => selectRound(index)}
                      >
                        <span className="render-mini" aria-hidden="true">
                          {r.options.map((o) => (
                            <Preview key={o.id} option={o} images={images} />
                          ))}
                        </span>
                        <span>
                          <strong>Round {r.number}</strong>
                          <small>{source ? 'From ' + label(source) : 'From brief'}</small>
                        </span>
                        {approved?.round === r && <small className="approved">✓ Approved</small>}
                      </button>
                    )
                  })}
                </div>
              </section>
            )}
          </section>
        </div>
      )}
      {step === 3 && option && round && (
        <section className="render-form render-approval">
          <div className="row">
            <h1>{label({ option, round })}</h1>
            {isApproved && <strong className="approved">✓ Approved</strong>}
          </div>
          <button className="render-proof" aria-label="Full size" onClick={() => setZoom(true)}>
            <Preview option={option} images={images} />
          </button>
          <label>
            Implementation notes
            <textarea
              rows={3}
              maxLength={2000}
              readOnly={blocked || isApproved}
              value={confirmNotes}
              onChange={(e) => setNotes({ ...notes, [option.id]: e.target.value })}
            />
          </label>
          {isApproved ? (
            <div className="row">
              <button disabled={blocked} onClick={() => void run({ type: 'withdraw' })}>
                Withdraw approval
              </button>
              <button className="primary" onClick={() => void copy()}>
                <Copy />
                {copied ? 'Copied' : 'Copy context'}
              </button>
            </div>
          ) : (
            <div className="row">
              {approved && <p>Replaces {label(approved)}</p>}
              <div className="spacer" />
              <button
                className="primary"
                disabled={blocked || !images[option.id]}
                onClick={() =>
                  void run({ type: 'approve', option: option.id, notes: confirmNotes })
                }
              >
                {approval ? 'Replace approval' : 'Approve render'}
                <Check />
              </button>
            </div>
          )}
        </section>
      )}
      {zoom && option && round && (
        <Zoom
          selection={{ option, round }}
          parent={parent}
          images={images}
          close={() => setZoom(false)}
        />
      )}
    </div>
  )
}
