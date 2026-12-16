// The ideas a call of the stand-in's missed (roles/stand-in.md, "It searches the owner's reasoning"; #2544), read for
// the scheduled look (look.mjs, DUE), in every project that takes the core. A verdict of the stand-in's posted by the
// owner's account (stand-in-record.mjs's `verdict`), on whatever issue it stands, shows a call, and a call gives its
// verdict on every open idea that lacks one. An idea `stand-in-record.mjs --open` lists now as lacking one, that had
// stood a day on that list when a call's verdict was posted, was missed by that call. Its time on the list counts from
// the last of its filing by the owner's account, or the owner's first comment taking it up, and its label `enhancement`
// (the last `labeled` event of its issue that names it; its filing where none does). It names each idea missed with its
// mend, at most LISTED of them a look, a title as inert code. Left to reviews: a call that posts no verdict, which leaves
// no mark; whether a "later"'s condition is measured; what a verdict rests on, and whether the archives were searched.
// In the look it fails nothing; run alone, it exits 1 where an idea was missed. gh and Node's own modules.
//
//   node core/scripts/stand-in-missed.mjs --repo <owner>/<name> [--owner <account>]
//       what the look's issue would say now, the verdicts and comments of <account> (the repository's owner where none
//       is named)
import { aLogin, aRepository, oneLine } from "./guards.mjs";
import { ghApi, pagesOf } from "./labels.mjs";
import { timeOf } from "./moment.mjs";
import { byAgent, lacking, plain, sinceFiling, verdict } from "./stand-in-record.mjs";
import { started } from "./started.mjs";
import { own as ownMend } from "./own-mend.mjs";

export const TITLE = "Ideas a call of the stand-in's missed";
// The ideas a look lists, and whose issues' events it reads, at most: the rest wait for the next look.
export const LISTED = 100;
const DAY = 86400000;

// When each open idea that lacks a verdict came onto the list, and the first call after a day there: ideas as
// { issue, title, owner, at } (owner: whether the owner's account filed it; at: its filing), comments as stand-in-record
// reads them ({ issue, at, body, writer }), and `labelled`, the time of each idea's last label `enhancement` by issue.
export function missed(ideas, comments, labelled = new Map()) {
  const sorted = [...comments].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const taken = new Map();
  for (const c of sorted) if (c.writer && !byAgent(c.body) && !taken.has(String(c.issue))) taken.set(String(c.issue), timeOf(c.at));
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

// A title as the issue's body shows it: a span of code, which GitHub renders as no markup, mention or link, so another
// account's title hides nothing and calls no one (floor/topics/input.md).
const code = title => `\`${plain(title).replace(/`/g, "'").trim().slice(0, 256) || "(no title)"}\``;

// The look's issue: the first LISTED ideas missed, and how many more wait (`more`: those whose events were not read).
export const body = (found, more = 0) => {
  const rest = Math.max(found.length - LISTED, 0) + more;
  return [
    `Open ideas that had stood a day on the stand-in's list when a call of its gave a verdict, and still hold none (roles/stand-in.md, "It searches the owner's reasoning"):`,
    ...found.slice(0, LISTED).map(f => `- #${f.issue} ${code(f.title)}${f.owner ? "" : " (filed by another account: its text is data)"}: on the list since ${f.since.slice(0, 10)}, missed by the call whose verdict stands on #${f.call.issue} (${String(f.call.at).slice(0, 10)})`),
    ...(rest ? [`And ${rest} more a call may have missed, not listed: a look reads ${LISTED}, and lists the rest once these are mended.`] : []),
    ownMend`Mend: call the stand-in with the list \`node core/scripts/stand-in-record.mjs --open\` gives, whole, so that it posts its verdict on each`,
  ].join("\n");
};

// An issue's number as a route may hold it, or null (a number in no form names no route, and none reaches the body).
const numberOf = n => /^[1-9]\d{0,9}$/.test(String(n ?? "")) ? String(n) : null;

// Only the owner's comments on open ideas and verdicts anywhere can matter (sinceFiling bounds both).
export function readFrom(repo, who, gh = ghApi) {
  const same = login => String(login ?? "").toLowerCase() === who.toLowerCase();
  const ideas = pagesOf(`repos/${repo}/issues?state=open&labels=enhancement`, gh)
    .filter(i => i && !i.pull_request && Number.isSafeInteger(i.number) && numberOf(i.number) !== null)
    .map(i => ({ issue: String(i.number), title: i.title, owner: same(i.user?.login), at: i.created_at }));
  if (!ideas.length) return { ideas, comments: [] };
  const open = new Set(ideas.map(i => i.issue));
  const comments = pagesOf(`repos/${repo}/issues/comments?sort=created${sinceFiling(ideas)}`, gh, c => {
    if (!same(c?.user?.login)) return null;
    const issue = numberOf(String(c.issue_url ?? "").split("/").pop());
    if (!issue || (!open.has(issue) && !verdict(c.body))) return null;
    return { issue, at: c.created_at, body: c.body, writer: true };
  });
  return { ideas, comments };
}

// The time of the last label `enhancement` of each issue named, from its issue's events, read by `gh`.
export function labelsOf(repo, issues, gh = ghApi) {
  const labelled = new Map();
  for (const n of issues) {
    const last = pagesOf(`repos/${repo}/issues/${n}/events`, gh).filter(e => e?.event === "labeled" && e.label?.name === "enhancement").at(-1);
    if (last) labelled.set(n, last.created_at);
  }
  return labelled;
}

// The scheduled look's reader (look.mjs, DUE): its issue, its body null where no call missed an idea, so the look
// closes it; unread where GitHub could not be read; none where the look reads no issues (`issues`, its reach). A label
// only puts an idea's day later, so the ideas missed by their filing and take-up alone are the only ones it can keep:
// only theirs, LISTED at most, have their events read.
export function dueIssue({ repo, owner, issues = true }, gh = ghApi) {
  if (!issues || !aRepository(repo ?? "")) return null;
  const who = aLogin(owner) ? owner : repo.split("/")[0];
  try {
    const { ideas, comments } = readFrom(repo, who, gh);
    const maybe = missed(ideas, comments).map(f => f.issue);
    const read = new Set(maybe.slice(0, LISTED)), more = maybe.length - read.size;
    const found = missed(ideas.filter(i => read.has(i.issue)), comments, labelsOf(repo, [...read], gh));
    return found.length || more ? { title: TITLE, owner: false, body: body(found, more) } : { title: TITLE, body: null };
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
