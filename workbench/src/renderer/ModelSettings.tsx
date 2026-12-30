import type { ModelCatalog, ModelScope } from '../../../contracts.ts'
import { useEffect, useState } from 'react'
import { Check, RefreshCw } from 'lucide-react'

export function ModelSettings({ scope }: { scope: ModelScope }) {
  const renders = scope === 'renders'
  const key = renders ? 'renderModel' : 'model'
  const [catalog, setCatalog] = useState<ModelCatalog>()
  const [provider, setProvider] = useState('')
  const [id, setId] = useState('')
  const [busy, setBusy] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    if (busy !== 'loading') return
    let active = true
    window.workbench
      .models()
      .then((data) => {
        if (!active) return
        setCatalog(data)
        setProvider(data[key]?.provider ?? '')
        setId(data[key]?.modelId ?? '')
      })
      .catch(() => {
        if (active) setError('Could not load providers. Check your Pi configuration and refresh.')
      })
      .finally(() => {
        if (active) setBusy('')
      })
    return () => {
      active = false
    }
  }, [busy, key])

  function refresh() {
    setBusy('loading')
    setError('')
  }

  const providers = [...new Set(catalog?.models.map((m) => m.provider))].sort()
  const models = catalog?.models.filter((m) => m.provider === provider) ?? []
  const unavailable = !!provider && !!id && !models.some((m) => m.modelId === id)
  const saved = catalog?.[key]
  const changed = provider !== (saved?.provider ?? '') || id !== (saved?.modelId ?? '')
  const inherited = renders && !provider

  function status() {
    if (busy === 'loading') return 'Loading Pi providers…'
    if (changed) return 'Applies on the next request'
    if (!catalog) return ''
    if (saved) return 'Saved for all work items'
    if (!renders) return 'Local matching enabled'
    return catalog.model
      ? `${catalog.model.provider} / ${catalog.model.modelId}`
      : 'No model selected'
  }

  async function save() {
    if (!catalog) return
    setBusy('saving')
    setError('')
    try {
      const { model } = await window.workbench.setModel(
        provider ? { provider, modelId: id } : null,
        scope,
      )
      setCatalog({ ...catalog, [key]: model })
    } catch {
      setError('Could not save this selection. Refresh providers and try again.')
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="model-settings">
      <div className="row">
        <strong className="grow">{renders ? 'Briefs and previews' : 'Repository discovery'}</strong>
        <button title="Refresh Pi providers" disabled={!!busy} onClick={refresh}>
          <RefreshCw className={busy === 'loading' ? 'spin' : ''} />
        </button>
      </div>
      {catalog && (
        <>
          <label>
            Provider
            <select
              disabled={!!busy}
              value={provider}
              onChange={(e) => {
                setProvider(e.target.value)
                setId('')
                setError('')
              }}
            >
              <option value="">{renders ? 'Use orchestrator model' : 'Local matching'}</option>
              {provider && !providers.includes(provider) && <option disabled>{provider}</option>}
              {providers.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          {provider && (
            <label>
              {renders ? 'Render model' : 'Orchestrator model'}
              <select disabled={!!busy} value={id} onChange={(e) => setId(e.target.value)}>
                <option value="" disabled>
                  Choose a model
                </option>
                {unavailable && <option disabled>{id}</option>}
                {models.map((m) => (
                  <option key={m.modelId} value={m.modelId}>
                    {m.name === m.modelId ? m.name : m.name + ' · ' + m.modelId}
                  </option>
                ))}
              </select>
            </label>
          )}
          {renders ? (
            <small>
              {inherited && !catalog.model
                ? 'The orchestrator uses local matching. Choose a provider to generate renders.'
                : 'Render requests share your brief, reference notes, feedback and selected preview.'}
            </small>
          ) : (
            <small>
              {provider
                ? 'Discovery shares the description, repository names, hints and matching filenames.'
                : 'Match repositories offline.'}
            </small>
          )}
          {catalog.warning && <small>{catalog.warning}</small>}
          {(!providers.length || unavailable) && (
            <small>
              {renders
                ? 'Add a connection in Providers or choose another model.'
                : 'Add a connection in Providers or use local matching.'}
            </small>
          )}
        </>
      )}
      {error && <small role="alert">{error}</small>}
      <div className="row">
        <output>{status()}</output>
        <button
          className="primary"
          disabled={!!busy || !changed || unavailable || (!!provider && !id)}
          onClick={save}
        >
          <Check />
          {busy === 'saving' ? 'Saving…' : 'Save'}
        </button>
      </div>
    </section>
  )
}
