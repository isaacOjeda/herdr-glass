// Pure helpers: which provider a remote belongs to, and one ticket shape for both.

const decode = text => { try { return decodeURIComponent(text); } catch { return text; } };

/** `{ provider, name, ... }` for a GitHub or Azure DevOps remote, or null. */
export function parseRemote(url) {
  // https://[user@]host/path, ssh://[user@]host[:port]/path and [user@]host:path
  const m = /^(?:https?|ssh):\/\/(?:[^@/]*@)?([^/:]+)(?::\d+)?\/(.+)$/i.exec(url ?? "") ?? /^(?:[^@/:]+@)([^/:]+):(.+)$/.exec(url ?? "");
  if (!m) return null;
  const host = m[1].toLowerCase(), parts = m[2].replace(/\/+$/, "").split("/").filter(Boolean).map(decode);

  // "github.com-work" is the usual SSH alias for a second account.
  if (/^github\.com(-[\w-]+)?$/.test(host)) {
    // An encoded slash would let gh read the first part as another host.
    if (parts.length !== 2 || !parts.every(part => /^[\w.-]+$/.test(part))) return null;
    const repo = `${parts[0]}/${parts[1].replace(/\.git$/, "")}`;
    return { provider: "github", repo, name: repo };
  }

  const ado = (org, project) => org && project ? { provider: "ado", org, project, name: `${org}/${project}` } : null;
  if (host === "ssh.dev.azure.com" || host === "vs-ssh.visualstudio.com") return parts[0] === "v3" ? ado(parts[1], parts[2]) : null;
  const old = /^([\w-]+)\.visualstudio\.com$/.exec(host)?.[1];
  if (host !== "dev.azure.com" && !old) return null;
  const org = old ?? parts.shift();
  if (old && parts[0]?.toLowerCase() === "defaultcollection") parts.shift();
  const git = parts.indexOf("_git");
  // The project is left out of the URL when its repository has the same name.
  return git < 0 ? null : ado(org, git === 0 ? parts[1] : parts[0]);
}

export function fromGitHub(issue) {
  return {
    id: issue.number, title: issue.title, type: null, state: issue.state === "OPEN" ? "Open" : "Closed",
    category: issue.state === "OPEN" ? "Proposed" : "Completed",
    labels: (issue.labels ?? []).map(l => l.name), updated: issue.updatedAt, url: issue.url,
    body: issue.body?.trim() ? [{ label: null, text: issue.body, html: false }] : [],
  };
}

const ADO_TEXT = [
  ["Description", "System.Description"],
  ["Repro steps", "Microsoft.VSTS.TCM.ReproSteps"],
  ["Acceptance criteria", "Microsoft.VSTS.Common.AcceptanceCriteria"],
];

const categoryOf = (types, type, state) => types.find(t => t.name === type)?.states?.find(s => s.name === state)?.category ?? null;

export function fromAdo(item, { org, project }, types) {
  const f = item.fields, type = f["System.WorkItemType"], state = f["System.State"];
  return {
    id: item.id, title: f["System.Title"], type, state, category: categoryOf(types, type, state),
    labels: (f["System.Tags"] ?? "").split(";").map(tag => tag.trim()).filter(Boolean), updated: f["System.ChangedDate"],
    url: `https://dev.azure.com/${encodeURIComponent(org)}/${encodeURIComponent(project)}/_workitems/edit/${item.id}`,
    // These fields hold HTML, or Markdown when the person chose it.
    body: ADO_TEXT.map(([label, field]) => ({ label, text: f[field] ?? "", html: /<[a-z][^>]*>/i.test(f[field] ?? "") })).filter(s => s.text.trim()),
  };
}

const quote = text => `'${text.replaceAll("'", "''")}'`;

/** My open work items. One state name can be open for a type and closed for another, so each type excludes its own. */
export function wiql(types) {
  const open = types.map(({ name, states }) => {
    const closed = (states ?? []).filter(s => s.category === "Completed" || s.category === "Removed").map(s => quote(s.name));
    return closed.length ? ` AND ([System.WorkItemType] <> ${quote(name)} OR [System.State] NOT IN (${closed.join(", ")}))` : "";
  }).join("");
  return `SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.AssignedTo] = @Me${open} ORDER BY [System.ChangedDate] DESC`;
}

/** Every word must appear in the number, title, type, state or labels. */
export function matches(ticket, query) {
  const text = [`#${ticket.id}`, ticket.title, ticket.type, ticket.state, ...ticket.labels].join(" ").toLowerCase();
  return query.toLowerCase().split(/\s+/).every(word => text.includes(word));
}

/** An ISO date in local time. */
export function when(stamp) {
  const date = new Date(stamp ?? "");
  if (Number.isNaN(date.getTime())) return "";
  const two = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}
