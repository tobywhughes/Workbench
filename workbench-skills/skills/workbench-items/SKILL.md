---
name: workbench-items
description: Find, inspect, create, archive or restore Workbench work items and locate their existing Git worktrees or named herdr sessions. Use for work tracked by the Workbench desktop app or CLI.
---

Run `workbench` on PATH or substitute `node /absolute/path/to/Workbench/workbench-cli/bin.mjs` throughout. Use the same `WORKBENCH_HOME` as the desktop (default `~/.workbench`). Read JSON from stdout. A nonzero exit means the operation failed.

- Use `workbench list` to resolve descriptions to stable IDs, including archived items. Disambiguate multiple plausible items before editing.
- Use `workbench show ID` for the full description, session and trees. For code changes, use the matching `trees[].path`. Check the branch and working state there. The registered repository path is the source checkout.
- For a requested new item, run `workbench create "description"` once. Save the returned ID. If the response was interrupted, check the list before retrying. Run `workbench suggest ID` for a repository proposal.
- In an interactive terminal, `workbench session ID` launches or attaches herdr. For a noninteractive handoff, give the session name and command. A saved session name alone says nothing about running processes.
- Use `workbench archive ID` or `workbench restore ID` for requested visibility changes. Archiving preserves worktrees, branches and the herdr session.

Report the item ID, relevant checkout paths and any unresolved setup. Do not infer permission to discard edits or stop agents from an archive request.
