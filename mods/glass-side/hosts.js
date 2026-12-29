// Each host's icon and color, chosen from its header's right-click menu.
// Kept in shared "host.looks": { [machine name, "" for this computer]: { icon?, color? } }.

import { svg } from "gpui-kit";
import { shared, setShared } from "herdr";

export const HOST_ICONS = [
  ["server", "Server"], ["monitor", "Monitor"], ["laptop", "Laptop"], ["tower", "Tower"],
  ["mini", "Mini PC"], ["cpu", "Chip"], ["database", "Database"],
  ["cloud", "Cloud"], ["globe", "Globe"], ["terminal", "Terminal"], ["arch", "Arch"],
  ["home", "Home"], ["bolt", "Bolt"], ["star", "Star"],
];

export function hostLook(machine) {
  const look = shared("host.looks")?.[machine ?? ""] ?? {};
  const known = HOST_ICONS.some(([name]) => name === look.icon);
  return { icon: known ? look.icon : machine ? "server" : "monitor", color: look.color ?? null };
}

export function setHostLook(machine, change) {
  const looks = shared("host.looks") ?? {};
  const key = machine ?? "";
  setShared("host.looks", { ...looks, [key]: { ...looks[key], ...change } });
}

export const hostGlyph = (name, size) => svg(`mods/glass-side/hosts/${name}.svg`).size(size).flex_none();

// Without a chosen color it keeps the text color around it, as Herdr draws it.
export function hostIcon(t, machine, size) {
  const { icon, color } = hostLook(machine);
  const el = hostGlyph(icon, size);
  return t[color] ? el.text_color(t[color]) : el;
}
