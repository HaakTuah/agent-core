// How the scheduled look keeps what it found (look.mjs): in issues it opens, updates, reopens and closes, with the record
// of its last run, or, where issues cannot be read and written, in files of the inbox. Split from look.mjs along what
// each part reads.

import fs from "node:fs";
import path from "node:path";
import { CORE } from "./core-address.mjs";
import { FOLDER } from "./inbox.mjs";
import { timeOf } from "./moment.mjs";
import { TITLES } from "./look-kinds.mjs";
import { TITLE as BLIND } from "./blind-sample.mjs";
import { TITLES as dose } from "./dose.mjs";
import { OWED } from "./issue-terms.mjs";
import { TITLE as LEASE } from "./lease.mjs";
import { logged, opener } from "./guards.mjs";
import { assignOwner, BOT, currentIssue, held, keepLead, listed, send } from "./issue-assignment.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

export { BOT };
export const LABELS = ["queued", "by:look"];
export const RECORD = "The scheduled look's record";
export const OWNERS = "needs-owner";

const labelsFor = owner => (owner ? [OWNERS, ...LABELS.slice(1)] : LABELS);

// The labels an issue the look keeps should carry where its state label is not the one that fits: the others as they
// stand, and needs-owner or queued; null where they fit already, and where a session gave it another state (later,
// on-hold), which the look leaves as it is.
export function relabelled(labels, owner) {
  const [want, drop] = owner ? [OWNERS, LABELS[0]] : [LABELS[0], OWNERS];
  if (labels.includes("later") || labels.includes("on-hold")) return null;
  return labels.includes(want) && !labels.includes(drop) ? null : [...labels.filter(l => l !== drop && l !== want), want];
}

// What reopening an issue the look keeps writes: its body, open, and, since what came back is a task again, its state
// label as its reader says (needs-owner where the issue is the owner's to see, else queued), whatever a session set
// while it stood before (a tripped sign's needs-owner, say); later and on-hold, a session's own, stay.
export const reopening = (issue, body, owner) => {
  const labels = relabelled(issue.labels ?? [], owner === true);
  return { body, state: "open", ...(labels ? { labels } : {}) };
};

// What updating an issue the look keeps writes: its body, and, for a reader that gives `requeue` (a line's key, null
// for none), queued in place of a needs-owner a session set, where the new body holds a line of a list ("- ") whose key
// the old one did not: something new for a session to take up first (a second choice's sign that trips), never a
// number that moved.
export const updating = (issue, body, requeue = null) => {
  const keys = text => new Set(String(text).split("\n").filter(l => l.startsWith("- ")).map(requeue).filter(k => k !== null));
  const before = requeue ? keys(issue.body ?? "") : new Set();
  const fresh = !!requeue && (issue.labels ?? []).includes(OWNERS) && [...keys(body)].some(k => !before.has(k));
  const labels = fresh ? relabelled(issue.labels, false) : null;
  return { body, ...(labels ? { labels } : {}) };
};

// GitHub can accept the request but omit a label. Check the returned state and sender.
function confirmed(labels, owner) {
  if (!Array.isArray(labels)) return false;
  const names = labels.map(l => l?.name ?? l);
  return labelsFor(owner).every(name => names.includes(name)) && !names.includes(owner ? LABELS[0] : OWNERS);
}

function relabel({ repo, dry, say }, issue, finding, write) {
  if (typeof finding.owner !== "boolean" || !issue || finding.what === null || finding.unread) return [];
  const labels = relabelled(issue.labels, finding.owner);
  if (!labels) return [];
  if (!dry) {
    let reply;
    try { reply = write("PUT", `repos/${repo}/issues/${issue.number}/labels`, { labels }); } catch { /* unconfirmed */ }
    if (!confirmed(reply, finding.owner)) {
      const gap = `Label change unconfirmed for #${issue.number}. Verify the live request.`;
      if (finding.owner) say(opener("warning") + "Owner hand-off: " + gap);
      return [gap];
    }
  }
  return [`${finding.title}: labelled ${finding.owner ? OWNERS : LABELS[0]} (#${issue.number})`];
}

// The time of the last run its record holds, or null.
export const lastRun = body => { const at = /^Last run: (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)/m.exec(String(body ?? ""))?.[1]; return timeOf(at) === null ? null : at; };

// What to do with one kind: `finding` its new body or null (nothing stands), `unread` where it could not be read,
// `issue` the one it keeps ({ number, state, body }) or null. Closing never happens on what could not be read.
export function plan(finding, issue, unread = false) {
  if (unread) return "nothing";
  if (finding === null) return issue?.state === "open" ? "close" : "nothing";
  if (!issue) return "open";
  if (issue.state !== "open") return "reopen";
  return issue.body === finding ? "nothing" : "update";
}

const advisories = [TITLES.scanning, LEASE, dose.audit];
const leads = [BLIND, OWED, TITLES.settings, ...advisories];
export const ownerLead = issue => leads.includes(issue.title) && !issue.pull_request;

// Two runs can leave twins. Ordinary tasks keep the newest and close older copies.
export function mine(issues, owner, person = owner) {
  const by = Object.assign(new Map(), { twins: [], uncertain: new Set() });
  for (const i of [...issues].sort((a, b) => a.number - b.number)) {
    if (i.pull_request) continue;
    if (ownerLead(i)) {
      keepLead(by, i, person);
      continue;
    }
    const login = String(i.user?.login ?? "");
    if (login !== BOT && login.toLowerCase() !== String(owner).toLowerCase()) continue;
    const was = by.get(i.title);
    if (was?.state === "open") by.twins.push(was);
    by.set(i.title, listed(i));
  }
  return by;
}

// Lead only. Neither a job's summary nor an assignee proves the owner was told.
export function handoff({ job, say }, kept) {
  if (job) return;
  say('Owner hand-off: check for missed runs and new look or cleanup warnings under "Owner decisions" (tasks/tools.md).');
  if (!kept) return say("Issue evidence unavailable. Check the inbox for missed notices.");
  if (kept.uncertain?.size) say("Duplicate or unverified notices. Check the live requests and preserve holds.");
  const found = [];
  for (const title of leads) {
    const issue = kept.get(title);
    if (issue?.state !== "open") continue;
    if (advisories.includes(title) && !held(issue) && !issue.labels.includes(OWNERS) && !String(issue.body).endsWith(BRIEF)) continue;
    const ref = title === OWED ? "private run" : `#${issue.number} ${title}`;
    found.push(`- ${ref}${held(issue) ? " (keep held)" : ""}${title === dose.audit ? " (advisory)" : ""}`);
  }
  if (found.length) {
    say("Verify the need and responsible person at source against pending and reported decisions. Keep gaps open and brief once.");
    found.forEach(line => say(line));
  }
}

// An issue's text as the look writes it: what it is, then where it was found and its attribution line.
const SIGNED = `---\n_Generated by [the scheduled look](https://github.com/${CORE}/blob/main/scripts/look.mjs)_\n`;
// For a finding that can change from routine to personal the label can lag the body.
// The generated footer on an already verified filing is a lead only, never authority.
const prompt = 'Brief the owner per "Owner decisions".';
const BRIEF = `\n\n${prompt}\n\n${SIGNED}`;
export const text = (what, carrier, brief = false) => `${what}\n\nThe task is what the look finds again on the default branch (\`look.mjs --dry\`, and the script named above), not this text.\n\nFound while: the scheduled look (${carrier}).${brief ? BRIEF : `\n\n${SIGNED}`}`;

// What a finding becomes as a file of the owner's inbox (inbox.mjs's format), where issues cannot be reached.
export const inboxFile = (title, what, carrier, owner = false) => `State: ${owner ? OWNERS : LABELS[0]}\nBy: look\n\n**What it is**\n${title}. ${what}\n\n**Why it matters**\nThe scheduled look keeps it in place of an issue, since issues cannot be read and written here.${owner ? ' Brief the owner per "Owner decisions".' : ""}\n\nFound while: the scheduled look (${carrier}).\n`;
export const slug = title => `look-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.md`;

// A file of the inbox: written with --inbox (save with --dry), else printed.
function putFile({ toInbox, dry, say }, file, content) {
  if (toInbox && !dry) { fs.mkdirSync(FOLDER, { recursive: true }); fs.writeFileSync(file, content); } else if (!toInbox) say(content);
}

// One finding, where issues cannot be reached: not read, its file gone where nothing stands, or its file.
function inboxFinding(ctx, f) {
  const { toInbox, dry, carrier, say } = ctx;
  const file = path.join(FOLDER, slug(f.title));
  if (f.unread) { say(`- ${f.title}: not read (${f.unread}).`); return; }
  if (f.what === null) {
    if (fs.existsSync(file)) { say(`- ${f.title}: nothing stands; ${file} goes.`); if (toInbox && !dry) fs.rmSync(file); }
    return;
  }
  const content = inboxFile(f.title, f.what, carrier, f.owner);
  say(`- ${f.title}: ${file}${toInbox && !dry ? " written" : ""}.${f.owner ? " Brief the owner." : ""}`);
  putFile(ctx, file, content);
}

// Where issues cannot be read and written: what the look would open goes to the inbox's folder, one file each.
export function toFolder(ctx, reach, findings, { reportTitle, reportFile, monthly }) {
  const { toInbox, dry, carrier, scripts, say } = ctx;
  say(`Issues cannot be read and written here (${reach.why}), so what the scheduled look would open goes to \`${FOLDER}/\`, one file each${toInbox ? "" : ": a session runs `node " + scripts + "/look.mjs --inbox` and commits them in a pull request of its own"}.`);
  for (const f of findings) inboxFinding(ctx, f);
  if (monthly) {
    say(`- ${reportTitle}: ${reportFile}${toInbox && !dry ? " written" : ""}.`);
    const content = inboxFile(reportTitle, monthly, carrier);
    putFile(ctx, reportFile, content);
  }
  say("Its record is kept in an issue, so here no run is recorded and none is said missed: the session that runs it on its wake is the record.");
}

// Closes an issue the look keeps, with a comment that says why.
function closeIssue(repo, number, why, write) {
  write("POST", `repos/${repo}/issues/${number}/comments`, { body: `From the scheduled look: ${why}\n\n${SIGNED}` });
  write("PATCH", `repos/${repo}/issues/${number}`, { state: "closed", state_reason: "completed" });
}

// What is done with one kind's issue (plan()), said in `did` and, save with --dry, written.
function act({ repo, dry }, write, did, title, body, issue, unread, { closes = true, labels = LABELS, requeue = null } = {}) {
  const step = plan(body, issue, unread);
  const shown = step === "close" && !closes ? "nothing" : step;
  did.push(`${title}: ${unread ? `not read (${unread})` : shown}${issue ? ` (#${issue.number})` : ""}`);
  if (dry || shown === "nothing") return issue;
  try {
    if (shown === "open") return write("POST", `repos/${repo}/issues`, { title, body, labels, assignees: [] });
    if (shown === "update") return write("PATCH", `repos/${repo}/issues/${issue.number}`, updating(issue, body, requeue));
    if (shown === "reopen") return write("PATCH", `repos/${repo}/issues/${issue.number}`, reopening(issue, body, labels.includes(OWNERS)));
    if (shown === "close") closeIssue(repo, issue.number, "nothing of this stands today, so this closes; it opens again if it comes back.", write);
  } catch (e) { did.push(`  ${e.message}`); }
}

// The record, written last: a closed issue of its own. With the last run, when the look last looked the packages up
// (`looked`) and last read the host (`hostRead`), which steps 600 and 820 read (step-checks-host.mjs).
export const recordBody = ({ at, carrier, looked = null, hostRead = null }) => `The scheduled look's own record (\`core/scripts/look.mjs\`): when it last ran, so that the next run says where one was missed. Nothing to do here; it stays closed.\n\nLast run: ${at} (${carrier}).\n${looked ? `Packages looked up: ${looked}.\n` : ""}${hostRead ? `Host read: ${hostRead}.\n` : ""}`;
function writeRecord(ctx, record, did, write) {
  const { repo, dry } = ctx;
  const body = recordBody(ctx);
  if (!dry) {
    try {
      if (record) write("PATCH", `repos/${repo}/issues/${record.number}`, { body, state: "closed" });
      else { const made = write("POST", `repos/${repo}/issues`, { title: RECORD, body, labels: ["by:look"] }); if (made.number) write("PATCH", `repos/${repo}/issues/${made.number}`, { state: "closed", state_reason: "completed" }); }
    } catch (e) { did.push(`the record: ${e.message}`); }
  }
}

// An advisory still reaches the owner without assigning the work to them.
function notice(ctx, issue, prior, finding, write) {
  if (!currentIssue(issue, prior)) {
    ctx.say(opener("warning") + `Owner hand-off: issue write unconfirmed for ${logged(finding.title)}. Verify the finding on the default branch.`);
    return prompt;
  }
  const ref = `#${issue.number}`;
  if (held(prior) || held(issue)) return `${ref} stays on hold. ${prompt}`;
  const gap = !finding.unassigned && !assignOwner(ctx, issue, write);
  return `${ref}: ${prompt}${gap ? " Could not assign or verify. Check the responsible person." : ""}`;
}

// Keep the current body and labels intact while the session checks the hold or conflict.
function preserve(kept, title, issue, say, did) {
  const uncertain = kept.uncertain?.has(title);
  if (uncertain) say(opener("warning") + "Check duplicate or unverified owner requests before changing them.");
  const paused = leads.includes(title) && issue?.state === "open" && held(issue);
  if (paused) did.push(`#${issue.number} stays on hold. Verify the need before briefing per "Owner decisions".`);
  return uncertain || paused;
}

// Where issues can be read and written: each kind's issue opened, updated, reopened or closed, the state report
// opened, the record written, and what was done said.
export function keepIssues(ctx, kept, record, findings, { reportTitle, monthly }, write = send) {
  const { repo, dry, carrier, at, say } = ctx;
  const did = [];
  // (an older twin of an issue it keeps, left by two runs at once, is closed: never a second issue for the same thing)
  for (const t of kept.twins ?? []) {
    did.push(`a second issue of the same thing: closed (#${t.number})`);
    if (!dry) try { closeIssue(repo, t.number, "another issue of the look's holds this same thing, so this one closes.", write); } catch (e) { did.push(`  ${e.message}`); }
  }
  for (const f of findings) {
    const issue = kept.get(f.title);
    if (preserve(kept, f.title, issue, say, did)) continue;
    const body = f.what === null ? null : text(f.what, carrier, f.owner && advisories.includes(f.title));
    const current = act(ctx, write, did, f.title, body, issue, f.unread,
      { closes: f.title !== TITLES.missed, labels: labelsFor(f.owner), requeue: f.requeue });
    if (!held(current)) did.push(...relabel(ctx, issue, f, write));
    if (f.owner && !dry && !f.unread && f.what !== null) {
      did.push(notice(ctx, current, issue, f, write));
    }
  }
  if (monthly) act(ctx, write, did, reportTitle, text(monthly, carrier), null, null);
  writeRecord(ctx, record, did, write);
  say(`The scheduled look in ${repo}, ${at}${dry ? " (dry: nothing written)" : ""}:\n${did.map(d => `- ${d}`).join("\n")}`);
}
