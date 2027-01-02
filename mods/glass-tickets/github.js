// GitHub issues through the gh CLI, with the account gh is signed in to.
import { exec } from "herdr";
import { fromGitHub } from "./tickets.js";

/** My open issues in a repository, latest change first. */
export async function list({ repo }, limit) {
  let result;
  try {
    // Runs here even for a space on another host: the repository is named, so no folder is needed.
    result = await exec("gh", ["issue", "list", "--repo", repo, "--state", "open", "--search", "assignee:@me sort:updated-desc",
      "--limit", String(limit), "--json", "number,title,state,labels,updatedAt,url,body"]);
  } catch { throw new Error("The gh command isn't installed or isn't on PATH"); }
  if (result.code !== 0) throw new Error(result.stderr.trim() || `gh ended with code ${result.code}`);
  return JSON.parse(result.stdout).map(fromGitHub);
}
