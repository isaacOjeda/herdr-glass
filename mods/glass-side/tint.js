import { appHome, checking, readTextFile, writeTextFile } from "herdr";

// Herdr only lets the desktop through when the layout's own `background` has alpha, and a layout
// takes fixed hex there, not "the theme's color at 40%". So the sidebar writes the current theme's
// colors into the layout, keeping each color's alpha.
const layoutFile = () => `${appHome()}/layouts/glass.json`;

const recolor = (old, color) => color.slice(0, 7) + old.slice(7);

/** The layout's text with its tints taken from the theme. */
export function tinted(text, { chrome, surface }) {
  const root = JSON.parse(text);
  for (const { root: patch } of Object.values(root.options.glass.set)) {
    // "solid" names a theme color and follows the theme by itself.
    if (patch?.background?.startsWith("#")) patch.background = recolor(patch.background, chrome);
  }
  // Not t.background: that one is this override. `surface` is what the theme derives from it.
  root.colors.background = recolor(root.colors.background, surface);
  return JSON.stringify(root, null, 2) + "\n";
}

let last = null;

/** Call on render: writes only when the theme's colors change. */
export function syncTint(t) {
  const key = t.chrome + t.surface;
  if (key === last || checking()) return;
  last = key;
  (async () => {
    const file = layoutFile();
    const text = await readTextFile(file);
    if (text === null) throw new Error(`${file} not found`);
    const next = tinted(text, t);
    if (next !== text) await writeTextFile(file, next, text);
  })().catch(error => {
    if (last === key) last = null; // Try again on the next render.
    console.log(`glass tint: ${error}`);
  });
}
