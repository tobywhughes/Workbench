# Roadmap

## First slice

- [x] Persist and archive work items across the desktop and CLI.
- [x] Checkpoint repository discovery with pi durable.
- [x] Review proposals and create isolated Git worktrees.
- [x] Open named herdr sessions and local shells.
- [x] Make the CLI usable from agent skills.
- [x] Open a coordinator space and a separate herdr space for each checkout.

## Next experiments

- [ ] Try the [[Renders]] review loop with a real work item and inspect the approved context from the coordinator space.
- [ ] Surface agent states and pending questions in the sidebar. Determine how to handle stale or disconnected sessions.
- [ ] Evaluate repository recall with a small set of real multi-repo descriptions. Compare explicit aliases and optional model-assisted ranking against [[Repository discovery]].
- [ ] Detect moved or missing checkouts and offer repair. Require a dirty-tree check before any cleanup flow.
- [ ] Package signed desktop builds with a strategy for the Node PTY host, CLI and supported herdr versions.

## Open decisions

Should worktrees start at the current checkout's HEAD or a configurable base ref? Should archiving optionally detach terminal clients? How should a future work item link to a pull request without treating it as a locally owned resource?

See [[Work item design]] for the current behavior.
