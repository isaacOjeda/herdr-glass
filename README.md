# Herdr Glass

A translucent layout for the [Herdr](https://herdr.dev) app, with a custom icon and color for each host.

<img src="preview.png" alt="Herdr Glass with sample hosts and the host icon and color picker open" width="640">

To build it from scratch or adapt it, see [RECIPE.md](RECIPE.md).

- `layouts/glass.json`: blurred, tinted window with translucent terminals. Cloned from Herdr's `main` layout.
- `mods/glass-side/`: the sidebar. Cloned from Herdr's `sheet-side` mod (0.1.21), plus the host icon and color picker.
- `themes/kanagawa.json`: optional dark theme with the Kanagawa Wave colors.

The layout also uses mods that ship with Herdr: `sheet-tabs`, `sheet-pane`, `files` and `changes`.

## Install

This overwrites an existing `glass` layout or `glass-side` mod.

```sh
mkdir -p ~/.config/herdr-app/layouts ~/.config/herdr-app/mods/glass-side
cp layouts/glass.json ~/.config/herdr-app/layouts/
cp -R mods/glass-side/. ~/.config/herdr-app/mods/glass-side/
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

## Theme colors

The glass takes its tint from the current theme, so any theme works. Herdr layouts can't apply transparency to a theme color, so `mods/glass-side/tint.js` writes the theme's colors into the installed `~/.config/herdr-app/layouts/glass.json` when the theme changes. The black tints in this repository's `layouts/glass.json` are placeholders.

If you copy the layout under another name, change the file name in `tint.js` too.

## Host icons and colors

Right-click a host in the sidebar to pick its icon and color. Choices are saved by host name on your computer, not in this repository.

To add an icon, put a one-color SVG in `mods/glass-side/hosts/` and list it in `HOST_ICONS` in `mods/glass-side/hosts.js`.

## Credits

The layout and sidebar are based on the ones that ship with Herdr. The Kanagawa colors come from [kanagawa.nvim](https://github.com/rebelot/kanagawa.nvim).
