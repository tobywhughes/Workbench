# Repository discovery

## Decision

Use a fixed Pi Durable task. Settings selects offline matching by default or a model from Pi's provider runtime. Workbench stores only the selected provider and model IDs in its database. Pi handles authentication. The CLI supplies the data and persists the result. The task never runs a model-generated shell command.

## Phases

1. **Inventory** calls `show` and `repos`. Checkpoint the description, catalog and model selection together.
2. **Rank** uses local word overlap or the selected Pi model. Locally, a name token scores three points and a metadata token scores one. The model receives the description and numbered repository names and hints. It can return a title and ranked matches immediately or request more evidence.
3. **Inspect** is optional. Workbench validates up to five catalog indices and five literal terms, then searches committed paths and text at HEAD with Git. Only bounded lists of top-level entries and relative filenames go back to the model. Checkpoint the evidence and return to Rank for a final decision. A second inspection request fails validation.
4. **Save** calls the CLI's internal `propose` operation. Commit the title and validated proposal together, preserving the description. Local runs preserve any previously generated title. Invalid responses and provider failures leave the previous result intact.

Rank excludes Codex commentary before parsing the answer. If validation fails, Workbench logs the validation issue and asks for a corrected response once within the same 90-second deadline. Only a validated response can trigger a search or save a proposal.

Reopening `suggest ID` reuses the last unfinished task. After a terminal outcome it starts a fresh task. SQLite releases the scheduler lock on process exit. If the catalog changed after the inventory checkpoint, rerun discovery after the resumed task finishes to use the latest data.

## Activity log

The CLI records timestamped events in the Workbench database and streams them to the desktop during discovery and checkout creation. The log keeps 200 events per work item across restarts. It includes search terms, a sample of matching relative filenames, and the model's user-facing title, summary and reasons. It excludes raw provider responses, hidden reasoning, credentials and file contents.

## Limits

Registration captures package name, description and keywords from a root package.json if present. Explicit hints replace that metadata. Exact tokens can miss synonyms. A model can infer relevance incorrectly. Review the proposed list before attaching.

Related notes include [[Architecture]] and [[Roadmap]].
