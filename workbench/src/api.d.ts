declare module '*.css'
type Repo = { id: string; name: string; path: string; hints: string }
type Tree = Omit<Repo, 'hints'> & { branch: string }
type Item = {
  id: string; title: string; description: string; session: string; directory: string; created: string
  archived: boolean; trees: Tree[]; proposal: { id: string; terms: string[]; score: number; reason?: string }[] | null
}
type ModelChoice = { provider: string; modelId: string }
type ModelCatalog = { model: ModelChoice | null; models: (ModelChoice & { name: string })[]; warning: string | null }
type Snapshot = { items: Item[]; repos: Repo[]; herdr: boolean }
type TerminalInfo = { session: string; cwd: string }
type ActivityEntry = { seq: number; time: number; kind: string; message: string }
interface Window {
  workbench: {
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
