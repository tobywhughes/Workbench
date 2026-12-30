# Architecture

## Boundaries

| Project | Responsibility |
| --- | --- |
| workbench | Electron main process, sandboxed React UI, xterm.js and a Node PTY worker |
| workbench-cli | Work item data, repository catalog, Git operations and interactive session launch |
| workbench-durable | Pi durable task definitions and their persisted progress |
| workbench-skills | Agent instructions for the JSON CLI |
| workbench-vault | Design decisions and plans |

The preload exposes specific actions. The main process resolves a stored item and tree before opening a terminal or folder. It calls the CLI with an argument array. A separate Node process hosts node-pty, so its native bindings match the installed Node version.

## Local storage

The default state directory is `~/.workbench`. Set `WORKBENCH_HOME` to the same absolute directory for every client to share an alternative store.

- `workbench.sqlite` contains items, registered sources, proposals and linked trees.
- `flows/<item>/discovery.sqlite` contains the pi durable task history. The adjacent scheduler database serializes writers per item.
- `flows/<item>/renders.sqlite` records brief and generation tasks independently of discovery. A separate render lock serializes updates for that item.
- `renders/<item>/<option>.svg` holds the immutable artwork. The `renders` table in `workbench.sqlite` tracks the prepared brief, round history, file digests and current approval.
- `flows/<item>/herdr.sqlite` provides a per-item lock so simultaneous desktop and CLI launches can share one set of spaces.
- `worktrees/<item>/<name>-<suffix>` contains actual checkouts. Each source gets a branch named `workbench/<item>` from its HEAD.

Git owns the checkouts and herdr owns its server state. Back up local data accordingly. Deleting this directory can discard uncommitted work.

Both the desktop and `workbench session` use the CLI's session setup. It starts a named headless server if necessary, creates the coordinator space and fills in missing worktree spaces before attaching the interactive client. The desktop calls `workbench prepare-session ID` for this step so it can run the client in its own PTY.

## Failure handling

A batch of Git operations can partially succeed. The CLI validates the selected IDs first, then records each checkout separately. A retry skips linked trees. If Git finished but the process died before recording a link, the CLI checks the existing directory's repository, branch and root before adopting it. A branch conflict is left for the user to resolve.

The desktop also reloads on focus. A missing herdr executable enables local shells. These do not have herdr's persistence. A CLI session launch requires herdr.

See [[Work item design]] and [[Repository discovery]].
