# Renders

[[Work item design]] · [[Roadmap]]

Open **Renders** between Orchestrator and Terminal on an existing work item. The item supplies the subject. The tab starts with its description and accepts pasted project context. No worktree is required.

**Settings → Renders** selects a Pi provider and model for brief preparation, previews and feedback. The default **Use orchestrator model** follows the orchestrator. Choose a separate model here to keep repository discovery offline. Each round records the model that generated it.

**Prepare brief** sends the edited request and reference notes to the selected model. It suggests a render type and can ask one question. Answer in **Design notes**. Generation uses that brief to draw four SVG previews. Feedback includes the selected SVG so the model can decide whether to refine it. A blank submission uses the latest generated brief alone. No checkout contents are collected.

Approval keeps the chosen artifact and implementation notes available through **Copy context** and `workbench context ITEM_ID`. Open **View current approval** to withdraw it. The CLI rejects missing or modified artwork. Archive keeps renders readable and prevents changes. Unsubmitted edits stay in memory.

## Try the standalone prototype

[Open the prototype](renders.html) in a browser. It starts with a blank work item so you can try any project. The standalone demo reads only the description and optional reference notes you enter. It uses a keyword suggestion and local layout sketches to demonstrate the interaction. It records free-form feedback with the round. It has no model, repository access or live coordinator connection.

![[renders-brief.png]]

Use the steps across the top to move between **Brief**, **Render options**, **Previews** and **Approval**. Click **Render options** to revise the selected round’s settings. **Previews** returns to the same selection and feedback. **Start new round** generates previews from the revised draft. Earlier rounds, the original work item and any approval stay intact.

1. Describe the work and choose **Prepare brief**. Check the suggested **Render type** and change it if needed.
2. Use **Design notes** for anything to include, avoid or keep consistent. This optional field stays the same across render types. The prototype saves the full text in **Round details**. A live generator would use it alongside the request and reference notes.
3. Select a sketch, enter feedback and choose **Generate next round**. Try “Keep the colors and change the layout” or “Start over”. Open **Full size** on a refinement to compare it with its parent.
4. Review the selected render and edit the implementation notes before approving. Explore an earlier round and check that the coordinator preview still shows the approved version.
5. **New work item** clears this demo session after confirmation. Reloading also resets it.

## Render types

![[renders-types.png]]

The prototype checks the request first and falls back to reference notes. It suggests **Graphic design** for logos, icons, illustrations and posters, or when no type matches. The brief determines which sketches appear. For example, “app icon” suggests marks even though the request includes “app”. The user can change the selection before generating. Each round keeps its original type.

| Type | What to compare |
| --- | --- |
| Interface | Screens or states of a page |
| Component | Variants of a single control or widget |
| User flow | How someone moves through a task |
| Diagram | Relationships between systems or steps |
| Data visualization | Ways to compare values and show trends using sample data |
| Graphic design | Logos, icons, illustrations, posters and typography |

The first round below compares four line graphs using the same monthly sample data.

![[renders-review.png]]

## Proposed flow from description to first round

Opening the tab makes no model requests. **Prepare render brief** starts a separate flow. Repository discovery can still be running, and no worktree is required.

| What the flow can establish | What the user sees |
| --- | --- |
| Goal, target surface, audience and constraints already in the item | A short, editable brief with the original description available alongside it |
| Useful evidence in the selected project | Named sources, such as a linked design document, a file in an attached checkout or a user-supplied reference, with the option to exclude any of them |
| A missing decision that would materially change the result | A focused question with a suggested answer and a way to supply another answer or accept the assumption |
| A detail that can safely vary | A visible assumption or a difference between options |

Keep a source beside each finding. Distinguish what the user said, what the flow found in an attached source and what the model is proposing. Only show an existing design if the item actually supplies one or the user authorizes a capture. With no project context, work from the description alone. Skip questions the available evidence already answers.

The brief shows the proposed number of options, what each will explore and which inputs will go to which provider. Let the user revise that plan before **Generate renders**. Keep repository access local by default. A reference must be included explicitly before its contents leave the machine.

### How the flow decides what to ask

Take a less specific request like “Make failed deployments easier to debug.” First identify the decision the user needs to make. Here the likely decision is where to go next after a failure. Check the available project references for a deployments list, a run detail view and an existing log viewer. Record which source supports each finding. If a reference is missing, leave the finding open.

If the entry point is still unclear, ask “Where do you first notice a failed deployment?” Offer the list, run details or another entry point. The answer changes the screen to design. If the user already said “from the deployments list,” skip that question. Explore an expanded row, a side panel and a dedicated detail page with the same failed run. Let the renders answer which layout works best.

After each answer, update the brief and recheck the remaining gaps. Stop asking when the next decision can be shown visually. If the user chooses **Use your judgment**, state the assumption in the brief so they can correct it later.

## Review and branch

Each round is one set of previews. **Rounds** appears below the approval controls in the right pane when the second set is ready. The list scrolls independently so the previews keep their full width. Click any round to restore its selection and draft feedback. Generating from an earlier preview adds a round at the end of the list and leaves later work intact.

In this example, Round 2 uses **Markers** from Round 1. Round 3 uses **End label** from that same first round. Round 4 starts from the brief.

![[renders-history.png]]

Show the current round as a gallery. Each option has a stable name, a short account of what changed and one or more views. When the brief calls for multiple views, the flow should identify them from the request and design notes. Line breaks in the text have no special meaning. Switch the view for the whole gallery, or inspect an option at full size and toggle back to its parent. Keep round history and the current approval reachable from the gallery.

| Action | Input to the next step | What stays unchanged |
| --- | --- | --- |
| Select | One option for inspection | History and coordinator context |
| Generate next round | Brief, feedback and the selected reference when relevant | Earlier rounds and the current approval |
| Approve | Exact option and views, reviewed implementation notes | Original description and other options |

The agent reads the feedback alongside the brief and selection. “Keep the silhouette, soften the corners” uses the selected image as a parent. “None of these work, try something more playful” starts from the brief without a parent. The agent decides which features to preserve. The user has one action in both cases.

Save the feedback and the chosen parent, if any, with the new round. An earlier option can still be refined. Keep branch-specific feedback out of the shared brief unless the user makes it a general constraint.

The prototype simulates this with a few English phrase matches. Blank feedback starts from the latest brief. Unrecognized feedback keeps the selected layout and varies the palette.

For a request outside software, such as a festival poster, ask about viewing distance or print size if it affects legibility. Use the event details the user supplies. Keep those details fixed while comparing compositions. A full poster and a thumbnail might be useful views if the user plans to publish both.

## What approval gives the coordinator

![[renders-approval.png]]

Show the exact handoff before confirmation. Allow one current approval per item. A new approval names the version it will replace. Withdrawal removes it from future context. Neither action rewrites a conversation already in progress.

> **Example approval · Round 3 · Expanded row**
>
> Show the failing step and the first error in the expanded deployment row. Keep a direct link to the full log.
>
> Match the approved collapsed and expanded views. Preserve the user's place in the list when they close the row.

The CLI command `workbench context ITEM_ID` returns the original request, linked trees and either `approvedRender: null` or the approved revision, notes, round, option ID, title, local SVG path and dimensions. It resolves the approval on every read and excludes drafts, alternatives, provider prompts and raw discussion.

The coordinator space starts a shell. The item skill instructs agents to read current context before implementation. A running agent needs an explicit refresh. Approval alone never types into a terminal, starts implementation or grants permission to modify a checkout.

## Implementation boundaries

- **Desktop** owns the tab, draft edits and review controls. Keep open terminals mounted and track render progress per item. Archived items remain readable. Restore before starting a run or changing approval.
- **CLI and SQLite** own brief revisions, rounds, options, feedback and the current approval. Immutable files live under `renders/<item>/<option>.svg` in the Workbench home, outside checkouts. The CLI resolves paths from stored IDs and checks the item revision before committing changes.
- **Pi Durable** checkpoints brief preparation and generation separately from [[Repository discovery]]. A single model request produces an entire round. An identical retry at the same revision can reuse the last completed response if publication was interrupted. An interrupted model call with an unknown outcome requires an explicit retry.
- **Renderer** converts a limited set of drawing commands to SVG. The desktop displays the verified files as images. Additional output formats and multiple views per option remain future work.

## Verification

`npm run check` covers isolated work items, model output validation, approval revisions, missing artwork, archive and restore. `npm run test:desktop` exercises the Electron review loop and reloads the item after approval. The tests use a local provider fixture. Visual quality and response length depend on the configured Pi model.
