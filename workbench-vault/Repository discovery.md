# Repository discovery

## Decision

Use a fixed Pi Durable task. Settings selects offline matching by default or a model from Pi's provider runtime. Workbench stores only the selected provider and model IDs in its database. Pi handles authentication. The CLI supplies the data and persists the result. The task never runs a model-generated shell command.

## Phases

1. **Inventory** calls `show` and `repos`. Checkpoint the description, catalog and model selection together.
2. **Rank** uses local word overlap or a single model call. Locally, a matching name token scores three points and a metadata token scores one. In model mode, send the description and numbered repository names and hints. Validate the returned indices and reasons before mapping them back to stored IDs. Invalid results and provider failures leave the previous proposal intact.
3. **Save** calls the CLI's internal `propose` operation. Replace the proposal with the ranked IDs, scores and evidence. Replaying this step is safe.

Reopening `suggest ID` reuses the last unfinished task. After a terminal outcome it starts a fresh task. SQLite releases the scheduler lock on process exit. If the catalog changed after the inventory checkpoint, rerun discovery after the resumed task finishes to use the latest data.

## Limits

Registration captures package name, description and keywords from a root package.json if present. Explicit hints replace that metadata. Exact tokens can miss synonyms. A model can infer relevance incorrectly. Review the proposed list before attaching.

Related notes include [[Architecture]] and [[Roadmap]].
