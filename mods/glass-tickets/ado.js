// Read-only client for Azure DevOps work items, signed in through the Azure CLI.
import { exec, window } from "herdr";
import { fromAdo, wiql } from "./tickets.js";

// Azure DevOps' own id in Microsoft Entra, the same for everyone.
const RESOURCE = "499b84ac-1321-427f-aa17-267ca6975798";
const MARGIN = 5 * 60 * 1000;

let token = null; // { value, until }, in memory only
const types = new Map(); // work item types by organization and project

async function signIn() {
  if (token && Date.now() < token.until) return token.value;
  let result;
  try {
    // Windows ships az as a .cmd, which has to be named in full.
    result = await exec(window()?.platform === "windows" ? "az.cmd" : "az", ["account", "get-access-token", "--resource", RESOURCE, "--output", "json"]);
  } catch { throw new Error("The Azure CLI (az) isn't installed or isn't on PATH"); }
  if (result.code !== 0) throw new Error(/az login/.test(result.stderr) ? "The Azure CLI needs you to sign in. Run az login in a terminal, then refresh."
    : result.stderr.trim() || `az ended with code ${result.code}`);
  const answer = JSON.parse(result.stdout);
  // Older versions of az leave expires_on out.
  const expires = answer.expires_on ? answer.expires_on * 1000 : Date.now() + 30 * 60 * 1000;
  token = { value: answer.accessToken, until: expires - MARGIN };
  return token.value;
}

async function call(org, path, body) {
  const response = await fetch(`https://dev.azure.com/${encodeURIComponent(org)}/${path}`, {
    method: body ? "POST" : "GET",
    // Suppress: answer 401 instead of redirecting to a sign-in page.
    headers: { Authorization: `Bearer ${await signIn()}`, "Content-Type": "application/json", "X-TFS-FedAuthRedirect": "Suppress" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let answer = null;
  try { answer = JSON.parse(await response.text()); } catch {}
  if (response.status === 401 || response.status === 203 || (response.ok && !answer)) {
    token = null;
    throw new Error(`Azure DevOps didn't accept the az account for ${org}. Run az login with an account (or --tenant) that can open it, then refresh.`);
  }
  // The next try asks az again, in case another account signed in.
  if (response.status === 403) token = null;
  if (!response.ok) throw new Error(answer?.message ?? `Azure DevOps answered ${response.status}`);
  return answer;
}

/** My open work items in a project, latest change first. */
export async function list(repo, limit) {
  const { org, project, name } = repo, api = `${encodeURIComponent(project)}/_apis/wit`;
  if (!types.has(name)) types.set(name, (await call(org, `${api}/workitemtypes?api-version=7.1`)).value);
  const known = types.get(name);
  const found = await call(org, `${api}/wiql?api-version=7.1&$top=${limit}`, { query: wiql(known) });
  const ids = found.workItems.map(item => item.id);
  if (!ids.length) return [];
  // Without "fields" it returns them all; naming one the organization lacks is an error.
  const items = (await call(org, `${api}/workitemsbatch?api-version=7.1`, { ids, errorPolicy: "omit" })).value.filter(Boolean);
  const byId = new Map(items.map(item => [item.id, fromAdo(item, repo, known)]));
  return ids.map(id => byId.get(id)).filter(Boolean);
}
