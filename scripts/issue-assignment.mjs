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

export function recipient({ repo, manifest, account = null }) {
  const host = repo.split("/")[0].toLowerCase();
  const matched = aLogin(account?.login) && account.login.toLowerCase() === host;
  if (account && !matched) return null;
  const login = ownerOf(manifest ?? "", matched ? account : null);
  if (!aLogin(login)) return null;
  if (login.toLowerCase() === host && account?.type !== "User") return null;
  return login;
}

export const BOT = "github-actions[bot]";
export const LABELS = ["queued", "by:look"];
export const OWNERS = "needs-owner";
export const labelsFor = owner => (owner ? [OWNERS, ...LABELS.slice(1)] : LABELS);

// GitHub can accept a creation or a label change but omit a label.
export function confirmed(labels, owner) {
  if (!Array.isArray(labels)) return false;
  const names = labels.map(l => l?.name ?? l);
  return labelsFor(owner).every(name => names.includes(name)) && !names.includes(owner ? LABELS[0] : OWNERS);
}

// A hold replaces the state label. The next session still needs the sender.
export const savedNotice = issue => held(issue)
  ? issue.labels.some(l => (l?.name ?? l) === "by:look")
  : confirmed(issue.labels, true);

// The label alone proves nothing. If the project's identity is unreadable, do not
// open a replacement for a possible owner filing or change its state.
export function filedByUs(issue, owner) {
  if (issue.pull_request) return false;
  const login = issue.user?.login;
  if (login !== BOT) {
    if (!owner || typeof login !== "string") throw new Error("Unverified filing identity");
    if (!aLogin(login) || login.toLowerCase() !== owner.toLowerCase()) return false;
    if ("type" in issue.user && issue.user.type !== "User") return false;
  }
  if (!currentIssue(issue, null) || !Array.isArray(issue.labels) || !issue.labels.some(l => (l?.name ?? l) === "by:look"))
    throw new Error("Incomplete notice");
  return true;
}

// A closed copy never supersedes an open request. Of the open ones retain
// a hold first, then a live claim, then the newest of equal standing.
function priority(issue) {
  if (issue.state === "closed") return 0;
  if (held(issue)) return 3;
  return Array.isArray(issue.assignees) && issue.assignees.length ? 2 : 1;
}

export function preferred(previous, issue) {
  if (!previous) return issue;
  const difference = priority(issue) - priority(previous);
  return (difference || issue.number - previous.number) > 0 ? issue : previous;
}

export function listed(i) {
  return { number: i.number, state: i.state, body: i.body, created_at: i.created_at,
    assignees: i.assignees, labels: (i.labels ?? []).map(l => l.name ?? l) };
}

// Personal requests can be reopened or held independently. Leave conflicting
// copies and incomplete records for the responsible session to reconcile.
export function keepLead(by, row, person) {
  try {
    if (!filedByUs(row, person)) return;
    if (!["open", "closed"].includes(row.state)) throw new Error("Unknown issue state");
    const prior = by.get(row.title);
    by.set(row.title, preferred(prior, listed(row)));
    if (prior?.state === "open" && row.state === "open") by.uncertain.add(row.title);
  } catch { by.uncertain.add(row.title); }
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
