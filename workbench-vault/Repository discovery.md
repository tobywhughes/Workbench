# Repository discovery

## Decision

Use a fixed pi durable task with no model provider. The ranking is repeatable, fast and offline. The CLI supplies the data and persists the result. The task never runs a model-generated shell command.

## Phases

1. **Inventory** calls `show` and `repos`. Checkpoint the description and catalog together.
2. **Rank** splits camel case and tokenizes words. Ignore common task words. Give a matching name token three points and a matching metadata token one. A token counts once. Order positive scores descending, then break ties by repository ID.
3. **Save** calls the CLI's internal `propose` operation. Replace the proposal with the ranked IDs, scores and evidence. Replaying this step is safe.

Reopening `suggest ID` reuses the last unfinished task. After a terminal outcome it starts a fresh task. SQLite releases the scheduler lock on process exit. If the catalog changed after the inventory checkpoint, rerun discovery after the resumed task finishes to use the latest data.

## Limits

Registration captures package name, description and keywords from a root package.json if present. Explicit hints replace that metadata. A repository without hints still matches its directory name. Exact tokens miss synonyms and can over-select related projects. Review the proposed list before attaching. A future ranker can keep these phase boundaries and return evidence for each candidate.

Related notes include [[Architecture]] and [[Roadmap]].
