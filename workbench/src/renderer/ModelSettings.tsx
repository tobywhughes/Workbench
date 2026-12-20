import type { ModelCatalog } from '../../../contracts.ts'
import { useEffect, useState } from 'react'
import { Check, RefreshCw } from 'lucide-react'

export function ModelSettings() {
  const [catalog, setCatalog] = useState<ModelCatalog>()
  const [provider, setProvider] = useState('')
  const [id, setId] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  async function refresh() {
    setBusy('loading')
    setError('')
    try {
      const data = await window.workbench.models()
      setCatalog(data)
      setProvider(data.model?.provider ?? '')
      setId(data.model?.modelId ?? '')
    } catch {
      setError('Could not load providers. Check your Pi configuration and refresh.')
    } finally { setBusy('') }
  }
  useEffect(() => { refresh() }, [])

  const providers = [...new Set(catalog?.models.map(m => m.provider))].sort()
  const models = catalog?.models.filter(m => m.provider === provider) ?? []
  const unavailable = !!provider && !!id && !models.some(m => m.modelId === id)
  const changed = provider !== (catalog?.model?.provider ?? '') || id !== (catalog?.model?.modelId ?? '')

  async function save() {
    if (!catalog) return
    setBusy('saving')
    setError('')
    try {
      const { model } = await window.workbench.setModel(provider ? { provider, modelId: id } : null)
      setCatalog({ ...catalog, model })
    } catch {
      setError('Could not save this selection. Refresh providers and try again.')
    } finally { setBusy('') }
  }

  return <section className="model-settings">
    <div className="row">
      <strong className="grow">Repository discovery</strong>
      <button title="Refresh Pi providers" disabled={!!busy} onClick={refresh}>
        <RefreshCw className={busy === 'loading' ? 'spin' : ''}/>
      </button>
    </div>
    {catalog && <>
      <label>Provider
        <select disabled={!!busy} value={provider} onChange={e => {
          setProvider(e.target.value)
          setId('')
          setError('')
        }}>
          <option value="">Local matching</option>
          {provider && !providers.includes(provider) && <option disabled>{provider}</option>}
          {providers.map(p => <option key={p}>{p}</option>)}
        </select>
      </label>
      {provider && <label>Orchestrator model
        <select disabled={!!busy} value={id} onChange={e => setId(e.target.value)}>
          <option value="" disabled>Choose a model</option>
          {unavailable && <option disabled>{id}</option>}
          {models.map(m => <option key={m.modelId} value={m.modelId}>
            {m.name === m.modelId ? m.name : m.name + ' · ' + m.modelId}
          </option>)}
        </select>
      </label>}
      <small>{provider
        ? 'Pi uses the description, repository names and hints to title the task and suggest repositories. Local searches may share relative filenames. You approve worktree creation.'
        : 'Match names and keywords offline. Choose a Pi provider to use a model instead.'}</small>
      {catalog.warning && <small>{catalog.warning}</small>}
      {(!providers.length || unavailable) && <small>Add a connection in Providers or use local matching.</small>}
    </>}
    {error && <small role="alert">{error}</small>}
    <div className="row">
      <small role="status">{busy === 'loading' ? 'Loading Pi providers…' : changed ? 'Applies on the next discovery run' :
        catalog && (catalog.model ? 'Saved for all work items' : 'Local matching enabled')}</small>
      <button className="primary" disabled={!!busy || !changed || unavailable || (!!provider && !id)} onClick={save}>
        <Check/>{busy === 'saving' ? 'Saving…' : 'Save'}
      </button>
    </div>
  </section>
}
