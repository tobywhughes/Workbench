import type { AuthMethod, Provider, ProviderPrompt, ProviderEvent } from '../../../contracts.ts'
import { useEffect, useState } from 'react'
import {
  Aperture,
  Asterisk,
  Blocks,
  ChevronRight,
  ExternalLink,
  Github,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  Search,
  Server,
  Sparkle,
} from 'lucide-react'

const api = window.workbench
const marks = {
  'openai-codex': Aperture,
  openai: Aperture,
  anthropic: Asterisk,
  'github-copilot': Github,
  google: Sparkle,
  ollama: Server,
}

function Mark({ id }: { id: string }) {
  const Icon = Object.hasOwn(marks, id) ? marks[id as keyof typeof marks] : Blocks
  return <Icon aria-hidden="true" />
}

function Prompt({ prompt, submit }: { prompt: ProviderPrompt; submit: (value: string) => void }) {
  const [value, setValue] = useState('')
  if (prompt.options)
    return (
      <div className="provider-options">
        <p>{prompt.message}</p>
        {prompt.options.map((o) => (
          <button key={o.id} onClick={() => submit(o.id)}>
            {o.label}
            <ChevronRight />
          </button>
        ))}
      </div>
    )
  const secret = prompt.input === 'secret'
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit(value)
        setValue('')
      }}
    >
      <label>
        {prompt.message}
        <input
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- Move focus from the sign-in action to its prompt.
          autoFocus
          type={prompt.input === 'text' ? 'text' : 'password'}
          autoComplete="off"
          placeholder={prompt.placeholder}
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      {secret && value.trim().startsWith('!') && (
        <small>Enter a literal key. Shell commands are unsupported.</small>
      )}
      <button
        type="submit"
        className="primary"
        disabled={
          (!value.trim() && prompt.input !== 'text') || (secret && value.trim().startsWith('!'))
        }
      >
        {secret ? 'Save in Pi' : 'Continue'}
      </button>
    </form>
  )
}

export function Providers() {
  const [catalog, setCatalog] = useState<Provider[]>()
  const [selected, select] = useState<string>()
  const [search, filter] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [prompt, setPrompt] = useState<ProviderPrompt>()
  const [browser, setBrowser] = useState<Extract<ProviderEvent, { type: 'browser' }>>()
  const [info, setInfo] = useState('')
  const [error, setError] = useState('')

  useEffect(
    () =>
      api.onProvider((event) => {
        if (event.type === 'prompt') return setPrompt(event)
        if (event.type === 'browser') return setBrowser(event)
        if (event.type === 'info') return setInfo(event.message)
        setBusy(false)
        setBrowser(undefined)
        setPrompt(undefined)
        setInfo('')
        if (event.type === 'error') setError(event.message)
        if (event.type === 'catalog') {
          setCatalog(event.providers)
          setError(event.warning ?? '')
          select(
            (current) =>
              event.providers.find((p) => p.source && p.id === current)?.id ??
              event.providers.find((p) => p.source)?.id,
          )
        }
      }),
    [],
  )

  function choose(id?: string) {
    select(id)
    setConfirm(false)
    setError('')
    filter('')
  }

  function start(action: AuthMethod | 'disconnect') {
    if (!selected) return
    setConfirm(false)
    setBusy(true)
    setError('')
    api.providers({ type: 'change', id: selected, action })
  }

  if (!catalog)
    return (
      <div className="settings-page">
        {error ? <p role="alert">{error}</p> : <output>Loading Pi providers…</output>}
      </div>
    )

  const configured = catalog.filter((p) => p.source)
  const available = catalog.filter(
    (p) =>
      !p.source &&
      p.methods.length &&
      (p.name + ' ' + p.id).toLowerCase().includes(search.trim().toLowerCase()),
  )
  const provider = catalog.find((p) => p.id === selected)
  const external = provider?.source && !provider.stored
  const cloud = provider?.id === 'amazon-bedrock' || provider?.id === 'google-vertex'

  return (
    <div className="providers">
      <div className="provider-list">
        <div className="provider-rows">
          {configured.map((p) => (
            <button
              key={p.id}
              disabled={busy}
              aria-pressed={p.id === selected}
              onClick={() => choose(p.id)}
            >
              <Mark id={p.id} />
              <span className="ellipsis">{p.name}</span>
            </button>
          ))}
          {!configured.length && <small>No providers configured</small>}
        </div>
        <button disabled={busy} onClick={() => choose()}>
          <Plus />
          Add provider
        </button>
      </div>
      <section className="provider-details" aria-label="Provider configuration">
        {error && <div role="alert">{error}</div>}
        {!provider ? (
          <>
            <label className="provider-search">
              <Search />
              <input
                type="search"
                // oxlint-disable-next-line jsx-a11y/no-autofocus -- The provider picker opens ready to search.
                autoFocus
                aria-label="Search providers"
                placeholder="Search providers"
                value={search}
                onChange={(e) => filter(e.target.value)}
              />
            </label>
            {available.map((p) => (
              <button className="provider-choice" key={p.id} onClick={() => choose(p.id)}>
                <Mark id={p.id} />
                <span className="grow ellipsis">{p.name}</span>
                <ChevronRight />
              </button>
            ))}
            {!available.length && <small>No more matching providers.</small>}
          </>
        ) : (
          <>
            <h3>
              <Mark id={provider.id} />
              {provider.name}
            </h3>
            {provider.source && (
              <dl>
                <div>
                  <dt>Credentials</dt>
                  <dd>{provider.stored ? 'Managed by Pi' : provider.source}</dd>
                </div>
                <div>
                  <dt>Authentication</dt>
                  <dd>
                    {provider.method === 'oauth'
                      ? 'OAuth'
                      : cloud
                        ? 'Cloud credentials'
                        : 'API key'}
                  </dd>
                </div>
              </dl>
            )}
            {external ? (
              <small>
                Update these credentials in{' '}
                {provider.source === 'Pi · models.json' ? 'Pi’s models.json' : 'your environment'}.
              </small>
            ) : confirm ? (
              <div>
                <p>
                  Remove {provider.name} credentials from Pi? This also affects other apps using
                  this Pi profile.
                </p>
                <div className="provider-actions">
                  <button onClick={() => setConfirm(false)}>Cancel</button>
                  <button className="primary" onClick={() => start('disconnect')}>
                    Remove from Pi
                  </button>
                </div>
              </div>
            ) : busy ? (
              <>
                {browser && (
                  <div className="provider-browser">
                    <button onClick={() => api.providers({ type: 'browser' })}>
                      <ExternalLink />
                      Open {browser.host}
                    </button>
                    {browser.code && <code>{browser.code}</code>}
                  </div>
                )}
                {info && <output>{info}</output>}
                {prompt && (
                  <Prompt
                    key={prompt.token}
                    prompt={prompt}
                    submit={(value) => {
                      setPrompt(undefined)
                      api.providers({ type: 'answer', token: prompt.token, value })
                    }}
                  />
                )}
                {!browser && !prompt && !info && <output>Waiting for Pi…</output>}
                <button className="cancel-auth" onClick={() => api.providers({ type: 'cancel' })}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                {!provider.stored && <small>Credentials will be saved in your Pi profile.</small>}
                {provider.id === 'anthropic' && (
                  <small>API keys use Anthropic Console billing.</small>
                )}
                <div className="provider-actions">
                  {provider.stored && (
                    <button className="disconnect" onClick={() => setConfirm(true)}>
                      <LogOut />
                      Disconnect
                    </button>
                  )}
                  {provider.methods.map((method) => (
                    <button
                      key={method}
                      className={
                        method === (provider.method ?? provider.methods[0]) ? 'primary' : ''
                      }
                      onClick={() => start(method)}
                    >
                      {method === 'oauth' ? (
                        <>
                          <LogIn />
                          {provider.method === 'oauth' ? 'Sign in again' : 'Sign in'}
                        </>
                      ) : (
                        <>
                          <KeyRound />
                          {cloud
                            ? 'Configure credentials'
                            : provider.method === 'api_key'
                              ? 'Update key'
                              : 'Use API key'}
                        </>
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}
            {!provider.source && !busy && (
              <button className="back-providers" onClick={() => choose()}>
                Choose another provider
              </button>
            )}
          </>
        )}
      </section>
    </div>
  )
}
