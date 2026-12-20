declare module '*.css'
type Repo = { id: string; name: string; path: string; hints: string }
type Tree = Omit<Repo, 'hints'> & { branch: string }
type Item = {
  id: string; title: string; description: string; session: string; directory: string; created: string
  archived: boolean; trees: Tree[]; proposal: { id: string; terms: string[]; score: number; reason?: string }[] | null
}
type ModelChoice = { provider: string; modelId: string }
type AuthMethod = 'oauth' | 'api_key'
type Provider = {
  id: string; name: string; method?: AuthMethod; methods: AuthMethod[]; source: string | null; stored: boolean
}
type ProviderPrompt = {
  type: 'prompt'; input: 'select' | 'secret' | 'manual_code' | 'text'; token: number
  message: string; placeholder?: string; options?: { id: string; label: string }[]
}
type ProviderEvent = ProviderPrompt | { type: 'catalog'; providers: Provider[]; warning: string | null }
  | { type: 'browser'; host: string; code?: string } | { type: 'info' | 'error'; message: string } | { type: 'cancelled' }
type ProviderRequest = { type: 'change'; id: string; action: AuthMethod | 'disconnect' }
  | { type: 'browser' | 'cancel' } | { type: 'answer'; token: number; value: string }
type ModelCatalog = { model: ModelChoice | null; models: (ModelChoice & { name: string })[]; warning: string | null }
type Snapshot = { items: Item[]; repos: Repo[]; herdr: boolean }
type TerminalInfo = { session: string; cwd: string }
type ActivityEntry = { seq: number; time: number; kind: string; message: string }
interface Window {
  workbench: {
    providers(request: ProviderRequest): void
    onProvider(callback: (event: ProviderEvent) => void): () => void
    activity(id: string): Promise<ActivityEntry[]>
    onActivity(callback: (id: string, entry: ActivityEntry) => void): () => void
    models(): Promise<ModelCatalog>
    setModel(model: ModelChoice | null): Promise<{ model: ModelChoice | null }>
    snapshot(): Promise<Snapshot>
    register(): Promise<Repo | undefined>
    create(description: string): Promise<Item>
    suggest(id: string): Promise<Item>
    attach(id: string, ids: string[]): Promise<Item>
    archive(id: string, archived: boolean): Promise<Item>
    reveal(id: string, repo: string): Promise<void>
    terminal(id: string, repo: string, cols: number, rows: number): Promise<TerminalInfo>
    input(id: string, data: string | { cols: number; rows: number }): void
    close(id: string): void
    listen(callback: (id: string, message: { exit?: boolean; data?: string; error?: string }) => void): () => void
  }
}
