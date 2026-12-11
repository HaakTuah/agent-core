// The ideas a call of the stand-in's missed (roles/stand-in.md, "It searches the owner's reasoning"; #2544), read for
// the scheduled look (look.mjs, DUE), in every project that takes the core. A verdict of the stand-in's posted on one
// idea, by the owner's account (stand-in-record.mjs's `verdict`), shows a call, and a call gives its verdict on every
// open idea that lacks one. An idea `stand-in-record.mjs --open` lists now as lacking one, that had stood a day on that
// list when a call's verdict was posted, was missed by that call. Its time on the list counts from the last of its
// filing by the owner's account, or the owner's first comment taking it up, and its label `enhancement` (the last
// `labeled` event of its issue that names it; its filing where none does). It names each idea missed with its mend.
// Left to reviews: a call that posts no verdict, which leaves no mark; whether a "later"'s condition is measured; what a
// verdict rests on, and whether the archives were searched. In the look it fails nothing; run alone, it exits 1 where
// an idea was missed. gh and Node's own modules.
//
//   node core/scripts/stand-in-missed.mjs --repo <owner>/<name> [--owner <account>]
//       what the look's issue would say now, the verdicts and comments of <account> (the repository's owner where none
//       is named)
import { aLogin, aRepository, oneLine } from "./guards.mjs";
import { ghApi, pagesOf } from "./labels.mjs";
import { timeOf } from "./moment.mjs";
import { byAgent, entry, lacking, verdict } from "./stand-in-record.mjs";
import { started } from "./started.mjs";
import { own as ownMend } from "./own-mend.mjs";

export const TITLE = "Ideas a call of the stand-in's missed";
const DAY = 86400000;

// When each open idea that lacks a verdict came onto the list, and the first call after a day there: ideas as
// { issue, title, owner, at } (owner: whether the owner's account filed it; at: its filing), comments as stand-in-record
// reads them ({ issue, at, body, writer }), and `labelled`, the time of each idea's last label `enhancement` by issue.
export function missed(ideas, comments, labelled = new Map()) {
  const sorted = [...comments].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const taken = new Map();
  for (const c of sorted) if (c.writer && !verdict(c.body) && !byAgent(c.body) && !taken.has(String(c.issue))) taken.set(String(c.issue), timeOf(c.at));
  const calls = sorted.filter(c => c.writer && verdict(c.body) && timeOf(c.at) !== null);
  const found = [];
  for (const i of lacking(ideas, comments).none) {
    const from = i.owner ? timeOf(i.at) : taken.get(String(i.issue));
    const since = Math.max(from ?? -Infinity, timeOf(labelled.get(String(i.issue))) ?? timeOf(i.at) ?? -Infinity);
    if (!Number.isFinite(since)) continue;
    const call = calls.find(c => timeOf(c.at) >= since + DAY);
    if (call) found.push({ ...i, since: new Date(since).toISOString(), call: { issue: String(call.issue), at: call.at } });
  }
  return found;
}

export const body = found => [
  `Open ideas that had stood a day on the stand-in's list when a call of its gave a verdict, and still hold none (roles/stand-in.md, "It searches the owner's reasoning"; \`node core/scripts/stand-in-missed.mjs\`):`,
  ...found.map(f => `${entry(f)}: on the list since ${f.since.slice(0, 10)}, missed by the call whose verdict stands on #${f.call.issue} (${String(f.call.at).slice(0, 10)})`),
  ownMend`Mend: call the stand-in with the list \`node core/scripts/stand-in-record.mjs --open\` gives, whole, so that it posts its verdict on each`,
].join("\n");

// What GitHub gives, as missed() reads it: the open ideas, every comment, and the label's time of each idea that lacks
// a verdict alone (its issue's events), each read by `gh`.
export function readFrom(repo, who, gh = ghApi) {
  const same = login => String(login ?? "").toLowerCase() === who.toLowerCase(); // (GitHub's logins ignore case)
  const comments = pagesOf(`repos/${repo}/issues/comments?sort=created`, gh)
    .map(c => ({ issue: String(c?.issue_url ?? "").split("/").pop(), at: c?.created_at, body: c?.body, writer: same(c?.user?.login) }));
  const ideas = pagesOf(`repos/${repo}/issues?state=open&labels=enhancement`, gh)
    .filter(i => i && !i.pull_request && Number.isInteger(i.number) && i.number > 0) // (a number in no form names no route)
    .map(i => ({ issue: String(i.number), title: i.title, owner: same(i.user?.login), at: i.created_at }));
  const labelled = new Map();
  for (const i of lacking(ideas, comments).none) {
    const last = pagesOf(`repos/${repo}/issues/${i.issue}/events`, gh).filter(e => e?.event === "labeled" && e.label?.name === "enhancement").at(-1);
    if (last) labelled.set(i.issue, last.created_at);
  }
  return { ideas, comments, labelled };
}

// The scheduled look's reader (look.mjs, DUE): its issue, its body null where no call missed an idea, so the look
// closes it; unread where GitHub could not be read.
export function dueIssue({ repo, owner }, gh = ghApi) {
  if (!aRepository(repo ?? "")) return null;
  const who = aLogin(owner) ? owner : repo.split("/")[0];
  try {
    const { ideas, comments, labelled } = readFrom(repo, who, gh);
    const found = missed(ideas, comments, labelled);
    return found.length ? { title: TITLE, owner: false, body: body(found) } : { title: TITLE, body: null };
  } catch (e) { return { title: TITLE, body: null, unread: `the ideas and the stand-in's verdicts could not be read: ${oneLine(String(e?.message ?? e)).slice(0, 200)}` }; }
}

function main(argv) {
  const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const repo = opt("--repo"), owner = opt("--owner") ?? String(repo).split("/")[0];
  if (!aRepository(repo ?? "") || !aLogin(owner)) { console.error(ownMend`FAIL: no repository was named, or the owner is no account's login. Mend: run node core/scripts/stand-in-missed.mjs --repo <owner>/<name> [--owner <account>]`); return 1; }
  const d = dueIssue({ repo, owner });
  if (d.unread) { console.error(`FAIL: ${d.unread}`); return 1; }
  console.log(d.body === null ? "None: no call of the stand-in's missed an open idea." : `FAIL: ${d.body}`);
  return d.body === null ? 0 : 1;
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
