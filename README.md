# Workbench

Workbench groups a description, Git worktrees and a named herdr session into a work item. The Electron app, CLI and agent skills share the same local data.

I built Workbench for my own workflow and haven’t designed it for broad use. I’m sharing it publicly in case any of the ideas are useful to others. If you’d like to use it yourself, I’m open to supporting a wider range of workflows.

![Workbench’s main view with recent work items in the sidebar and a form to describe a new task](docs/workbench.png)

## Run the desktop

Use Node.js 24.11 or newer, npm and Git. Install the [herdr CLI](https://github.com/herdrdev/herdr) for persistent terminal sessions. Without it the desktop uses a local shell.

```sh
npm ci
npm start
```

Open **Repositories** and add a trusted local Git repository with at least one commit. Describe the work and press Enter. Review the matches in **Orchestrator**, create the selected worktrees, then open **Terminal**.

Each new herdr session starts with a focused `coordinator` space in `~/.workbench/worktrees/<item-id>/` and one separate space per checkout. Each checkout space uses the repository name and starts in its worktree. Reopening from the desktop or `workbench session ITEM_ID` keeps existing shells and adds missing spaces. Use the terminal picker for a local shell in a single checkout.

Set `WORKBENCH_HERDR` to an absolute executable path or `off` to force local shells. By default Workbench checks PATH and then an optional portable executable in `.workbench/herdr/` in this checkout. The portable copy is ignored by Git. The first Electron launch may download its runtime.

## Orchestrator model

Open **Settings → Orchestrator**, choose a Pi provider and model, then **Save**. This Workbench preference applies to future repository discovery across all work items in the same data directory. Use **Find matches** to refresh an existing proposal. It leaves Pi's default model unchanged.

Open **Settings → Providers → Add provider** to search Pi's providers. Use an API key or follow the provider's sign-in prompts. New Anthropic connections use an Anthropic Console API key. Saving credentials does not test them or make an inference request.

Workbench uses Pi's shared agent directory (`~/.pi/agent` or `PI_CODING_AGENT_DIR`). Updating a key or confirming **Remove from Pi** changes that profile for every app using it. Environment credentials and custom credentials in `models.json` are read-only here. They can become active again when a saved credential is removed. Restart Workbench after changing environment variables. Workbench does not load Pi agent extensions.

**Local matching** is the offline default. With a model selected, Workbench sends the description, repository names and hints to that provider to generate a title and recommend repositories. When ownership is unclear the model can request a local search of up to five registered repositories. The provider receives relative filenames and top-level entries. Source text and absolute checkout paths stay local.

The review shows suggested repositories preselected. Use **Show all repositories** to add missed matches. Creating worktrees always requires a separate action. The original description stays searchable alongside the generated title.

The **Activity log** at the bottom of Orchestrator shows discovery progress, searches, matching filenames, the model's summary and recommendations, and worktree creation. Click its header to collapse it. Scroll up to pause automatic scrolling and return to the bottom to follow new output. Workbench keeps the latest 200 events per item locally. Read them from the CLI with `workbench activity ITEM_ID`.

The CLI shares the same setting. Use `workbench models` to list available choices, `workbench model` to inspect the selection, `workbench model PROVIDER MODEL_ID` to change it and `workbench model local` to return to offline matching.

## Renders

![Workbench comparing four line graphs from the desktop test provider with round history in the right pane](docs/renders.png)

Open **Renders** on an existing item. No checkout is required. Opening the tab reads local history without contacting a model.

In **Settings → Renders**, choose a provider and model for briefs and previews across all work items. The default **Use orchestrator model** follows the selection under **Settings → Orchestrator**. If you prefer local repository matching, choose a separate render model. Existing rounds keep their original model details.

Use `workbench render-model PROVIDER MODEL_ID` to save a selection from the CLI and `workbench render-model inherit` to follow the orchestrator again. `workbench render-model` returns the saved override or `null` when inherited.

1. Edit the description for this design and optionally paste reference notes. **Prepare brief** sends these fields to the selected provider. Review the suggested render type and answer any question in **Design notes**.
2. **Generate 4 previews** sends the brief and notes to the provider. Workbench draws four 1200 × 720 SVGs from the model’s drawing commands. Choose a model that can return long JSON responses.
3. Select a preview and give feedback. **Generate next round** includes the selected SVG when you supply feedback. The model decides whether to refine it or start fresh. Blank feedback starts from the latest generated brief. Reopen any round to branch from it. **Full size** can compare refinements with their source.
4. **Review & approve** lets you add implementation notes. **Copy context** copies the original request, linked trees, selected SVG path and notes. The coordinator can also read `workbench context ITEM_ID`. Approval never sends input to a shell. A running agent must read context again after a replacement or withdrawal.

The tab sends only entered text and the selected preview for render requests. It does not search your checkouts. Each generation can incur provider charges. Completed briefs, rounds and approvals persist under `WORKBENCH_HOME`. Unsubmitted edits last until the desktop reloads.

## Desktop development

Run `npm run dev` from the monorepo root. Save your edits, then press **r** in the terminal that launched Workbench to restart Electron. No Enter key is needed. Press **q** or **Ctrl+C** to quit. These shortcuts leave the app's embedded terminal free for normal typing.

For automatic updates, run `npm run dev:hot`. Vite refreshes React components and styles on save. Changes to the Electron main process, preload, terminal or provider worker, herdr executable lookup or color palette restart Electron. **r** also works in this mode.

A full restart clears unsent drafts and ends local shells. Named herdr sessions persist. `npm start` builds and runs the desktop without a development server.

## CLI

Run from the root with `npm run --silent wb --` or use `node /absolute/path/to/Workbench/workbench-cli/bin.ts` from elsewhere. The npm workspace exposes a `workbench` bin. To put it on PATH for other tools, run `npm link --workspace workbench-cli` after installation.

```sh
npm run --silent wb -- register "/path/to/checkout" "payments refunds"
npm run --silent wb -- create "Fix duplicate refunds"
npm run --silent wb -- suggest ITEM_ID
npm run --silent wb -- renders ITEM_ID
npm run --silent wb -- context ITEM_ID
npm run --silent wb -- repos
npm run --silent wb -- attach ITEM_ID REPO_ID
npm run --silent wb -- session ITEM_ID
```

Replace the IDs with the JSON values from the earlier commands. Use `list`, `show ITEM_ID`, `archive ITEM_ID` and `restore ITEM_ID` to manage work. Archive keeps files, Git branches and herdr sessions. The default data directory `~/.workbench` includes live checkouts. Set `WORKBENCH_HOME` to change it.

## Projects

All five npm workspaces use strict TypeScript. Node 24.11+ runs the CLI, durable workflows, workers and tests directly from `.ts` source. Use explicit `.ts` extensions for local Node imports and `import type` for types. Vite builds the React renderer and Electron main and preload scripts into `workbench/dist/`. Shared CLI results and desktop API types live in [contracts.ts](contracts.ts).

| Directory | Contents |
| --- | --- |
| [workbench](workbench/) | Electron [main process](workbench/src/main/), [preload bridge](workbench/src/preload/), [React renderer](workbench/src/renderer/) and [Node workers](workbench/src/workers/) |
| [workbench-durable](workbench-durable/) | Static [pi durable](https://www.npmjs.com/package/@earendil-works/pi-durable) flow for repository selection |
| [workbench-cli](workbench-cli/) | JSON CLI and local SQLite store |
| [workbench-skills](workbench-skills/) | Installable agent skills |
| [workbench-vault](workbench-vault/Home.md) | Open this folder as an Obsidian vault |

Repository discovery never creates worktrees without a separate attach action. See [the flow design](workbench-vault/Repository%20discovery.md).

## Agent skills

Run `npx skills add ./workbench-skills --list` to preview. Install with `npx skills add ./workbench-skills`, or supply the absolute path to that folder from another project. The skills need access to the CLI and the same state directory as the desktop.

## Verification

- `npm run lint` runs type-aware Oxlint with correctness, React and accessibility checks. The test override allows Node's `test()` registrations while checking other promises.
- `npm run format` applies Oxfmt to TypeScript, TSX and CSS. Use `npm run format:check` for a read-only check, or `npm run fix` to apply safe lint fixes and format the code.
- `npm run typecheck` checks the Node code, tests and browser renderer. Use `npm run typecheck -w workbench-cli` to check a single workspace.
- `npm run check` checks linting, formatting and types, runs the tests (including skill metadata and vault links) and builds the desktop.
- `npm run test:desktop` launches Electron with temporary repositories and a local shell. Set `WORKBENCH_TEST_HERDR=1` to exercise a disposable named herdr session instead. This requires a desktop session and herdr on the machine.

This is a source checkout for development. Distribution packaging and automatic cleanup of worktrees are still planned.
