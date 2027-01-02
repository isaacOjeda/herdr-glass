// Read-only client for Engram's local HTTP API (`engram serve`, or `engram run -d`).
const API = "http://127.0.0.1:7437";

export class Offline extends Error {}

async function get(path, params = {}) {
  const query = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  let response;
  try {
    response = await fetch(`${API}${path}${query ? `?${query}` : ""}`);
  } catch {
    throw new Offline("Engram isn't running");
  }
  const text = await response.text();
  let body = null;
  try { body = JSON.parse(text); } catch {}
  // A folder whose project has no memories yet.
  if (body?.code === "unknown_project") return null;
  if (!response.ok) throw new Error(body?.error ?? `Engram answered ${response.status}`);
  return body;
}

// `project` null means every project; Engram falls back to its own default without either.
const scope = project => project === null ? { all_projects: "true" } : { project };

export const LIMIT = 100;
export const recent = async project => await get("/observations/recent", { limit: LIMIT, ...scope(project) }) ?? [];
export const search = async (q, project) => await get("/search", { q, limit: LIMIT, ...scope(project) }) ?? [];
export const projects = async () => (await get("/projects")).projects ?? [];
/** The project Engram gives a folder, or null when it can't tell. */
export const projectOf = async cwd => (await get("/project/current", { cwd })).project || null;

const NAMED = "What|Why|Where|Learned|Goal|Instructions|Discoveries|Accomplished|Next Steps|Relevant Files";
// "**What**: text", "**What:** text", "What: text" and "## Goal".
const HEADING = new RegExp(`^(?:\\*\\*([^*\\n:]{1,40}):?\\*\\*:?|(${NAMED}):|#{1,4}\\s+(.{1,60}))[ \\t]*(.*)$`);

/** Splits a memory into `{ label, text }`; text before the first heading has a null label. */
export function sections(content) {
  const out = [];
  let current = { label: null, lines: [] }, fenced = false;
  for (const line of (content ?? "").replace(/\r\n/g, "\n").split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const m = fenced ? null : HEADING.exec(line);
    // Bold text that opens a sentence isn't a heading.
    const bold = m?.[1] && !/^\*\*[^*]+(?::\*\*|\*\*:)/.test(line);
    if (m && !bold) {
      out.push(current);
      current = { label: (m[1] ?? m[2] ?? m[3]).trim(), lines: [m[4]] };
    } else current.lines.push(line);
  }
  out.push(current);
  return out.map(s => ({ label: s.label, text: s.lines.join("\n").trim() })).filter(s => s.label || s.text);
}

/** Engram's stamps are UTC without saying so ("2027-01-02 16:29:02"); shown in local time. */
export function when(stamp) {
  const date = new Date(`${(stamp ?? "").slice(0, 19).replace(" ", "T")}Z`);
  if (Number.isNaN(date.getTime())) return stamp ?? "";
  const two = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}
