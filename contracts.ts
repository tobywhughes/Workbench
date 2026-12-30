export type Repo = { id: string; name: string; path: string; hints: string }
export type Tree = Omit<Repo, 'hints'> & { branch: string }
export type Match = { id: string; terms: string[]; score: number; reason?: string }
export type Item = {
  id: string
  title: string
  description: string
  session: string
  directory: string
  created: string
  archived: boolean
  trees: Tree[]
  proposal: Match[] | null
}
export type Log = (kind: string, message: string) => void
export type Inspection = {
  unavailable?: boolean
  roots?: string[]
  filenameMatches?: string[]
  contentMatches?: string[] | null
}
export type ModelChoice = { provider: string; modelId: string }
export type ModelScope = 'orchestrator' | 'renders'
export type AuthMethod = 'oauth' | 'api_key'
export type Provider = {
  id: string
  name: string
  method?: AuthMethod
  methods: AuthMethod[]
  source: string | null
  stored: boolean
}
export type ProviderPrompt = {
  type: 'prompt'
  input: 'select' | 'secret' | 'manual_code' | 'text'
  token: number
  message: string
  placeholder?: string
  options?: { id: string; label: string }[]
}
export type ProviderEvent =
  | ProviderPrompt
  | { type: 'catalog'; providers: Provider[]; warning: string | null }
  | { type: 'browser'; host: string; code?: string }
  | { type: 'info' | 'error'; message: string }
  | { type: 'cancelled' }
export type ProviderRequest =
  | { type: 'change'; id: string; action: AuthMethod | 'disconnect' }
  | { type: 'browser' | 'cancel' }
  | { type: 'answer'; token: number; value: string }
export type ProviderWorkerEvent =
  | Exclude<ProviderEvent, { type: 'browser' }>
  | { type: 'browser'; url: string; code?: string }
export type ModelCatalog = {
  model: ModelChoice | null
  renderModel: ModelChoice | null
  models: (ModelChoice & { name: string })[]
  warning: string | null
}
export type Snapshot = { items: Item[]; repos: Repo[]; herdr: boolean }
export type TerminalInfo = { session: string; cwd: string }
export type ActivityEntry = { seq: number; time: number; kind: string; message: string }

export const renderTypes = {
  interface: 'Interface',
  component: 'Component',
  flow: 'User flow',
  diagram: 'Diagram',
  chart: 'Data visualization',
  graphic: 'Graphic design',
} as const
export type RenderKind = keyof typeof renderTypes
export type RenderBrief = {
  request: string
  reference: string
  kind: RenderKind
  question: string
  notes: string
}
export type RenderOption = {
  id: string
  title: string
  detail: string
  digest: string
}
export type RenderRound = {
  number: number
  brief: RenderBrief
  model: ModelChoice
  parent: string | null
  feedback: string
  options: RenderOption[]
}
export type RenderApproval = { option: string; notes: string; revision: number }
export type RenderState = {
  revision: number
  model: ModelChoice | null
  prepared: RenderBrief | null
  rounds: RenderRound[]
  approval: RenderApproval | null
}
export type RenderAction =
  | { type: 'prepare'; request: string; reference: string; model: ModelChoice }
  | { type: 'generate'; brief: RenderBrief; model: ModelChoice }
  | { type: 'iterate'; option: string; feedback: string; model: ModelChoice }
  | { type: 'approve'; option: string; notes: string }
  | { type: 'withdraw' }
export type RenderRequest = RenderAction & { revision: number }
export type ItemContext = Pick<Item, 'id' | 'description' | 'trees'> & {
  approvedRender:
    | (RenderApproval & {
        round: number
        title: string
        path: string
        width: number
        height: number
      })
    | null
}

export type CliResults = {
  list: Item[]
  create: Item
  show: Item
  context: ItemContext
  renders: RenderState
  render: RenderState
  'render-images': Record<string, string | null>
  register: Repo
  repos: Repo[]
  models: ModelCatalog
  model: { model: ModelChoice | null }
  'render-model': { model: ModelChoice | null }
  activity: ActivityEntry[]
  inspect: Inspection
  attach: Item
  suggest: Item
  propose: Item
  archive: Item
  restore: Item
  'prepare-session': TerminalInfo
}
export type WorkbenchApi = {
  providers(request: ProviderRequest): void
  onProvider(callback: (event: ProviderEvent) => void): () => void
  activity(id: string): Promise<ActivityEntry[]>
  onActivity(callback: (id: string, entry: ActivityEntry) => void): () => void
  models(): Promise<ModelCatalog>
  setModel(model: ModelChoice | null, scope: ModelScope): Promise<{ model: ModelChoice | null }>
  snapshot(): Promise<Snapshot>
  renders(id: string): Promise<RenderState>
  render(id: string, request: RenderRequest): Promise<RenderState>
  renderImages(id: string, round: number): Promise<CliResults['render-images']>
  context(id: string): Promise<ItemContext>
  register(): Promise<Repo | undefined>
  create(description: string): Promise<Item>
  suggest(id: string): Promise<Item>
  attach(id: string, ids: string[]): Promise<Item>
  archive(id: string, archived: boolean): Promise<Item>
  reveal(id: string, repo: string): Promise<void>
  terminal(id: string, repo: string, cols: number, rows: number): Promise<TerminalInfo | undefined>
  input(id: string, data: string | { cols: number; rows: number }): void
  close(id: string): void
  listen(
    callback: (id: string, message: { exit?: boolean; data?: string; error?: string }) => void,
  ): () => void
}
