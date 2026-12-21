# Renders

**Design proposal** · [[Work item design]] · [[Roadmap]]

Put **Renders** between Orchestrator and Terminal on an existing work item. Start with the description the user already wrote. The goal is to answer “What should we build?” with one approved visual direction, the decisions behind it and enough detail to implement it. Work without a visual component can skip this tab entirely.

## Try the review loop

[Open the prototype](renders.html) in a browser. It replays the [[Catppuccin Workbench]] studies using saved screenshots. Feedback appears in round history. The demo uses preset results and simulates additional branches with contrast adjustments. Reloading clears the session.

![[renders-review.png]]

1. Start with “Give Workbench a theme inspired by the Twilight icon.” Choose which screens to compare.
2. Compare **Nightfall** and **Rosewood** with the same sample data. Pick Nightfall and ask for a darker workspace with a warmer primary action.
3. Refine **Eventide** again. Ask for flat surfaces and single-color borders. Inspect **Eventide Flat** in repository review and Terminal before approving.
4. Check the coordinator context. Try a fresh round or go back to an earlier option. The approved reference stays put until you explicitly replace it or withdraw approval.

## From description to first round

Opening the tab makes no model requests. **Prepare render brief** starts a separate flow. Repository discovery can still be running, and no worktree is required.

| What the flow can establish | What the user sees |
| --- | --- |
| Goal, target surface, audience and constraints already in the item | A short, editable brief with the original description available alongside it |
| Useful evidence in the selected project | Named sources, such as the current icon, theme file or a user-supplied screenshot, with the option to exclude any of them |
| A missing decision that would materially change the result | A focused question with a suggested answer and a way to supply another answer or accept the assumption |
| A detail that can safely vary | A visible assumption or a difference between options |

For the theme study, the icon supplies the colors. The user knows whether long terminal sessions matter. Ask which screens need to work together, then keep those screens, viewport and sample data constant across directions. Skip questions when the description already settles them. If there's no project context, offer to start from the description alone.

The brief shows the proposed number of options, what each will explore and which inputs will go to which provider. Let the user revise that plan before **Generate renders**. Keep repository access local by default. A reference must be included explicitly before its contents leave the machine.

### How the flow decides what to ask

Take a less specific request like “Make failed deployments easier to debug.” First identify the decision the user needs to make. Here the likely decision is where to go next after a failure. Check the available project references for a deployments list, a run detail view and an existing log viewer. Record which source supports each finding. If a reference is missing, leave the finding open.

If the entry point is still unclear, ask “Where do you first notice a failed deployment?” Offer the list, run details or another entry point. The answer changes the screen to design. If the user already said “from the deployments list,” skip that question. Explore an expanded row, a side panel and a dedicated detail page with the same failed run. Let the renders answer which layout works best.

After each answer, update the brief and recheck the remaining gaps. Stop asking when the next decision can be shown visually. If the user chooses **Use your judgment**, state the assumption in the brief so they can correct it later.

## Review and branch

Show the current round as a gallery. Each option has a stable name, a short account of what changed and one or more views. Switch the view for the whole gallery, or inspect an option at full size and toggle back to its parent. Keep round history and the current approval reachable from the gallery.

| Action | Input to the next step | What stays unchanged |
| --- | --- | --- |
| Select | One option for inspection | History and coordinator context |
| Refine selected | Brief, selected artifact, what to keep and requested changes | Parent and sibling options |
| New round | Brief and optional new guidance, with no parent image | All earlier rounds and their feedback |
| Approve | Exact option and views, reviewed implementation notes | Original description and other options |

Feedback belongs to the request that uses it. Keep “preserve the icon silhouette” on the chosen branch. Promote a constraint to the brief explicitly if it should apply to every future direction. A fresh round starts from that brief even if the gallery had an option selected. An earlier option can be refined at any time.

The [[Workbench icon studies]] follow the same pattern. Spellwriter led to Joinery, then four variations without the vise. For an icon, the comparable views could be a transparent original, the app header and a taskbar preview.

## What approval gives the coordinator

Show the exact handoff before confirmation. Allow one current approval per item. A new approval names the version it will replace. Withdrawal removes it from future context. Neither action rewrites a conversation already in progress.

> **Workbench theme · Round 3 · Eventide Flat**
>
> Keep the existing layout and Twilight icon. Use flat indigo surfaces, apricot primary actions, orchid active tabs and mint repository matches. Remove the glow behind the icon.
>
> Check the new item screen, repository review and terminal against the three approved images at 1240 × 860. Preserve contrast for long terminal sessions.

The proposed CLI read, `workbench context ITEM_ID`, returns the original request, linked trees and either `approvedRender: null` or the approved revision, notes and local artifact paths with view names and dimensions. Resolve the approval from the item ID on every read. Exclude drafts, alternatives, provider prompts and raw discussion. Report a missing approved image by name instead of silently substituting a newer candidate.

Today the coordinator space starts a shell. First expose **Copy context** and teach the item skill to read the command before implementation. A future agent launcher can attach the approved images and notes at startup. An already running agent needs an explicit refresh. Approval alone never types into a terminal, starts implementation or grants permission to modify a checkout.

## Implementation boundaries

- **Desktop** owns the tab, draft edits and review controls. Keep open terminals mounted and track render progress per item. Archived items remain readable. Restore before starting a run or changing approval.
- **CLI and SQLite** own brief revisions, rounds, options, feedback and the current approval. Store immutable files under `renders/<item>/<round>/<option>/` in the Workbench home, outside checkouts. Resolve paths from stored IDs. Check item ownership and the previous approval revision in the same transaction when replacing it.
- **Pi Durable** checkpoints brief preparation and generation separately from [[Repository discovery]]. Each request snapshots the brief, selected inputs, optional parent, feedback and provider. Stop at user decisions. Resume by request ID, retaining completed options. If the provider outcome is unknown after interruption, ask before repeating a potentially billable call.
- **Renderer choice** stays open. A project with a repeatable preview can capture the same views for every variant. An image provider can create or edit concepts when no UI exists. Both produce reviewable local images. Keep generated code out of the desktop process and never execute model-supplied shell commands.

## First implementation test

Use a fixture with two work items and saved images. Start with zero trees, answer a question, refine one option twice and branch from the first round. Restart during a partial round and retry only the missing option. Approve an earlier version, then rerun generation. Verify the coordinator still reads exactly that version, the second item sees no approval, and replacing or withdrawing it changes the next read. Confirm archive and restore retain the history. Then connect a real generator.
