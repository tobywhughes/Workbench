# Workbench agent guidance

## Commit every turn

Before your final response, commit the work you did in this turn. This applies
across the monorepo, including documentation and configuration changes.

- Check `git status --short` before editing. Preserve unrelated work, including
  changes someone else already staged.
- Run checks appropriate to the change and review the diff. Stage only your
  changes and create a new local commit with a descriptive message.
- Verify the commit and working tree. Include the short commit hash in your
  final response. If a commit is blocked, explain why and what remains uncommitted.
- For a read-only turn, skip the empty commit. Do not amend an earlier turn's
  commit or push unless the user asks.
