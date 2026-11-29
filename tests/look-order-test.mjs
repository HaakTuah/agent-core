// Tests of the scheduled look's two readings of #553: the pull requests that would merge out of order (look-order.mjs;
// #1180), with the pull requests off the default branch (#1118), and, in the core, secret scanning off in its public repository (look-host.mjs's scanningOf). Node's own
// modules only; GitHub's answers are stand-ins, and no call to gh is made.
//
//   node tests/look-order-test.mjs
import { FILES_MOST, filesOf, orderBody, orderFinding, outOfOrder, offDefault } from "../scripts/look-order.mjs";
import { scanningOf } from "../scripts/look-host.mjs";
import { settingsTask } from "../scripts/host.mjs";
import { linesOf } from "../scripts/queue.mjs";
import { TITLES } from "../scripts/look-kinds.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

// ---- pull requests that would merge out of order (#553, point 1) ----
const queue = "| Issue | Who | Waits on |\n| --- | --- | --- |\n| #10 | builder | |\n| #20 | builder | after #10 |\n| #30 | builder | #10 |\n| #40, #41 | builder | |\n| #50 | builder | after #41 |\n| #60 | builder | after #11 |\n";
const lines = linesOf(queue);
const pr = (number, body, o = {}) => ({ number, body, draft: false, own: true, ...o });
const changed = { 1: ["a.md", "b.md"], 2: ["a.md", "c.md"], 3: ["a.md"], 4: ["x.md"], 5: ["x.md"], 6: ["a.md"], 11: ["c.md"] };
const files = n => { if (!changed[n]) throw new Error("unread"); return changed[n]; };
const pairs = pulls => outOfOrder({ lines, pulls, filesOf: files });

const found = pairs([pr(1, "Fixes #10", { draft: true }), pr(2, "Fixes #20")]);
ok(found.length === 1 && found[0].later === 2 && found[0].ahead === 1 && found[0].after === 10 && found[0].files.join() === "a.md",
  "a ready pull request whose line merges after a line whose pull request is still open, the two changing one file, is listed with both", JSON.stringify(found));
ok(pairs([pr(1, "Fixes #10"), pr(2, "Fixes #20", { draft: true })]).length === 0, "a later line's draft is not listed: two open pull requests that change one file are expected (#1180)");
ok(pairs([pr(1, "Fixes #10"), pr(4, "Fixes #20")]).length === 0, "a ready later line that shares no file with the line ahead is not listed");
ok(pairs([pr(1, "Fixes #10"), pr(3, "Fixes #30")]).length === 0 && pairs([pr(3, "Fixes #10"), pr(1, "Fixes #20", { own: false })]).length === 0,
  "a line that waits on another's code (\"#10\", not \"after #10\") is the queue's to hold, not listed; a fork's pull request is no lane");
ok(pairs([pr(4, "Part of #40"), pr(5, "Closes #50")]).map(p => `${p.later}>${p.ahead}`).join() === "5>4" && pairs([pr(6, "Fixes #10"), pr(4, "Fixes #20")]).length === 0,
  "the line ahead is the one that names #n, whichever of its issues its pull request names; only the files both change count");
ok(pairs([pr(1, "Fixes #10, fixes #11"), pr(2, "Fixes #20, fixes #60")]).length === 1 && pairs([pr(11, "Fixes #9"), pr(2, "Fixes #60")]).map(p => `${p.later}>${p.ahead}:${p.files}`).join() === "2>11:c.md",
  "a pair is listed once, though its lines merge after two lines of the same pull request; \"after #n\" may name the open pull request #n itself", JSON.stringify(pairs([pr(1, "Fixes #10, fixes #11"), pr(2, "Fixes #20, fixes #60")])));
const more = { 7: ["a.md"], 8: ["a.md"], 9: ["c.md"] }; Object.assign(changed, more);
const two = linesOf("| #70, #71 | builder | after #10; after #12 |\n| #12 | builder | |\n| #80 | builder | after #10 |\n| #60 | builder | after #11 |\n| #10 | builder | |\n");
const of = pulls => outOfOrder({ lines: two, pulls, filesOf: files }).map(p => `${p.later}>${p.ahead}`).sort().join();
ok(of([pr(7, "Part of #71"), pr(1, "Fixes #10", { draft: true }), pr(9, "Fixes #12", { draft: true }), pr(8, "Fixes #80")]) === "7>1,8>1" && of([pr(7, "Part of #71"), pr(1, "Fixes #10"), pr(2, "Fixes #12")]) === "7>1,7>2",
  "every pair is listed: a line that names one of several issues, one that merges after two lines, two lines after one line ahead");
ok(of([pr(1, "Fixes #60"), pr(3, "Fixes #11")]) === "1>3" && of([pr(1, "Fixes #10, fixes #80")]) === "" && of([pr(0, "Fixes #10", { draft: true }), pr(8, "Fixes #80")]) === "" && of([pr("1", "Fixes #10", { draft: true }), pr(8, "Fixes #80")]) === "",
  "a line ahead that the queue holds no line of is the issue #n itself; a pull request never pairs with itself; one whose number is no whole number is not read");
const body = orderBody([{ later: 2, lines: [20], after: 10, ahead: 1, files: ["`x`\n- @someone", "b", "c", "d", "e", "f", "g"] }], "QUEUE.md");
ok(/^- #2 \(the line of #20, after #10\) and #1, still open: both change `'x' - @someone`, `b`, `c`, `d`, `e` and 2 more\.$/m.test(body) && !/\n- @/.test(body) && orderBody([], "QUEUE.md") === null,
  "the issue names each pair and the files both change, a name as a code span of plain text that opens no line of its own; none, and it closes", body);
const five = orderBody([{ later: 2, lines: [20, 21], after: 10, ahead: 1, files: ["a", "b", "c", "d", "e"] }], "QUEUE.md");
ok(/^Ready pull requests that would merge out of order \(`core\/scripts\/look\.mjs`[^\n]*\(`QUEUE\.md`\)[^\n]*\n\n- #2 \(the line of #20, #21, after #10\)[^\n]*`a`, `b`, `c`, `d`, `e`\.$/.test(five), "five files are named whole, under the issue's opening and a blank line", five);
ok(Object.values(TITLES).every(t => /^[A-Z][a-z ]+[a-z]$/.test(t)) && new Set(Object.values(TITLES)).size === Object.keys(TITLES).length && TITLES.order === "Pull requests that would merge out of order" && TITLES.scanning === "Secret scanning is off",
  "each kind of issue the look keeps has a title of its own, found again by it");

// pull requests off the default branch (roles/shared/work-flow.md, "The next task"; #1118)
const into = (number, base, o = {}) => pr(number, "Fixes #10", { base, trunk: "main", ...o });
const lanesOf = pulls => offDefault(pulls).map(l => `${l.number}>${l.base}`).join();
ok(lanesOf([into(1, "sweep-a"), into(2, "main"), into(3, "release", { draft: true })]) === "1>sweep-a,3>release",
  "an open pull request of this repository's own branches that merges into a branch other than the default one is listed, a draft too, since its one mend, a base changed to the default branch, is a draft's too; one into the default branch is none");
ok(lanesOf([into(1, "trunk", { trunk: "trunk" }), into(2, "main", { trunk: "trunk" })]) === "2>main",
  "the default branch is the repository's own, whatever its name");
ok(lanesOf([into(1, "sweep-a", { own: false }), into(0, "sweep-a"), into("4", "sweep-a"), into(5, "", {}), into(6, "sweep-a", { trunk: "" }), into(7, null), pr(8, "Fixes #10")]) === "",
  "a fork's pull request is no lane, a number that is no whole number is not read, and a base or default branch given as no name is never read as off it");
const lanesBody = orderBody([], "QUEUE.md", [{ number: 1, base: "sweep-`a`\n- @someone" }]);
ok(/^Pull requests that merge into a branch other than the default one \(`core\/scripts\/look\.mjs`[^\n]*"The next task"[^\n]*\n\n- #1, into `sweep-'a' - @someone`\.$/.test(lanesBody ?? "") && !/\n- @/.test(lanesBody),
  "the issue names each pull request off the default branch and the branch it merges into, a code span of plain text, under its own opening", lanesBody);
const long = orderBody([], "QUEUE.md", [{ number: 2, base: "b".repeat(5000) }]);
ok(/^- #2, into `b+…?`\.$/m.test(long ?? "") && long.length < 1500, "a base name far too long is cut, as plain() cuts any name the host gives", String(long?.length));
const bothBody = orderBody([{ later: 2, lines: [20], after: 10, ahead: 1, files: ["a"] }], "QUEUE.md", [{ number: 3, base: "b" }]);
ok(/^Ready pull requests[^\n]*\n\n- #2 [^\n]*\n\nPull requests that merge into a branch other than the default one[^\n]*\n\n- #3, into `b`\.$/.test(bothBody ?? ""), "pairs and pull requests off the default branch stand in one issue, each part under its own opening", bothBody);

// filesOf, and the finding as the look reads it
const routes = [];
const gh = route => { routes.push(route); const n = /pulls\/(\d+)\/files/.exec(route)?.[1]; if (!n) throw new Error("no such route"); return /page=1$/.test(route) ? JSON.stringify((changed[n] ?? []).map(filename => ({ filename }))) : "[]"; };
const got = [], add = (title, what, unread = null) => got.push({ title, what, unread });
orderFinding({ repo: "o/r", manifest: null, pulls: [pr(1, "Fixes #10", { draft: true }), pr(2, "Fixes #20")], gh, read: () => queue }, add);
ok(got.length === 1 && got[0].title === TITLES.order && /#2 \(the line of #20, after #10\) and #1/.test(got[0].what ?? "") && routes.every(r => /^repos\/o\/r\/pulls\/[12]\/files\?per_page=100&page=1$/.test(r)),
  "the look's issue lists the pair, read from the progress file and the files GitHub lists for each pull request alone", JSON.stringify({ got, routes }));
got.length = 0;
orderFinding({ repo: "o/r", manifest: null, pulls: [pr(1, "Fixes #10", { base: "main", trunk: "main" }), pr(7, "Part of #99", { base: "sweep-a", trunk: "main" })], gh, read: () => queue }, add);
ok(got.length === 1 && /^Pull requests that merge into a branch other than the default one[^\n]*\n\n- #7, into `sweep-a`\.$/.test(got[0].what ?? ""),
  "the look's issue lists a pull request off the default branch where no pair would merge out of order", JSON.stringify(got));
got.length = 0;
orderFinding({ repo: "o/r", manifest: null, pulls: null, gh, read: () => queue }, add);
orderFinding({ repo: "o/r", manifest: null, pulls: [pr(1, "Fixes #10"), pr(2, "Fixes #20")], gh: () => JSON.stringify([{ name: "a.md" }]), read: () => queue }, add);
ok(got.length === 2 && got.every(g => g.title === TITLES.order && g.what === null && g.unread),
  "pull requests not read, or a file of theirs not in GitHub's form, leave the issue as it stands, said: never a guess");
const throws = (f, re) => { try { f(); return false; } catch (e) { return re.test(e.message); } };
const listed = (most, row = i => ({ filename: `f${i}` })) => route => { const page = Number(/page=(\d+)$/.exec(route)[1]); return JSON.stringify(page * 100 <= most ? Array.from({ length: 100 }, (_, i) => row(i)) : Array.from({ length: most % 100 }, (_, i) => row(i))); };
ok(throws(() => filesOf("o/r", 1, listed(FILES_MOST)), new RegExp(`${FILES_MOST} files or more for #1`)) && filesOf("o/r", 1, listed(FILES_MOST - 1)).length === FILES_MOST - 1,
  "a list of files GitHub may have cut is not read as whole; one shorter is");
ok([null, {}, { filename: "" }, { filename: 5 }].every(row => throws(() => filesOf("o/r", 4, () => JSON.stringify([row])), /a file of #4 is not in GitHub's form/)),
  "a file's row with no name, an empty one or one that is no text is not in GitHub's form");
got.length = 0;
orderFinding({ repo: "o/r", manifest: null, pulls: null, gh, read: () => { throw new Error("read"); } }, add);
ok(got.length === 1 && /open pull requests could not be read/.test(got[0].unread), "pull requests not read are said so, and nothing else is read");

// ---- secret scanning off, in the core (#553, point 2) ----
const ctx = (manifest = null) => ({ repo: "o/r", manifest });
const answer = (priv, scan, push, admin = false) => route => (route === "repos/o/r" ? { body: { private: priv, permissions: { admin }, ...(scan ? { security_and_analysis: { secret_scanning: { status: scan }, secret_scanning_push_protection: { status: push } } } : {}) } } : { why: "no such route" });
const [off] = scanningOf(ctx(), answer(false, "enabled", "disabled"));
ok(off.title === TITLES.scanning && off.owner === true && /^- Secret scanning's push protection: off\.$/m.test(off.what ?? "") && !/^- Secret scanning: off/m.test(off.what) && /o\/r\/settings\/security_analysis/.test(off.what) && /the owner switches each on/.test(off.what),
  "if secret scanning or its push protection is off in a public repository, the look's issue names the setting, the owner's to switch on (needs-owner) where the sign-in may not", JSON.stringify(off));
const [task] = scanningOf(ctx(), answer(false, "disabled", "enabled", true));
ok(task.owner === false && /^- Secret scanning: off\.$/m.test(task.what ?? "") && /a session switches each on/.test(task.what) && !/the owner switches/.test(task.what),
  "where the sign-in that read it may change the repository's settings, the issue is a session's task (queued), not the owner's", JSON.stringify(task));
const [on] = scanningOf(ctx(), answer(false, "enabled", "enabled")), [priv] = scanningOf(ctx(), answer(true, "disabled", "disabled"));
const [both] = scanningOf(ctx(), answer(false, "disabled", "disabled"));
ok(/\n\n- Secret scanning: off\.\n- Secret scanning's push protection: off\.$/.test(both.what ?? ""), "each setting off is named, under a blank line", both.what);
ok(on.what === null && !on.unread && priv.what === null && !priv.unread, "both on closes the issue, and so does a private repository, where GitHub may bill them");
const odd = [{ body: "text" }, { body: {} }, { body: { private: "false" } }, { body: { private: false, security_and_analysis: { secret_scanning: { status: "enabled" } } } }, { body: { private: false, security_and_analysis: { secret_scanning: { status: "enabled" }, secret_scanning_push_protection: { status: "unknown" } } } }].map(a => scanningOf(ctx(), () => a)[0]);
ok(odd.every(f => f.what === null && f.unread) && odd.slice(0, 3).every(f => /no answer/.test(f.unread)), "an answer out of GitHub's form, no repository's or one setting's state missing or unknown, is read as nothing");
const [hidden] = scanningOf(ctx(), answer(false, null, null)), [none] = scanningOf(ctx(), () => ({ why: "GitHub answered 403" }));
ok(hidden.what === null && /may not see its security settings/.test(hidden.unread ?? "") && none.what === null && none.unread === "GitHub answered 403",
  "where GitHub shows the token no state, as it shows a job's, the issue stays as it stands, said once, as owner-settings.mjs's scanOf reads it", JSON.stringify([hidden, none]));
const asked = [];
scanningOf(ctx(), r => { asked.push(r); return answer(false, "enabled", "enabled")(r); });
ok(asked.join() === "repos/o/r" && scanningOf(ctx("# Core manifest\n"), () => { throw new Error("read"); }).length === 0,
  "it asks GitHub one read of the repository alone, and in a project nothing: the steps and the settings read it from the host");
const states = { "secret-scanning": { given: false, said: "not given" }, "push-protection": { given: true, said: "given" } };
ok(/^- Secret scanning \(Settings, Advanced Security\): not given\./m.test(settingsTask("o/r", states) ?? ""),
  "in a project, the look's issue \"Settings only the owner gives\" names secret scanning where it is off");

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
