# Workbench agent guidance

## Commit and push by default

Before your final response, commit the work you did in this turn and push it
unless the user asks to keep it local. This applies across the monorepo,
including documentation and configuration changes.

- Check `git status --short` before editing. Preserve unrelated work, including
  changes someone else already staged.
- Run checks appropriate to the change and review the diff. Stage only your
  changes and create a new commit with a descriptive message.
- Review outgoing commits and push the current branch to its upstream. If the
  branch has no upstream, use the same branch name on origin and set tracking.
  Do not publish unrelated local commits, amend earlier commits or force-push
  unless the user explicitly asks.
- Verify the commit, push and working tree. Include the short commit hash and
  push status in your final response. If blocked, explain why and what remains
  uncommitted or unpushed.
- For a read-only turn, skip both the commit and push.
