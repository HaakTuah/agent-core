// The daily reading of the Dependabot alerts (floor/topics/weaknesses.md, rule 9's first point; tasks/updates.md, "An
// alert Dependabot does not mend"; #1142): run once a day on an orchestrator's wake (roles/orchestrator.md), from the
// project's root, with the session's own sign-in through gh. It reads the repository's open Dependabot alerts and, of
// each, only what the task needs (its number, when it was opened, its link, the package, its ecosystem and manifest, the
// advisory's id and the first fixed version), never an advisory's own text, which is outsiders' (floor rule 4). Each
// alert open more than a day with no open pull request of Dependabot's for its package becomes one bug issue, labelled
// bug, queued and by:orchestrator, worded as Dependabot's pull requests are: what it updates, and that it fixes a
// published advisory. An alert whose issue stands, in any state and under any label, opened by the owner's account or this
// sign-in, is never filed again: the alert's number is in its title, alone, in a list or in a range. Where the sign-in cannot read the alerts (the host's job token cannot; floor rule 1 makes no key for it), it
// says it read nothing and why, and fails nothing. It reads no secret-scanning or code-scanning alert, and dismisses
// none. It writes issues alone, and fails nothing (exit 0), save on a wrong option. gh, git and Node's own modules.
//
//   node core/scripts/alerts.mjs          read the alerts and file each task
//   node core/scripts/alerts.mjs --dry    what it would file; it writes nothing

import { repoOf } from "./inbox.mjs";
import { parseBounded } from "./guards.mjs";
import { CORE } from "./core-address.mjs";
import { ghApi, pagesOf } from "./labels.mjs";
import { plain } from "./look-kinds.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

export const DAY = 24 * 3600 * 1000;
export const LABELS = ["bug", "queued", "by:orchestrator"];
const DEPENDABOT = "dependabot[bot]";
// The fields read of each alert, nothing of the advisory's text (gh's --jq, one object a line).
const FIELDS = ".[] | {number, created_at, html_url, package: .dependency.package, manifest: .dependency.manifest_path, ghsa: .security_advisory.ghsa_id, fixed: .security_vulnerability.first_patched_version.identifier}";

// A value of GitHub's made one plain line, with no backtick to break its code span.
const bare = text => plain(text).replace(/`/g, "'").trim();

// The title of an alert's issue, which finds it again: the alert's number makes it one of its own.
export const titleOf = a => `Update ${bare(a.package?.name)} (${bare(a.package?.ecosystem)}): it fixes a published advisory (Dependabot alert ${a.number})`;

// The alerts an issue's title names, as [first, last] pairs: after "Dependabot alert" or "Dependabot alerts", one number or
// several joined by ",", "&" or "and", with "-" (or a longer dash) or "to" between the ends of a range ("alerts 24, 25
// and 28-37"; "alert 28 to 37"). A range read backwards names nothing. A title is read to 300 characters, a number to 7
// digits; nothing is expanded, so a range of any size costs one pair.
const LISTED = /dependabot alerts?\s+#?\d{1,7}(?!\d)(?:\s*(?:,\s*and\b|,|&|\band\b|\bto\b|[-–—])\s*#?\d{1,7}(?!\d))*/gi;
export const alertsNamedIn = title => {
  const spans = [];
  if (typeof title !== "string") return spans;
  for (const [list] of title.slice(0, 300).matchAll(LISTED)) {
    const t = list.slice(list.search(/\d/)).match(/\d+|\bto\b|[-–—]/gi);
    for (let i = 0; i < t.length; i++) {
      const range = i + 2 < t.length && /^(?:to|[-–—])$/i.test(t[i + 1]) && /^\d/.test(t[i + 2]);
      const first = Number(t[i]), last = range ? Number(t[i + 2]) : first;
      if (last >= first) spans.push([first, last]);
      if (range) i += 2;
    }
  }
  return spans;
};

// Whether an open pull request of Dependabot's is for the package, by Dependabot's own forms alone: its title ("Bump <name>
// from …", names joined by ", " or " and "), its branch (`dependabot/<ecosystem>/[<folder>/]<name>-<version>`), and its
// description's lines "Bumps [<name>](…)" and "Updates `<name>` from" ahead of the first `<details>`, where the release
// notes, outsiders' text, begin. A name is matched whole, ignoring case; the branch, which drops a scope's `@`, is read only
// where the title and the description name no package.
const lower = s => String(s ?? "").toLowerCase();
const namesOf = pull => {
  const names = new Set(), title = /^Bump (.+?)(?: from \S+ to \S+)?(?: in \S+)?$/i.exec(String(pull.title ?? "").trim().slice(0, 300))?.[1];
  if (title) for (const n of title.split(/, | and /).map(n => n.trim())) if (n && !/\s/.test(n)) names.add(lower(n));
  // (a group's title, "Bump the pip group with 2 updates", names no package: no name holds a space)
  for (const line of String(pull.body ?? "").slice(0, 65536).split(/<details>/i)[0].split("\n")) {
    if (/^Bumps /.test(line)) for (const m of line.matchAll(/\[([^[\]\s]+)\]\(/g)) names.add(lower(m[1]));
    const updates = /^Updates `([^`\s]+)` from /.exec(line);
    if (updates) names.add(lower(updates[1]));
  }
  return names;
};
const named = ({ pull, names }, name) => {
  const esc = lower(name).replace(/^@/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const branch = lower(pull.head?.ref).slice(0, 300).replace(/^dependabot\/[^/]+\//, "");
  if (names.size) return names.has(lower(name));
  return lower(pull.head?.ref).startsWith("dependabot/") && new RegExp(`(?:^|/)${esc}-\\d[\\w.+-]*$`).test(branch);
};

// The alerts that are tasks: open more than a day at `at`, with no open pull request of Dependabot's for the package.
// (each pull request's names read once, so the reading takes time in step with the alerts plus the pull requests)
export const tasksOf = (alerts, pulls, at) => {
  const bots = pulls.filter(p => p.user?.login === DEPENDABOT && p.state !== "closed").map(pull => ({ pull, names: namesOf(pull) }));
  return alerts.filter(a => Number.isInteger(a.number) && a.package?.name
    && Date.parse(at) - Date.parse(a.created_at) > DAY
    && !bots.some(b => named(b, String(a.package.name))));
};

// The issue's attribution line: it is filed under the sign-in's login, and an agent's text says so (floor rule 4).
const SIGNED = `---\n_Generated by [the daily reading of the Dependabot alerts](https://github.com/${CORE}/blob/main/scripts/alerts.mjs)_`;

// The body of an alert's issue.
export const bodyOf = a => {
  const ghsa = /^GHSA(?:-[a-z0-9]{4}){3}$/i.test(String(a.ghsa ?? "")) ? a.ghsa : null, fixed = a.fixed ? `\`${bare(a.fixed)}\`` : "no version yet";
  return [`Dependabot alert ${a.number} has stood open more than a day with no open pull request of Dependabot's for its package. It is a bug task ("Bugs don't wait"), mended as any update (\`tasks/updates.md\`, "An alert Dependabot does not mend").`, "",
    `- Package: \`${bare(a.package.name)}\` (${bare(a.package.ecosystem)}), in \`${bare(a.manifest)}\``,
    `- Published advisory: ${ghsa ? `[${ghsa}](https://github.com/advisories/${ghsa})` : "named in the alert"}; first fixed version: ${fixed}`,
    `- The alert, which its repository's admins see: ${/^https:\/\/github\.com\/[\w./-]+$/.test(String(a.html_url ?? "")) ? a.html_url : "in the Security tab"}`, "",
    "Take a version that fixes it, of the package or of the one that brings it in, or the package manager's override, through the lookup, the licence check, the tests and the reviews. Where none passes, judge whether the weak code is reached: where it is not, file an issue labelled `needs-owner` asking the owner to dismiss the alert as \"Risk is tolerable\", with that reason; where it is, report it privately (floor rule 9, \"Reporting a weakness\"), never in an issue. Where the advisory says the version is malicious, floor rule 7's \"A package found bad goes at once\" takes it instead. Say nothing here of how it could be attacked.", "",
    "Found while: the orchestrator's daily reading of the Dependabot alerts (`core/scripts/alerts.mjs`).", "", SIGNED].join("\n");
};

// The open alerts, or { unread } with why they could not be read with this sign-in.
export function readAlerts(repo, gh = ghApi) {
  try { return { alerts: String(gh("--paginate", `repos/${repo}/dependabot/alerts?state=open&per_page=100`, "--jq", FIELDS)).split("\n").filter(l => l.trim()).map(l => parseBounded(l)) }; }
  catch (e) {
    const why = /\bHTTP 403\b/.test(String(e?.message)) ? "this sign-in may not read them, or Dependabot alerts are off" : /\bHTTP 404\b/.test(String(e?.message)) ? "GitHub shows them to no one this sign-in stands for" : "GitHub gave no answer";
    return { unread: why };
  }
}

// The reading: what it filed, or would file with `dry`, and each line it said. `gh` is GitHub's way in, or a test's.
export function reading({ repo, at = new Date().toISOString(), dry = false, gh = ghApi, say = console.log }) {
  const read = readAlerts(repo, gh);
  if (read.unread) { say(`The Dependabot alerts of ${repo} read nothing: ${read.unread}. Nothing waits on it; a session whose sign-in reads them reads them at its wake.`); return { unread: read.unread, filed: [] }; }
  let pulls, issues;
  try { pulls = pagesOf(`repos/${repo}/pulls?state=open`, gh); issues = pagesOf(`repos/${repo}/issues?state=all`, gh).filter(i => !i.pull_request); }
  catch { say(`The pull requests or issues of ${repo} could not be read, so no alert was filed. Run it again where gh answers.`); return { unread: "the pull requests or issues", filed: [] }; }
  // (an issue counts only where the owner's account or this sign-in opened it: anyone may file a bug under the same title)
  let me = null; try { me = String(gh("user", "--jq", ".login")).trim() || null; } catch { /* the owner's account alone */ }
  const trusted = new Set([repo.split("/")[0], me].filter(Boolean).map(l => l.toLowerCase()));
  // (whatever its label: an issue that names several alerts, as a dismissal asked of the owner does, carries no bug label)
  const spans = issues.filter(i => trusted.has(String(i.user?.login ?? "").toLowerCase())).flatMap(i => alertsNamedIn(i.title)), filed = [];
  for (const a of tasksOf(read.alerts, pulls, at)) {
    const title = titleOf(a);
    if (spans.some(([first, last]) => a.number >= first && a.number <= last)) continue;
    if (!dry) { try { gh("--method", "POST", `repos/${repo}/issues`, "-f", `title=${title}`, "-f", `body=${bodyOf(a)}`, ...LABELS.flatMap(l => ["-f", `labels[]=${l}`])); } catch { say(own`FAIL: the issue "${title}" could not be filed. Mend: file it by hand with the labels ${LABELS.join(", ")}, or run this again where gh may write issues`); continue; } }
    filed.push(title); say(`${dry ? "Would file" : "Filed"}: ${title}`);
  }
  say(`Dependabot alerts read: ${read.alerts.length} open, ${filed.length} ${dry ? "to file" : "filed"}.`);
  return { filed };
}

function main(args) {
  const odd = args.find(a => a !== "--dry");
  if (odd) { console.error(own`FAIL: ${odd} is no option of alerts.mjs. Mend: run it with no option, or with --dry`); return 1; }
  const repo = repoOf(gitSync(["config", "--get", "remote.origin.url"], { encoding: "utf8" }).stdout);
  if (!repo) { console.log("The Dependabot alerts read nothing: this clone's origin is not on github.com."); return 0; }
  reading({ repo, dry: args.includes("--dry") });
  return 0;
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
