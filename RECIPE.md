# Herdr Glass

A dark, translucent Herdr window. The blurred desktop shows through one tint taken from the current theme, and terminals sit on the same glass instead of on solid panels. Every host in the sidebar can have its own icon and color, picked with a right-click.

![Herdr Glass](preview.png)

The preview shows sample spaces, hosts and tickets, placed over a sample background.

## What you see

- **Window:** no native title bar, background blur on, one tint of the theme's `chrome` color over the desktop.
- **Sidebar, left, 268px:** a top strip with the sidebar button, search, Spaces grouped by host, Agents, and a 32px footer with the current host and Settings. It folds to a rail or hides.
- **Host headers:** 26px rows with a 13px icon, the host name, a new-space button, a connection dot and a fold arrow. Only the icon takes the chosen color.
- **Tabs, top, 46px:** tabs on the left, Files, Changes, Memory and Tickets on the right.
- **Panes:** 32px headers, a thin `border` line, and an accent border on the focused pane when there is more than one.
- **Side panel, 368px, hidden at first:** Files, Changes, Memory (Engram memories: a searchable list above the chosen memory) or Tickets (your open GitHub issues or Azure DevOps work items, laid out the same way).

## How it behaves

- **Agent status:** working shows a spinning ring, blocked shows a "Needs you" label, done shows a filled dot, idle shows a hollow dot. This is Herdr's own behavior.
- **Left-click a host header:** folds or unfolds its spaces.
- **Right-click a host header:** opens a 240 x 180 popup with 14 icons and 7 color choices, where the first color is the default. A choice applies at once and the popup stays open. Arrow keys move, Enter picks, Escape closes.
- **Where a host's look appears:** its header, the folded rail, the footer and the footer's host menu.
- **Options in Settings > Look:** Glass (Clear, Frosted, Tinted, Solid), Terminal transparency, Pane gaps, Sidebar button, Space marks and Helpers. The preview uses Tinted, High and no gaps.

## Built from

- **`layouts/glass.json`:** a clone of Herdr's `main` layout (0.1.21) with `window_blur`, translucent `colors` and the Glass and Terminal transparency options. The root is a row: a sidebar column, then a work column with the tabs above the active tab and the side panel.
- **`mods/glass-side`:** a clone of Herdr's `sheet-side` mod (0.1.21). The layout uses it four times, with the `part` prop set to `top`, `spaces`, `agents` and `foot`.
  - `tint.js`: when the theme changes, writes its `chrome` into the Glass option's root backgrounds and its `surface` into `colors.background`, keeping each alpha. Layouts only take alpha on fixed hex colors.
  - `hosts.js`: the icon list, and reading and saving each host's look.
  - `HostMenu` in `menus.js`: the popup, opened with props `{ menu: "host", machine }`.
  - `hosts/*.svg`: 14 one-color, 24 x 24 outline icons.
- **`mods/glass-tabs`:** a clone of `sheet-tabs` (0.1.21), whose panel buttons are fixed, with Memory and Tickets buttons.
- **`mods/glass-memory`:** the Memory panel. `engram.js` reads Engram's HTTP API and splits a memory into its What/Why/Where/Learned sections.
- **`mods/glass-tickets`:** the Tickets panel. `tickets.js` picks the provider from the `origin` remote and gives both the same ticket shape, `github.js` runs `gh issue list`, and `ado.js` calls the Azure DevOps REST API.
- **Shipped mods it needs:** `sheet-pane`, `files` and `changes` in the layout, plus `agents`, `machine-add`, `worktree` and the icons in `workspace-chrome` from the sidebar.
- **Saved state:** shared `"host.looks"`, an object keyed by host name (`""` is this computer) with `icon` and `color`. Colors are theme color names such as `ansi4`.
- **Programs it runs:** `git`, for branches and worktrees, and `hc`, to list and reconnect hosts and label agents. On a space on another host, `git` runs on that host. The sidebar makes no web requests of its own. The Memory panel calls Engram on `127.0.0.1:7437`, and runs `engram run -d` only from its Start button. The Tickets panel runs `git` to read the remote, then `gh`, or `az` for a token it sends only to `dev.azure.com`.

## Watch out

- Keep alpha on the layout's `colors.background`. With an opaque one, Herdr makes the whole window opaque.
- Don't override `chrome` in the layout: `tint.js` reads the theme's own value from it. Read `surface`, not `background`, which is overridden.
- `tint.js` writes to `layouts/glass.json` by name, so a renamed layout needs that path changed.
- Only the root background and `terminal_opacity` should tint. Keep `sheet`, `main` and the pane background at `#00000000`: stacked translucent layers make terminals look opaque.
- Keep host looks in shared state, not `localStorage`: the sidebar parts and the popup have different props, so they don't share `localStorage`.
- Looks are saved by host name. Renaming a host resets its look.
- Host headers only appear once there is a host besides this computer.
- As a clone, `glass-side` doesn't get Herdr's updates to `sheet-side`, nor `glass-tabs` those to `sheet-tabs`.
- `herdr-app shot` saves a translucent image. Put it over a dark background, or it looks gray on a white page.
- Built on macOS. The theme tint was tried on Windows only. Both in dark mode.

## Done when

- `herdr-app check` passes for `mods/glass-side`, and there is no `layout.error`.
- The desktop shows through the sidebar and terminals, and Glass and Terminal transparency change how much.
- Switching themes changes the tint of the sidebar and terminals.
- Right-clicking a host opens the popup, and picking an icon or color updates the header and, for the current host, the footer.
- Hosts without a choice show the server icon, and this computer shows the monitor icon, both in the normal text color.
- Choices are still there after restarting Herdr.
