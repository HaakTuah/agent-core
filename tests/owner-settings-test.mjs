// Tests of the settings only a project's owner gives (owner-settings.mjs; #1085): each setting read as given, not
// given and not read from what GitHub answers, on a project with each given and with none; the checklist with its
// links, its counts and the settings new since a copy marked; the list at an older commit of the core read from a bare
// repository; and the script itself, which writes nothing, asks GitHub nothing where its origin is on no github.com,
// prints one line where no setting is new, and fails only a wrong call, saying its mend. Git and Node's own modules.
//
//   node tests/owner-settings-test.mjs
// The licence scan recognises the local clone through a named import. The mocks need the default export too.
import { default as child, execFileSync, spawnSync } from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { mock } from "node:test";
import { processFailure } from "./scratch-core-test.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SETTINGS, checklist, forReport, ghAsk, idsAt, readHost, statesOf } from "../scripts/owner-settings.mjs";
import { CORE, CORE_ID } from "../scripts/core-address.mjs";
import { settingsOf, settingsTask } from "../scripts/host.mjs";
import { plan } from "../scripts/look-keep.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const SCRIPT = fileURLToPath(new URL("../scripts/owner-settings.mjs", import.meta.url));
const IDS = SETTINGS.map(s => s.id);

ok(IDS.length === new Set(IDS).size && SETTINGS.every(s => s.id && s.setting && s.protects && /^settings\//.test(s.page)), "each setting has its own id, what it is, what it protects and the page it is set on");

const at = scratchDir("owner-settings-");
try {
  const root = path.join(at, "project"), env = { ...process.env, GIT_CONFIG_GLOBAL: path.join(at, "none"), GIT_CONFIG_NOSYSTEM: "1" };
  fs.mkdirSync(path.join(root, ".github", "workflows"), { recursive: true });
  fs.mkdirSync(path.join(root, "core", "scripts"), { recursive: true }); // (the core a call's root holds)
  for (const f of [".node-version", "scripts/security-review.mjs"]) fs.writeFileSync(path.join(root, "core", f), "");
  execFileSync("git", ["init", "-q"], { cwd: root, env });
  // (the files read are those on the default branch as last fetched, which the core's workflow runs: each change committed and fetched, as a merge would land it)
  const land = () => { for (const a of [["add", "-A"], ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "--allow-empty", "-m", "x"], ["update-ref", "refs/remotes/origin/main", "HEAD"]]) execFileSync("git", a, { cwd: root, env }); };
  const review = (text, landed = true) => { fs.writeFileSync(path.join(root, ".github", "workflows", "security-review.yml"), text); if (landed) land(); };
  const gone = () => { fs.rmSync(path.join(root, ".github", "workflows", "security-review.yml")); land(); };

  const call = w => `on:\n  pull_request:\n    types: [opened, reopened, synchronize, ready_for_review]\n  issue_comment:\n    types: [created, edited]\njobs:\n  queue:\n    permissions:\n      contents: read\n      pull-requests: read\n      issues: read\n    uses: ${CORE}/.github/workflows/queue-only.yml@${"a".repeat(40)}\n  security-review:\n    needs: queue\n    if: \${{ !cancelled() }}\n    permissions:\n      contents: read\n      pull-requests: read\n      statuses: write\n    uses: ${CORE}/.github/workflows/security-review.yml@${"a".repeat(40)} # the pin\n${w}`;

  // every setting given, in a public repository
  review(call(""), false);
  const unfetched = { repo: { body: { private: false, default_branch: "main" } } };
  ok(/^not read: `main` is not fetched here/.test(statesOf(unfetched, root)["security-review-required"].said), "a default branch never fetched here: the call not read, and how to read it said");
  land();
  const rules = checks => [{ type: "deletion" }, { type: "non_fast_forward" }, { type: "pull_request" }, { type: "required_status_checks", parameters: { required_status_checks: checks.map(context => ({ context })) } }];
  const all = {
    repo: { body: { private: false, default_branch: "main", security_and_analysis: { secret_scanning: { status: "enabled" }, secret_scanning_push_protection: { status: "enabled" } } } },
    rules: { body: rules(["core / core", "security-review", "tests"]) },
    secrets: { body: { secrets: [{ name: "PERSONAL_TERMS" }] } },
    actions: { body: { sha_pinning_required: true } },
  };
  const ownHost = { ...all, repo: { body: { ...all.repo.body, id: CORE_ID, full_name: CORE } },
    rules: { body: [...rules(["check", "Analyze (actions)", "Analyze (javascript-typescript)", "size", "tests", "own-description"]),
      { type: "code_quality" }, { type: "code_scanning" }] } };
  const local = statesOf(ownHost, root);
  ok(local.ruleset.given === true && local["reviewer-app"].given === null && local["security-review-required"].given === null
    && local["security-review-required"].said.includes("does not require"), "the core's own host duties are distinct from optional project settings");
  ok(statesOf({ ...ownHost, rules: { body: rules(["check"]) } }, root).ruleset.given === false,
    "a missing check or rule still registers on the core");
  ok(!checklist({ repo: CORE, states: local, script: "scripts/owner-settings.mjs" }).includes("core / core"),
    "the core's owner is not asked for a project-only status");
  let s = statesOf(all, root);
  ok(IDS.filter(id => id !== "reviewer-app" && id !== "ruleset").every(id => s[id].given === true), "a project with every setting given reads each as given", JSON.stringify(s));
  ok(s["reviewer-app"].given === null && /not read/.test(s["reviewer-app"].said), "the reviewer's app, which no session's sign-in may list, is said not read, never guessed");
  ok(/its value is not read/.test(s["personal-terms"].said), "the secret is read by its name alone");
  ok(s.ruleset.given === null && /the core's part is given/.test(s.ruleset.said) && /beside the core's are `tests`; compare them/.test(s.ruleset.said), "the ruleset is never ticked on a guess at the project's own CI: the core's part said given, the checks beside it named", s.ruleset.said);
  s = statesOf({ ...all, rules: { body: rules(["core / core", "security-review"]) } }, root);
  ok(s.ruleset.given === null && /no check is required beside the core's/.test(s.ruleset.said), "a ruleset with the core's checks alone is not ticked: the project's own CI is said not read", s.ruleset.said);
  const many = { ...all, secrets: { body: { total_count: 31, secrets: [{ name: "OTHER" }] } } };
  ok(statesOf({ ...many, terms: { body: { name: "PERSONAL_TERMS" } } }, root)["personal-terms"].given === true, "past the page read, the secret asked by name and there: given");
  ok(statesOf({ ...many, terms: { why: "GitHub answered 404, which it gives an account that may not read it" } }, root)["personal-terms"].given === false, "past the page read, the secret asked by name and not there: not given");
  ok(statesOf(many, root)["personal-terms"].given === null, "past the page read and not asked by name: not read, never not given");

  // none given
  const none = {
    repo: { body: { private: false, default_branch: "main", security_and_analysis: { secret_scanning: { status: "disabled" }, secret_scanning_push_protection: { status: "disabled" } } } },
    rules: { body: [] },
    secrets: { body: { secrets: [{ name: "OTHER" }] } },
    actions: { body: { sha_pinning_required: false } },
  };
  s = statesOf(none, root);
  ok(IDS.filter(id => id !== "reviewer-app").every(id => s[id].given === false), "a project with no setting given reads each as not given", JSON.stringify(s));
  ok(/no ruleset applies to `main`/.test(s.ruleset.said) && /deletions restricted, force pushes blocked, a pull request required, the status check `core \/ core` required/.test(s.ruleset.said), "no ruleset: said, with all it lacks");
  s = statesOf({ ...none, rules: { body: rules(["security-review"]).slice(1) } }, root);
  ok(s.ruleset.given === false && /it lacks deletions restricted, the status check `core \/ core` required$/.test(s.ruleset.said) && !/no ruleset applies/.test(s.ruleset.said), "a ruleset that lacks some: each it lacks named", s.ruleset.said);

  // what does not apply, and what cannot be read
  gone();
  s = statesOf(all, root);
  ok(s["security-review-required"].given === null && /does not apply here: the project has no `\.github\/workflows\/security-review\.yml` on `main`/.test(s["security-review-required"].said), "no security-review workflow: the status is not asked for, since one never posted would hold every pull request");
  review(call(""), false);
  ok(/does not apply here: the project has no/.test(statesOf(all, root)["security-review-required"].said), "a call in the working tree alone, as on the pull request that brings the core: not asked for, since the check runs the default branch's copy");
  fs.renameSync(path.join(root, "core"), path.join(at, "core-aside"));
  land();
  fs.renameSync(path.join(at, "core-aside"), path.join(root, "core"));
  ok(statesOf(all, root)["security-review-required"].given === null && /^not read: /.test(statesOf(all, root)["security-review-required"].said), "a call landed while the core stands in the working tree alone: not read, never asked for");
  land();
  execFileSync("git", ["tag", "refs/remotes/origin/trunk", "HEAD"], { cwd: root, env });
  const branchOf = name => statesOf({ ...all, repo: { body: { ...all.repo.body, default_branch: name } } }, root)["security-review-required"];
  ok(/^not read: `trunk` is not fetched here/.test(branchOf("trunk").said), "a default branch not fetched, though a tag bears its remote's name: not read, the tag never taken for the branch", branchOf("trunk").said);
  let odd;
  try { odd = branchOf("ma\u0000in"); } catch (e) { odd = { said: String(e) }; }
  ok(/^not read: /.test(odd.said), "a default branch whose name holds a control sign: not read, and the checklist goes on", odd.said);
  review(`jobs:\n  security-review:\n    uses: ${CORE}/.github/workflows/security-review.yml@${"a".repeat(40)}\n`);
  const privately = { ...all, repo: { body: { ...all.repo.body, private: true } } };
  s = statesOf(privately, root);
  ok(s["security-review-required"].given === null && /with: private: true/.test(s["security-review-required"].said), "a private repository whose call does not run the check: not asked for", s["security-review-required"].said);
  review(call("    with:\n      private: true\n"));
  ok(statesOf(privately, root)["security-review-required"].given === true, "a private repository whose call is given `private: true`: read from the ruleset");
  const kit = fs.readFileSync(new URL("../setup/template/workflows/security-review.yml.tmpl", import.meta.url), "utf8")
    .replaceAll("{{core}}", CORE).replaceAll("{{pin}}", "a".repeat(40));
  const absent = { body: rules(["core / core", "tests"]) }, denied = { why: "403" };
  const notice = (h, answer = absent, prior) => settingsTask("o/r", settingsOf({ ...h, rules: answer }, root), [], prior);
  review(kit + "      advisory: false\n");
  const open = { state: "open", body: notice(all) };
  ok(plan(open.body, null) === "open" && open.body?.includes("`security-review`") && notice(privately) === open.body,
    "a call asking for a pending status flags its absence in either kind of repository");
  const pending = notice(all, denied, open);
  ok(!notice(all, denied) && pending?.includes("not read this time") && plan(notice(all, all.rules, open), open) === "close",
    "an unread requirement keeps a confirmed action for verification, a positive read clears it");
  review(kit);
  const optional = settingsOf({ ...all, rules: absent }, root)["security-review-required"];
  ok(optional.given === false && /optional/.test(optional.said) && !notice(all) && plan(notice(all, absent, open), open) === "close",
    "the public kit reports an absent optional requirement without opening or keeping a request");
  // Even valid advisory text cannot retire an action if Git did not finish giving it.
  const error = { code: "ENOBUFS" };
  for (const [step, fault] of [
    ["check-ref-format", { error }], ["show-ref", { status: 1 }], ["cat-file -e", { error }],
    ["ls-tree", { error, stdout: "" }], ["ls-tree", { signal: "SIGTERM" }],
    ["ls-tree", { stderr: "incomplete" }], ["ls-tree", { stdout: "120000 " }],
    ["cat-file blob", { error }], ["cat-file blob", { stdout: null }], ["cat-file blob", { stdout: kit.trimEnd() }],
  ]) {
    let reached = false;
    const run = child.spawnSync;
    const stub = mock.method(child, "spawnSync", (cmd, args, opts) => {
      const r = run(cmd, args, opts);
      const command = args[1] === "cat-file" ? args.slice(1, 3).join(" ") : args[1];
      if (cmd !== "git" || args[0] !== "--no-replace-objects" || command !== step || reached) return r;
      reached = !processFailure(r, 0, () => "");
      return { ...r, ...fault };
    });
    syncBuiltinESMExports();
    let states;
    try { states = settingsOf({ ...all, rules: absent }, root); }
    finally { stub.mock.restore(); syncBuiltinESMExports(); }
    const status = states["security-review-required"], body = settingsTask("o/r", states, [], open);
    ok(reached && status.given === null && /^not read:/.test(status.said) && !settingsTask("o/r", states) &&
      body?.includes("not read this time") && plan(body, open) === "update",
      `an unreliable git ${step} (${Object.keys(fault)}) keeps only the prior request for verification`, status.said);
  }
  ok(statesOf({ ...all, rules: denied }, root)["security-review-required"].given === null &&
    plan(notice(all, denied, open), open) === "close" && !notice(privately),
    "the advisory kit retires the request even with unread rules, and the private default asks nothing");
  const missing = notice(all, { body: [] });
  ok(missing?.includes("A ruleset") && !missing.includes("`security-review`"), "no rules still calls for the ruleset alone");
  review(kit + "      private: true\n      advisory: true\n");
  ok(!notice(privately) && !notice(all), "explicit advisory reporting asks for no host gate");
  const mixed = kit + kit.slice(kit.indexOf("  security-review:")).replace("security-review:", "other:") + "      advisory: false\n";
  review(mixed);
  ok(notice(all) === open.body, "an advisory job cannot hide a second call that turns advisory off");
  review(mixed + "      root: elsewhere\n");
  ok(!notice(all) && notice(all, absent, open)?.includes("not read this time"), "a call with an unknown root gets no credit from the advisory one");
  review(call("").replace("if: ${{ !cancelled() }}", "if: false"));
  s = statesOf(none, root)["security-review-required"];
  ok(s.given === null && /^not read: /.test(s.said), "a call not read as posting (review-caller-test.mjs tries each): said not read, never asked for", s.said);
  ok(notice(all, absent, open) === pending && !notice(all, all.rules, open),
    "an unknown caller keeps the request only until the host confirms the requirement");
  gone();
  ok(plan(notice(all, absent, open), open) === "close", "a successful empty listing retires the same request");
  if (process.platform !== "win32") { // (a link needs a right of its own on Windows)
    fs.writeFileSync(path.join(at, "elsewhere.yml"), call(""));
    fs.symlinkSync(path.join(at, "elsewhere.yml"), path.join(root, ".github", "workflows", "security-review.yml"));
    land();
    ok(statesOf(all, root)["security-review-required"].given === null, "a workflow that is a link is not followed: read as not there");
    ok(plan(notice(all, absent, open), open) === "close", "a verified link also retires the request");
    gone();
  }
  const refused = { why: "GitHub answered 403, which it gives an account that may not read it" };
  s = statesOf({ repo: { body: { private: false, default_branch: "main" } }, rules: refused, secrets: refused, actions: { body: {} } }, root);
  ok(["secret-scanning", "push-protection", "ruleset", "personal-terms", "sha-pinning"].every(id => s[id].given === null && /^not read: /.test(s[id].said)) && /answered 403/.test(s.ruleset.said), "a refused or empty answer: each said not read, with why", JSON.stringify(s));
  s = statesOf({ repo: { why: "gh gave no answer here" }, rules: null, secrets: null, actions: null }, root);
  ok(IDS.every(id => s[id].given === null), "no answer for the repository: nothing read as given or not");

  // the questions asked of GitHub, and the checklist
  const answer = (route, result) => {
    const stub = mock.method(child, "spawnSync", (cmd, args) => {
      if (cmd !== "gh" || args[0] !== "api" || args.length !== 2) throw Error("unexpected command");
      return result;
    });
    syncBuiltinESMExports();
    try { return ghAsk(`repos/o/r/actions/${route}`); }
    finally { stub.mock.restore(); syncBuiltinESMExports(); }
  };
  const pins = actions => settingsOf({ repo: {}, actions }, root);
  const prior = { state: "open", body: settingsTask("o/r", pins(none.actions)) };
  const success = { status: 0, signal: null, stdout: JSON.stringify(all.actions.body), stderr: "" };
  const fixed = pins(answer("permissions", success));
  ok(fixed["sha-pinning"].given === true && plan(settingsTask("o/r", fixed, [], prior), prior) === "close",
    "a complete gh read confirms pinning and closes its request");
  for (const fault of [{ error }, { signal: "SIGTERM" }, { stdout: null }]) {
    const reply = answer("permissions", { ...success, ...fault }), states = pins(reply);
    const body = settingsTask("o/r", states, [], prior);
    ok(reply.why === "gh gave no answer here" && states["sha-pinning"].given === null && !settingsTask("o/r", states) &&
      body?.includes("not read this time") && plan(body, prior) === "update",
      `an incomplete gh read (${Object.keys(fault)}) keeps only the prior pinning request`);
  }
  const missingSecret = { status: 1, signal: null, stdout: "", stderr: "gh: not found (HTTP 404)" };
  ok(answer("permissions", { ...missingSecret, stderr: "gh: denied (HTTP 403)" }).why === refused.why,
    "a completed gh refusal reports the status without copying stderr");
  const terms = result => statesOf({ repo: {}, secrets: many.secrets, terms: answer("secrets/PERSONAL_TERMS", result) }, root)["personal-terms"];
  ok(terms(missingSecret).given === false, "a completed gh 404 after a readable page confirms absence");
  for (const fault of [{ error }, { signal: "SIGTERM" }, { status: null }]) {
    const state = terms({ ...missingSecret, ...fault });
    ok(state.given === null && state.said === "not read: gh gave no answer here",
      `an incomplete gh read (${Object.keys(fault)}) cannot confirm a 404 from stderr`);
  }
  const asked = [];
  readHost("someone/a game", route => { asked.push(route); return route === "repos/someone/a game" ? all.repo : { body: [] }; });
  ok(asked.join(" | ") === "repos/someone/a game | repos/someone/a game/rules/branches/main | repos/someone/a game/actions/secrets?per_page=100 | repos/someone/a game/actions/permissions", "it asks GitHub four reads, the branch's rules by the default branch GitHub names", asked.join(" | "));
  asked.length = 0;
  const host = readHost("someone/a-game", route => { asked.push(route); return route === "repos/someone/a-game" ? all.repo : /secrets\?/.test(route) ? many.secrets : /secrets\//.test(route) ? { body: { name: "PERSONAL_TERMS" } } : { body: [] }; });
  ok(asked.length === 5 && asked[3] === "repos/someone/a-game/actions/secrets/PERSONAL_TERMS" && host.terms.body.name === "PERSONAL_TERMS", "where the list runs past its page, the secret is asked by name, a fifth read", asked.join(" | "));
  review(call(""));
  const list = checklist({ repo: "someone/a-game", states: statesOf(none, root), fresh: ["personal-terms"], script: "core/scripts/owner-settings.mjs" });
  ok(/^The settings only the owner gives, for someone\/a-game \(`core\/scripts\/owner-settings.mjs`[^\n]*: 0 given, 6 not, 1 not read/.test(list), "the checklist opens with its counts", list.split("\n")[0]);
  ok(/one sitting: the owner starts a session in person, which applies each setting the owner approves[\s\S]*reads each back/.test(list) && /Nothing waits on them/.test(list), "it says how the sitting goes, and that nothing waits on it");
  ok(list.split("\n").filter(l => l.startsWith("- [ ] ")).length === SETTINGS.length && list.includes("Set at: https://github.com/someone/a-game/settings/secrets/actions"), "one unticked line a setting, each with its link");
  ok((list.match(/\(new since the copy before\)/g) ?? []).length === 1 && /PERSONAL_TERMS`[^\n]*\(new since the copy before\)/.test(list), "a setting new since the copy before is marked so");
  const ticked = checklist({ repo: null, states: statesOf(all, root), script: "x" });
  ok(ticked.split("\n").filter(l => l.startsWith("- [x] ")).length === SETTINGS.length - 2 && !/Set at:/.test(ticked) && /on no github\.com/.test(ticked), "every setting given ticks all but the unread; with no repository on github.com, no link is made, and that is said");

  // the list at an older commit of the core, from a bare repository
  const core = path.join(at, "core"), bare = path.join(at, "bare");
  const g = (cwd, ...a) => execFileSync("git", a, { cwd, env, encoding: "utf8" }).trim();
  fs.mkdirSync(path.join(core, "scripts"), { recursive: true });
  g(core, "init", "-q"); g(core, "-c", "user.name=a", "-c", "user.email=a@example.invalid", "commit", "-q", "--allow-empty", "-m", "before the list");
  const before = g(core, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(core, "scripts", "owner-settings.json"), JSON.stringify(SETTINGS));
  g(core, "add", "-A"); g(core, "-c", "user.name=a", "-c", "user.email=a@example.invalid", "commit", "-q", "-m", "the list");
  const withList = g(core, "rev-parse", "HEAD");
  execFileSync("git", ["clone", "-q", "--bare", "--", ".", bare], { cwd: core, encoding: "utf8" });
  ok(idsAt(withList, bare).join() === IDS.join() && idsAt(before, bare).length === 0, "the list at a commit is read from the bare repository; one from before it holds none");

  // the script itself: run from a project with no origin on github.com, which asks GitHub nothing
  g(root, "init", "-q");
  const status = g(root, "status", "--porcelain");
  const run = (...a) => { const r = spawnSync(process.execPath, [SCRIPT, ...a], { cwd: root, env, encoding: "utf8" }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; };
  let r = run();
  ok(r.status === 0 && /^The settings only the owner gives \(`/.test(r.out) && /on no github\.com/.test(r.out), "the script prints the checklist and exits 0, with no origin on github.com", r.out);
  r = run("--since", withList, "--fetched", bare);
  ok(r.status === 0 && /^No setting only the owner gives is new since [0-9a-f]{7}: the sitting is not asked again/.test(r.out), "at a sync where no setting is new: one line, the sitting not asked again", r.out);
  r = run("--since", before, "--fetched", bare);
  ok(r.status === 0 && (r.out.match(/\(new since the copy before\)/g) ?? []).length === SETTINGS.length, "at a sync from a copy before the list: every setting asked, each marked new", r.out);
  r = run("--report");
  ok(r.status === 0 && r.out.trim().split("\n").length === 2 && /did not answer that it is private/.test(r.out) && !/^- \[/m.test(r.out), "for a sync's report, with no answer of GitHub's, only the counts and where the rest is read", r.out);
  for (const [said, repo, whole] of [["private", { body: { private: true } }, true], ["public", { body: { private: false } }, false], ["not answered", { why: "GitHub answered 502" }, false],
    ["answered with no word on it", { body: {} }, false], ["answered \"true\"", { body: { private: "true" } }, false]]) {
    const report = forReport(list, { repo }, "s.mjs");
    ok(whole ? report === list : report.split("\n").length === 2 && report.startsWith(list.split("\n")[0]) && !/^- \[/m.test(report),
      `a sync's report of a repository ${said} carries ${whole ? "the whole checklist" : "the counts alone"}`);
  }
  r = run("--since", "abc");
  ok(r.status === 1 && /^FAIL: [^\n]*Mend: /.test(r.out), "a wrong call fails, saying its mend", r.out);
  ok(g(root, "status", "--porcelain") === status, "it writes nothing in the project");
} finally { removeScratch(at); }

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);
