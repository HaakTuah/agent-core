// #3315. Only trusted writers of personal tasks call this. Assignment never determines authority.
// Keep the task even if GitHub refuses the person, and never replace another assignee.
import { spawnSync } from "node:child_process";
import { aLogin, parseBounded } from "./guards.mjs";
import { ownerOf } from "./releases.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

export function send(method, route, payload) {
  const r = spawnSync("gh", ["api", "-X", method, route, "--input", "-"], { input: JSON.stringify(payload), encoding: "utf8", maxBuffer: 1 << 24 });
  if (r.status !== 0) throw new Error(`GitHub refused ${method} ${route.replace(/^repos\/[^/]+\/[^/]+\//, "")}`);
  return r.stdout ? parseBounded(r.stdout) : {};
}

function recipient({ repo, manifest, account }) {
  const host = repo.split("/")[0].toLowerCase();
  const matched = aLogin(account?.login) && account.login.toLowerCase() === host;
  if (account && !matched) return null;
  const login = ownerOf(manifest ?? "", matched ? account : null);
  if (!aLogin(login)) return null;
  if (login.toLowerCase() === host && account?.type !== "User") return null;
  return login;
}

// Use the issue GitHub returned, never an earlier claim. A hold survives even a partial reply.
export const currentIssue = (issue, prior) => Number.isSafeInteger(issue?.number) && issue.number > 0 &&
  (!prior || prior.number === issue.number);
export const held = issue => Array.isArray(issue?.labels) &&
  issue.labels.some(l => ["later", "on-hold"].includes(l?.name ?? l));

// A successful request can still omit the login. The caller reports the need independently.
// No identity, issue content or host response goes in a message.
export function assignOwner(ctx, issue, write) {
  const login = recipient(ctx);
  if (!login || !currentIssue(issue, null)) return false;
  const assigned = i => Array.isArray(i?.assignees) &&
    i.assignees.some(a => aLogin(a?.login) && a.login.toLowerCase() === login.toLowerCase() && (!("type" in a) || a.type === "User"));
  if (assigned(issue)) return true;
  try {
    return assigned(write("POST", `repos/${ctx.repo}/issues/${issue.number}/assignees`, { assignees: [login] }));
  } catch { return false; }
}
