---
name: workbench-repositories
description: Match a Workbench work item to registered local repositories, inspect the pi durable proposal, and create the selected Git worktrees with the Workbench CLI.
---

Use `workbench` on PATH or replace it with `node /absolute/path/to/Workbench/workbench-cli/bin.mjs`. Keep the desktop's `WORKBENCH_HOME` (default `~/.workbench`). Parse the JSON on stdout.

1. Run `workbench show ID` and `workbench repos`. Distinguish item IDs, repository IDs, source paths and existing worktree paths. For an explicitly requested new source, use `workbench register "PATH"`. An optional second argument supplies keywords in place of package metadata.
2. Check `workbench model` for the current selection. With a Pi model selected, discovery sends the description, repository names and hints to that provider. Run `workbench suggest ID` to start or resume discovery. Join `proposal[].id` to the catalog and review local `terms` or the model's `reason` against the requested work.
3. When the task authorizes checkout creation, pass the selected repository IDs to `workbench attach ID REPO_ID [REPO_ID ...]`. Omit the brackets. Include only the intended sources. Choose the primary repository first because the initial session starts in the first attached tree.
4. Verify `workbench show ID` and run `git -C "TREE_PATH" status --short --branch` for each new checkout. Use those paths for edits.

Each tree starts from its source HEAD. If a batch fails, earlier trees may already exist. Inspect the item before retrying. Leave conflicting branches and occupied directories intact.
