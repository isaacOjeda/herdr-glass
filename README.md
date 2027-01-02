# Herdr Glass

A translucent layout for the [Herdr](https://herdr.dev) app, with a custom icon and color for each host.

<img src="preview.png" alt="Herdr Glass with sample hosts and the host icon and color picker open" width="640">

To build it from scratch or adapt it, see [RECIPE.md](RECIPE.md).

- `layouts/glass.json`: blurred, tinted window with translucent terminals. Cloned from Herdr's `main` layout.
- `mods/glass-side/`: the sidebar. Cloned from Herdr's `sheet-side` mod (0.1.21), plus the host icon and color picker.
- `mods/glass-tabs/`: the tab row. Cloned from Herdr's `sheet-tabs` mod (0.1.21), plus the Memory and Tickets buttons.
- `mods/glass-memory/`: a side panel that reads [Engram](https://github.com/Gentleman-Programming/engram) memories.
- `mods/glass-tickets/`: a side panel that reads your open GitHub issues or Azure DevOps work items.
- `themes/kanagawa.json`: optional dark theme with the Kanagawa Wave colors.

The layout also uses mods that ship with Herdr: `sheet-pane`, `files` and `changes`.

## Install

This overwrites an existing `glass` layout and the `glass-side`, `glass-tabs`, `glass-memory` and `glass-tickets` mods.

```sh
mkdir -p ~/.config/herdr-app/layouts ~/.config/herdr-app/mods
cp layouts/glass.json ~/.config/herdr-app/layouts/
cp -R mods/. ~/.config/herdr-app/mods/
herdr-app check ~/.config/herdr-app/mods/glass-side
herdr-app do layout.switch '{"name":"glass"}'
```

To use the Kanagawa theme too:

```sh
mkdir -p ~/.config/herdr-app/themes
cp themes/kanagawa.json ~/.config/herdr-app/themes/
herdr-app do app.theme --name kanagawa
```

## Settings

Choose these in Settings > Look. The values I use:

| Option | Value |
|---|---|
| Glass | Tinted |
| Terminal transparency | High |
| Pane gaps | Off |

## Memory panel

Click **Memory** in the tab row to browse Engram memories. It follows the focused pane's project; the folder button picks another one, and **All projects** shows everything. Search runs on Enter, and Escape clears it.

The panel only reads. It uses Engram's local API on port 7437, and offers to start Engram (`engram run -d`) when it isn't running.

## Tickets panel

Click **Tickets** in the tab row to read the open tickets assigned to you. The `origin` remote of the focused pane's repository decides where they come from:

| Remote | Shows | Needs |
|---|---|---|
| GitHub | The repository's issues | [`gh`](https://cli.github.com), signed in with `gh auth login` |
| Azure DevOps | The project's work items | [`az`](https://learn.microsoft.com/cli/azure/install-azure-cli), signed in with `az login` to an account that can open the organization |

Type to filter by number, title, type, state or label; Escape clears it. Click a ticket to read it below the list, and use the link button to open it in the browser. The panel only reads, and refreshes every 5 minutes while it's visible.

GitHub uses whichever account is active in `gh`; change it with `gh auth switch`. The Azure DevOps token comes from `az` and stays in memory. If an organization belongs to another Microsoft Entra tenant, sign in with `az login --tenant <tenant>`.

Tests: `node --test tests/glass-tickets.test.mjs`

## Theme colors

The glass takes its tint from the current theme, so any theme works. Herdr layouts can't apply transparency to a theme color, so `mods/glass-side/tint.js` writes the theme's colors into the installed `~/.config/herdr-app/layouts/glass.json` when the theme changes. The black tints in this repository's `layouts/glass.json` are placeholders.

If you copy the layout under another name, change the file name in `tint.js` too.

## Host icons and colors

Right-click a host in the sidebar to pick its icon and color. Choices are saved by host name on your computer, not in this repository.

To add an icon, put a one-color SVG in `mods/glass-side/hosts/` and list it in `HOST_ICONS` in `mods/glass-side/hosts.js`.

## Credits

The layout and sidebar are based on the ones that ship with Herdr. The brain, refresh, ticket and external link icons are from [Lucide](https://lucide.dev) (ISC). The Kanagawa colors come from [kanagawa.nvim](https://github.com/rebelot/kanagawa.nvim).
