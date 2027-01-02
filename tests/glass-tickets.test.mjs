// Run with: node --test tests/glass-tickets.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { fromAdo, fromGitHub, matches, parseRemote, wiql } from "../mods/glass-tickets/tickets.js";

const github = { provider: "github", repo: "me/app", name: "me/app" };
const ado = (org, project) => ({ provider: "ado", org, project, name: `${org}/${project}` });

test("reads GitHub remotes", () => {
  for (const url of ["https://github.com/me/app.git", "https://github.com/me/app", "https://user:secret@github.com/me/app.git",
    "git@github.com:me/app.git", "ssh://git@github.com/me/app.git", "git@github.com-personal:me/app.git"])
    assert.deepEqual(parseRemote(url), github, url);
});

test("reads Azure DevOps remotes", () => {
  for (const url of ["https://dev.azure.com/org/Internal%20Tools/_git/repo", "https://org@dev.azure.com/org/Internal%20Tools/_git/repo",
    "git@ssh.dev.azure.com:v3/org/Internal%20Tools/repo", "https://org.visualstudio.com/Internal%20Tools/_git/repo",
    "https://org.visualstudio.com/DefaultCollection/Internal%20Tools/_git/repo", "org@vs-ssh.visualstudio.com:v3/org/Internal%20Tools/repo"])
    assert.deepEqual(parseRemote(url), ado("org", "Internal Tools"), url);
  // The project is left out when the repository shares its name.
  assert.deepEqual(parseRemote("https://dev.azure.com/org/_git/App"), ado("org", "App"));
});

test("refuses other hosts, lookalikes included", () => {
  for (const url of ["https://gitlab.com/me/app.git", "https://github.com.evil.test/me/app", "https://dev.azure.com.evil.test/org/p/_git/r", "https://github.com/evil.test%2Fme/app", "C:/repos/app", "", null])
    assert.equal(parseRemote(url), null, String(url));
});

test("maps a GitHub issue", () => {
  assert.deepEqual(fromGitHub({ number: 7, title: "Broken", state: "OPEN", body: "**hi**", labels: [{ name: "bug" }], updatedAt: "2027-01-02T10:00:00Z", url: "https://github.com/me/app/issues/7" }),
    { id: 7, title: "Broken", type: null, state: "Open", category: "Proposed", labels: ["bug"], updated: "2027-01-02T10:00:00Z", url: "https://github.com/me/app/issues/7",
      body: [{ label: null, text: "**hi**", html: false }] });
});

const types = [
  { name: "Bug", states: [{ name: "Active", category: "InProgress" }, { name: "Resolved", category: "Completed" }, { name: "Done", category: "Completed" }] },
  { name: "Task", states: [{ name: "Resolved", category: "Resolved" }, { name: "Done", category: "Completed" }, { name: "Removed", category: "Removed" }] },
];

test("maps an Azure DevOps work item", () => {
  const ticket = fromAdo({ id: 12, fields: { "System.Title": "Crash", "System.WorkItemType": "Bug", "System.State": "Active", "System.Tags": "api; urgent",
    "System.ChangedDate": "2027-01-02T10:00:00Z", "Microsoft.VSTS.TCM.ReproSteps": "<div>Click</div>", "System.Description": "Plain *text*" } }, ado("org", "Internal Tools"), types);
  assert.deepEqual(ticket, { id: 12, title: "Crash", type: "Bug", state: "Active", category: "InProgress", labels: ["api", "urgent"], updated: "2027-01-02T10:00:00Z",
    url: "https://dev.azure.com/org/Internal%20Tools/_workitems/edit/12",
    body: [{ label: "Description", text: "Plain *text*", html: false }, { label: "Repro steps", text: "<div>Click</div>", html: true }] });
});

test("excludes closed states type by type", () => {
  const query = wiql([...types, { name: "Won't do", states: [{ name: "Can't", category: "Completed" }] }]);
  assert.ok(query.includes("([System.WorkItemType] <> 'Bug' OR [System.State] NOT IN ('Resolved', 'Done'))"), query);
  // "Resolved" is still open for a Task.
  assert.ok(query.includes("([System.WorkItemType] <> 'Task' OR [System.State] NOT IN ('Done', 'Removed'))"), query);
  assert.ok(query.includes("([System.WorkItemType] <> 'Won''t do' OR [System.State] NOT IN ('Can''t'))"), query);
  assert.doesNotMatch(wiql([]), /NOT IN/);
});

test("filters by title, number and label", () => {
  const ticket = { id: 42, title: "Login falla", labels: ["Auth"], type: "Bug", state: "Active" };
  for (const q of ["", "login", "#42", "42", "auth", "bug falla"]) assert.ok(matches(ticket, q), q);
  assert.ok(!matches(ticket, "logout"));
});
