# Work item design

A bug fix might span an API and a web client. Keep both under one description. The item owns one stable session name and a list of checkouts. A single repository can participate in many items through separate Git worktrees.

## Interaction

The sidebar switches items. Search includes archived work. The top bar refreshes external changes and opens settings. The two main tabs share the selected item.

**Orchestrator** starts with a description. Enter submits and Shift+Enter adds a line. The first line supplies a fallback title until the configured model generates one. Suggested repositories appear checked in relevance order. Expand the catalog to select more. Creating worktrees is a separate action so a weak match never checks out a project on its own.

**Terminal** starts or reattaches the item's named herdr client. A new session focuses a space named `coordinator` in the directory that contains the item's worktrees, even when that directory is empty. Each worktree opens in a separate space named after its repository. Creating more worktrees in the desktop adds spaces to an open item session. Reconnecting preserves running shells and their current directories.

The picker opens a local shell in any attached tree. Without herdr, the default shell starts in the first checkout or the home directory if there are no trees. Changing the target replaces that terminal client. Switching items or tabs keeps open clients mounted.

The proposed [[Renders]] tab would sit between Orchestrator and Terminal. It would reuse the description and let the user approve a visual reference before implementation.

A new item can exist before any repository has been registered. Add a repository from the item to run [[Repository discovery]] again.

## Lifecycle

- An active item can have zero or more trees. A session name is reserved at creation and used on first attach.
- Archive hides an item from the active list. It leaves agents, files, branches and sessions alone.
- Restore makes an archived item active again.

Future resource types might include pull requests or development servers. Each needs an identity, ownership rules and a way to reconnect before it belongs in the item model. See [[Roadmap]].
