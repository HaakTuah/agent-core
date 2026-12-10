// Tests of the daily reading of the Dependabot alerts (scripts/alerts.mjs; #1142), on a stand-in for GitHub: an alert
// with an open pull request of Dependabot's for its package is no task, one without becomes a bug issue, worded as an
// update, once; an answer refusing the read reads nothing and says so. The alerts are made up, plainly so: no package
// or advisory here is real. Node's own modules.
//
//   node tests/alerts-test.mjs
import { fileURLToPath } from "node:url";
import { DAY, LABELS, alertsNamedIn, bodyOf, reading, tasksOf, titleOf } from "../scripts/alerts.mjs";
import { quick } from "../scripts/hostile.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

const at = "2030-01-10T12:00:00Z", old = new Date(Date.parse(at) - 2 * DAY).toISOString(), fresh = new Date(Date.parse(at) - 3600 * 1000).toISOString();
const alert = (number, name, created_at = old) => ({ number, created_at, html_url: `https://github.com/stand-in/repo/security/dependabot/${number}`, package: { ecosystem: "pip", name }, manifest: "package-lock.json", ghsa: "GHSA-aaaa-bbbb-cccc", fixed: "9.9.9" });
const pull = (title, ref, login = "dependabot[bot]") => ({ title, head: { ref }, body: "", user: { login }, state: "open" });

// A stand-in for gh: the alerts (or a refusal), the open pull requests, the issues, and each issue it is asked to make.
function stand({ alerts = [], pulls = [], issues = [], refuse = null }) {
  const made = [], labels = [];
  const gh = (...a) => {
    if (a[0] === "--method") { const f = a.filter((_, i) => a[i - 1] === "-f"); made.push(Object.fromEntries(f.map(x => x.split(/=(.*)/s).slice(0, 2))).title); labels.push(f.filter(x => x.startsWith("labels[]=")).map(x => x.slice(9))); return "{}"; }
    if (a[0] === "user") return "session-account\n";
    const route = a.find(x => x.startsWith("repos/"));
    if (route.includes("/dependabot/alerts")) { if (refuse) throw new Error(`gh: ${refuse}`); return alerts.map(x => JSON.stringify(x)).join("\n"); }
    if (route.includes("/pulls")) return JSON.stringify(route.includes("page=1&") || route.endsWith("page=1") ? pulls : []);
    // (an issues route that asks for a label gets only the issues that hold it, as GitHub answers)
    if (route.includes("/issues")) { const want = /[?&]labels=([^&]+)/.exec(route)?.[1]; return JSON.stringify(route.endsWith("page=1") ? issues.filter(i => !want || (i.labels ?? []).some(l => l.name === want)) : []); }
    throw new Error(`no stand-in for ${route}`);
  };
  return { gh, made, labels };
}
const run = (s, dry = false) => { const said = []; const got = reading({ repo: "stand-in/repo", at, dry, gh: s.gh, say: l => said.push(l) }); return { ...got, said: said.join("\n") }; };

// ---- the three cases the issue names ----
{
  const s = stand({ alerts: [alert(7, "made-up-widget")], pulls: [pull("Bump made-up-widget from 1.0.0 to 9.9.9", "dependabot/npm_and_yarn/made-up-widget-9.9.9")] });
  const got = run(s);
  ok(got.filed.length === 0 && s.made.length === 0, "an alert with an open pull request of Dependabot's for its package is no task");
}
{
  const s = stand({ alerts: [alert(8, "made-up-gadget")] });
  const got = run(s);
  ok(got.filed.length === 1 && s.made[0] === titleOf(alert(8, "made-up-gadget")), "an alert open more than a day with no such pull request is filed as one issue", JSON.stringify(s.made));
  ok(JSON.stringify(s.labels) === JSON.stringify([LABELS]), "it is filed with the labels bug, queued and by:orchestrator", JSON.stringify(s.labels));
  ok(/Dependabot alert 8\)$/.test(s.made[0] ?? "") && /fixes a published advisory/.test(s.made[0] ?? ""), "its title names the package and the alert, and that it fixes a published advisory");
}
{
  const s = stand({ alerts: [alert(9, "made-up-gizmo")], refuse: "HTTP 403: Resource not accessible by integration" });
  const got = run(s);
  ok(got.unread && got.filed.length === 0 && s.made.length === 0 && /read nothing/.test(got.said) && /may not read them/.test(got.said), "an answer refusing the read reads nothing, files nothing and says so", got.said);
  const none = run(stand({ refuse: "HTTP 404: Not Found" }));
  ok(none.unread && /read nothing/.test(none.said), "a 404 reads nothing and says so too");
}

// ---- what else it holds ----
ok(tasksOf([alert(10, "made-up-thing", fresh)], [], at).length === 0, "an alert open less than a day is left for Dependabot's own pull request");
ok(tasksOf([alert(11, "made-up-thing")], [pull("Bump made-up-thing from 1 to 2", "x", "someone")], at).length === 1, "a pull request of another account's for the package does not count as Dependabot's");
ok(tasksOf([alert(12, "made-up-thing")], [pull("Bump made-up-thing-extra from 1 to 2", "dependabot/npm_and_yarn/made-up-thing-extra-2")], at).length === 1, "a pull request for a package whose name only starts with the alert's does not count");
{
  const bot = (title, ref, body) => ({ ...pull(title, ref), body });
  const left = (name, p) => tasksOf([alert(20, name)], [p], at).length === 1;
  ok(left("made-up-thing", bot("Bump made-up-other from 1 to 2", "dependabot/pip/made-up-other-2", "Bumps [made-up-other](https://example.invalid) from 1 to 2.\n<details>\n<summary>Changelog</summary>\nBumps [made-up-thing](https://example.invalid) to 3; made-up-thing is faster\n</details>")), "a package named only in another's release notes or prose does not count");
  ok(left("widget", bot("Bump widget.merge from 1 to 2", "dependabot/pip/widget.merge-2", "")), "nor one whose name runs on past the alert's with a dot");
  ok(left("made-up-thing", bot("Update the made-up-thing docs", "made-up-thing-2", "made-up-thing")), "nor a title, branch or line that is not in Dependabot's form");
  ok(!left("@made-up/scoped", bot("Bump the npm group with 2 updates", "dependabot/npm_and_yarn/made-up/scoped-2", "")), "a scoped package's branch counts");
  ok(left("made-up-foo", bot("Bump @made-up/made-up-foo from 1 to 2", "dependabot/npm_and_yarn/made-up/made-up-foo-2", "Bumps [@made-up/made-up-foo](https://example.invalid) from 1 to 2.")), "a scoped package's pull request does not count for the bare name its branch ends in");
  ok(!left("made-up-thing", bot("chore(deps): bump made-up-thing", "dependabot/pip/site/made-up-thing-2", "")), "where the title and description name none, the branch counts, in a folder too");
  ok(!left("made-up-thing", bot("Bump the pip group with 2 updates", "dependabot/pip/pip-1a2b3c", "Bumps the pip group with 2 updates.\nUpdates `made-up-thing` from 1 to 2")), "a grouped pull request's line \"Updates `<name>` from\" counts");
  ok(!left("made-up-thing", bot("Bump made-up-a and made-up-thing in /app", "dependabot/pip/app/multi-1", "")), "a title that names several packages counts for each");
}
ok(tasksOf([alert(13, "made-up-thing")], [pull("Bump the npm group across 1 directory with 3 updates", "dependabot/npm_and_yarn/npm-1a2b3c")].map(p => ({ ...p, body: "Bumps [made-up-thing](https://example.invalid) from 1 to 2." })), at).length === 0, "a grouped pull request whose description names the package counts");
{
  const s = stand({ alerts: [alert(14, "made-up-part")], issues: [{ title: titleOf(alert(14, "made-up-part")), state: "closed", user: { login: "stand-in" } }] });
  ok(run(s).filed.length === 0 && s.made.length === 0, "an alert whose issue the owner's account opened stands, even closed, is never filed again");
  const mine = stand({ alerts: [alert(18, "made-up-part")], issues: [{ title: titleOf(alert(18, "made-up-part")), state: "open", user: { login: "Session-Account" } }] });
  ok(run(mine).filed.length === 0, "nor one whose issue this sign-in opened");
  const theirs = stand({ alerts: [alert(19, "made-up-part")], issues: [{ title: titleOf(alert(19, "made-up-part")), state: "closed", user: { login: "an-outsider" } }] });
  ok(run(theirs).filed.length === 1 && theirs.made.length === 1, "an issue another account filed under the same title does not stop it being filed");
}
// ---- an issue that names several alerts in its title (#2418): by a list or a range, under any label ----
{
  const named = (title, over = {}) => ({ title, state: "open", user: { login: "stand-in" }, labels: [{ name: "needs-owner" }], ...over });
  const made = (issues, numbers) => { const s = stand({ alerts: numbers.map(n => alert(n, `made-up-p${n}`)), issues }); run(s); return s.made.map(t => Number(/alert (\d+)\)$/.exec(t)[1])); };
  const two = named('Dismiss Dependabot alerts 24, 25, 27 and 28-37 (made-up bundled packages) as "Risk is tolerable"');
  const all = [23, 24, 25, 26, 27, 28, 30, 37, 38];
  ok(JSON.stringify(made([two], all)) === JSON.stringify([23, 26, 38]), "alerts named in a list and a range count as filed, whatever the issue's label; their neighbours do not", JSON.stringify(made([two], all)));
  ok(made([named("Dependabot alert 28 to 37 are mended")], [27, 28, 33, 37, 38]).join() === "27,38", "a range written with \"to\" counts, its ends included");
  ok(made([named("Dependabot alerts 5 – 7")], [4, 5, 6, 7, 8]).join() === "4,8", "so does one with a long dash");
  ok(made([named("Dependabot alerts 1, 2, and 4 & 6")], [1, 2, 3, 4, 5, 6]).join() === "3,5", "a list joined by commas, \"and\" and \"&\" counts each number");
  ok(made([named("Dependabot alert #12 (a note)")], [11, 12, 13]).join() === "11,13", "one number counts, a hash before it too");
  ok(made([named("Dependabot alerts 9-3")], [3, 5, 9]).join() === "3,5,9", "a range read backwards names nothing");
  ok(made([named("Mend 24 alerts in 28-37 later")], [24, 30]).join() === "24,30", "numbers not after \"Dependabot alert(s)\" name no alert");
  ok(made([named("Dependabot alerts 24-37", { user: { login: "an-outsider" } })], [24, 30]).join() === "24,30", "an issue another account filed names none, in a range as in a title");
  ok(made([named("Dependabot alerts 24-37", { pull_request: {} })], [24, 30]).join() === "24,30", "nor does a pull request's title");
  ok(made([named("Dependabot alerts 1-9999999999999")], [5, 10000000]).join() === "5,10000000", "a number past 7 digits makes no range, so none is read whole or expanded");
  ok([undefined, null, 7, ["Dependabot alert 5"], { toString: () => "Dependabot alert 5" }].every(t => alertsNamedIn(t).length === 0), "a title that is missing or no string names no alert");
  ok(quick(() => alertsNamedIn(`Dependabot alerts ${"1, ".repeat(5000)}x`).length < 200 && alertsNamedIn(`Dependabot alerts ${"1 ".repeat(5000)}`).length >= 0), "a title of GitHub's longest, a long list or run of numbers, is read within 5 s");
}
{
  const s = stand({ alerts: [alert(15, "made-up-piece")] });
  ok(run(s, true).filed.length === 1 && s.made.length === 0, "--dry says what it would file and writes nothing");
}
{
  const b = bodyOf({ ...alert(16, "made-`odd`\u0007name"), ghsa: "not an id", html_url: "javascript:alert(1)" });
  ok(!/`odd`/.test(b) && !/\u0007/.test(b) && /named in the alert/.test(b) && /in the Security tab/.test(b) && !/javascript:/.test(b), "GitHub's values are made plain, and an id or link out of its form is left out");
  ok(/\n---\n_Generated by \[the daily reading of the Dependabot alerts\]\(/.test(bodyOf(alert(17, "made-up-bit"))), "its body ends with an agent's attribution line, so it never reads as the owner's own word");
  ok(/^Found while: /m.test(bodyOf(alert(17, "made-up-bit"))) && /needs-owner/.test(bodyOf(alert(17, "made-up-bit"))) && /never in an issue/.test(bodyOf(alert(17, "made-up-bit"))), "its body says where it was found, the dismissal to ask the owner for, and the private report");
  ok(LABELS.includes("bug") && LABELS.includes("queued"), "it is filed as a bug, which needs no line in the queue");
}

// ---- hostile input (SECURITY.md, rule 5): a pull request's description and title of GitHub's most, within 5 s ----
{
  const big = "Bumps " + "[".repeat(65530), many = Array.from({ length: 50 }, (_, i) => alert(100 + i, `made-up-${i}`));
  const pulls = Array.from({ length: 20 }, () => ({ ...pull("Bump " + "a ".repeat(150) + "from 1 to 2", `dependabot/pip/${"a-".repeat(150)}`), body: big }));
  ok(quick(() => tasksOf(many, pulls, at).length === 50), "fifty alerts against twenty pull requests whose descriptions are a 65,536-character run of [ answer within 5 s");
  ok(quick(() => tasksOf(many, [{ ...pull("Bump x", "dependabot/pip/x-1"), body: `Bumps ${"[a](".repeat(16000)}` }], at).length === 50), "and a run of unclosed links too");
}

// ---- what holds "the owner alone dismisses" and "no session reads secret-scanning alerts", in part ----
{
  const { existsSync, readdirSync, readFileSync, statSync } = await import("node:fs");
  const files = dir => readdirSync(dir).flatMap(n => { const p = `${dir}/${n}`; return statSync(p).isDirectory() ? (n === "node_modules" ? [] : files(p)) : [p]; });
  const root = fileURLToPath(new URL("..", import.meta.url)).replaceAll("\\", "/"), mine = "tests/alerts-test.mjs";
  const all = ["scripts", ".github", ".claude", ".codex", ".kiro", ".agents", "setup", "tests"].filter(d => existsSync(root + d)).flatMap(d => files(`${root}${d}`).map(p => p.slice(root.length))).filter(p => p !== mine);
  const reads = all.filter(p => /(?:secret|code)-scanning\/alerts/.test(readFileSync(root + p, "utf8")));
  ok(reads.length === 0, "no script, workflow, hook or set-up of the core's reads secret-scanning or code-scanning alerts", reads.join(", "));
  const others = all.filter(p => p !== "scripts/alerts.mjs" && /dependabot\/alerts/.test(readFileSync(root + p, "utf8")));
  ok(others.length === 0, "only alerts.mjs calls the Dependabot alerts", others.join(", "));
  const calls = readFileSync(`${root}scripts/alerts.mjs`, "utf8").split("\n").filter(l => /dependabot\/alerts/.test(l) && !l.trim().startsWith("//"));
  ok(calls.length === 1 && !/--method|-X\b|PATCH|dismiss/i.test(calls[0]), "and it only reads them: no call of its writes to an alert, so none is dismissed", calls.join(" | "));
}

console.log(`${count} assertions on the reading of the Dependabot alerts`);
if (failed) { console.error(`${failed} failed`); process.exitCode = 1; }
