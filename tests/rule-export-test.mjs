// Exercise rule delivery from the core and the actual git archive a project receives (#2769).
// Regenerate the delivery data with node tests/rule-export-test.mjs --write-references.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { untar } from "../scripts/releases.mjs";
import { asLog } from "../scripts/printer.mjs";
import { context, find, joined, pointed, RULE_REFERENCES, unheld, whole } from "../scripts/rule.mjs";
import { ownFile } from "../scripts/rules.mjs";
import { ghStandIn, root, scratch, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { all, titles } = context(root, root);
const required = new Map();
for (const rule of all.filter(r => !ownFile(r.file))) {
  for (const target of pointed(rule, joined(rule.text).map(unheld).join("\n"), all).filter(r => ownFile(r.file))) {
    required.set(target.key, target);
  }
}
const references = [...required.keys()].sort().map(key => {
  const target = required.get(key);
  return { ...target, text: whole(target, { titles }) };
});
const data = `${JSON.stringify(references, null, 2)}\n`, at = path.join(root, RULE_REFERENCES);
if (process.argv[2] === "--write-references") {
  fs.writeFileSync(at, data);
  console.log(`Wrote ${references.length} named rules to ${RULE_REFERENCES}.`);
  process.exit(0);
}
ok(fs.readFileSync(at, "utf8") === data, "the copy's reference data contains exactly the directly named core rules. Mend: run node tests/rule-export-test.mjs --write-references");
const protection = references.find(r => r.key === "core-changes/projects.md: Nothing locks a project");
const local = { ...protection, file: "tasks/local.md", key: "tasks/local.md: Nothing locks a project" };
const citing = { file: "tasks/example.md", key: "tasks/example.md: Example" };
ok(pointed(citing, '"Nothing locks a project"', [local], references)[0] === local &&
  pointed(citing, '`core-changes/projects.md`, "Nothing locks a project"', [local], references)[0] === protection &&
  pointed(citing, '"Nothing locks a project", the core\'s `core-changes/projects.md`', [local], references)[0] === protection,
  "a bundled lead keeps its meaning and an explicit source path in either order identifies the upstream rule");

const ownRules = all.find(r => r.key === "roles/shared/how-to-work.md: A project's own rules add to the core's");
const qualified = `core/${ownRules.file}`, reverse = `"${ownRules.lead}", \`${qualified}\``;
const forward = `\`${qualified}\`, "${ownRules.lead}"`;
const exact = { ...ownRules, file: qualified }, unrelated = { ...ownRules, file: "tasks/unrelated.md" };
ok([reverse, forward].every(cite => pointed(citing, cite, [unrelated, ownRules], references)[0] === ownRules) &&
  pointed(citing, reverse, [exact, ownRules], references)[0] === exact &&
  pointed(citing, reverse.replace("core/roles/", "other/roles/"), [unrelated, ownRules], references).length === 0 &&
  pointed(citing, '`core/core-changes/projects.md`, "Nothing locks a project"', [protection], references).length === 0,
  "the copy prefix identifies only bundled rules and preserves explicit path priority");

const { core, env, fresh, git, pin, run } = scratch("rule-export-");
const project = fresh("project"), copy = path.join(project, "core");
fs.mkdirSync(copy);
untar(copy, execFileSync("git", ["archive", pin], { cwd: core, env, maxBuffer: 1 << 26 }));
fs.writeFileSync(path.join(project, "core-manifest.md"), `# Core manifest\n\nCore: ${CORE} at ${pin}, copied whole under core/ (never edited here).\n\n## Names\n- A task: an entry of \`docs/Q.md\`.\n\n## Slots\n| Slot | Here |\n| --- | --- |\n| *progress file* | \`docs/Q.md\` |\n| *test system* | \`windows\` |\n`);
const lookup = rule => run(project, "core/scripts/rule.mjs", `core/${rule}`);
const typesRule = "tasks/test-runs.md: Types are checked where the language has a checker";
const reviewRule = "roles/shared/review-guidelines.md: A rule file changed";

ok(!fs.existsSync(path.join(copy, "core-changes")), "the test uses the export which omits the core's own rules");
const types = lookup(typesRule);
ok(types.status === 0 && types.out.includes("it says the check did not run and passes; in the core, it fails") &&
  types.out.includes("\n**Nothing locks a project") && types.out.includes("what only the owner can do") &&
  types.out.includes("Its core-repository duties apply in the core's own repository.") &&
  types.out.includes("listed and allowed only to shrink") && types.out.includes("the personal-terms check fails a listed term") &&
  !types.out.includes("References in the core repository") && types.out.split("\nIt names ").length === 2,
  "the project gets the advisory type-check exception and the whole named protection one level deep", types.out);
const review = lookup(reviewRule);
ok(review.status === 0 && review.out.includes('`core-changes/rules.md`, "A rule is written to one pattern"') &&
  !review.out.includes("`core/core-changes/") && review.out.includes("\n**A rule is written to one pattern") &&
  review.out.includes("It does not mean a project's own rules are asked to take this pattern"),
  "a running reference gives the writing pattern with its existing scope and no false local path", review.out);
const coreTypes = run(core, "scripts/rule.mjs", typesRule), coreReview = run(core, "scripts/rule.mjs", reviewRule);
ok(coreTypes.status === 0 && coreTypes.out.includes('It names `core-changes/projects.md`, "Nothing locks a project":') &&
  coreReview.status === 0 && coreReview.out.includes('It names `core-changes/rules.md`, "A rule is written to one pattern":'),
  "the core still expands both named rules in full", coreTypes.out);
const queue = lookup("roles/shared/inbox.md: The progress file holds order only");
ok(queue.status === 0 && queue.out.startsWith("**The progress file (`docs/Q.md`) holds order only**") &&
  queue.out.includes('It names `core/roles/shared/inbox.md`, "Bugs don\'t wait":\n**Bugs don\'t wait**') &&
  queue.out.includes("In this project, a task: an entry of `docs/Q.md`."),
  "an exported named rule still expands with the project's slots and names", queue.out);

const reading = lookup("tasks/core-reading.md: The reading asks what a project holds twice");
ok(reading.status === 0 && reading.out.includes(`It names \`${qualified}\`, "${ownRules.lead}":`) &&
  reading.out.includes("never against who reviews or merges, or the review guidelines"),
  "the exported project reading rule gives the whole named protection for project rules and reviews", reading.out);

const checked = run(project, "core/scripts/rule.mjs", "--check", "core/scripts/types.mjs");
ok(checked.status === 0 && checked.out.includes(types.out.trim()), "check lookup supplies the same project-facing rule", checked.out);
const reported = lookup("setup/rules/holders.md: The share a check holds is reported");
ok(reported.status === 0 && reported.out.includes("\n**A check that read nothing says so**") && reported.out.includes("test system (`windows`)"),
  "a named core rule receives the project's slot values", reported.out);
const host = lookup("tasks/hosts.md: The merge line follows the host");
ok(host.status === 0 && host.out.includes("\n**Nothing locks a project") && !host.out.includes('("Nothing locks a project")'),
  "an exported rule's citation by lead alone expands the same named protection", host.out);
const direct = run(project, "core/scripts/rule.mjs", "Nothing locks a project");
ok(direct.status === 1, "delivery data supplies named guidance without making the source rules project entry points", direct.out);
// A project can ask for "What holds it" even though the rule for the number stays in the core.
const hostData = ghStandIn(env, project, core);
fs.writeFileSync(hostData.ghData, JSON.stringify({ "/commits": [{ sha: pin, commit: { committer: { date: "2026-11-01T00:00:00Z" } } }],
  "/contents/": { content: Buffer.from("export const NUMBER_SINCE").toString("base64") } }));
const missingNumber = headings => spawnSync(process.execPath,
  ["core/scripts/printer.mjs", process.execPath, "core/scripts/pr-description.mjs", "+What holds it"], { cwd: project, encoding: "utf8",
    env: { ...hostData.env, BASE_SHA: pin, GITHUB_REPOSITORY: "someone/project", GITHUB_ACTIONS: "false", PR_CREATED: "2026-12-15T00:00:00Z",
      PR_BODY: `## What the owner can try\n${headings}## What holds it\nA rule` } });
const number = missingNumber("## Readings taken\n"), both = missingNumber("");
ok(number.status === 1 && number.stdout.includes("names no rule's number. Mend:") && !number.stderr,
  "the exported check keeps the number's mend and gives no unrelated rule", number.stdout + number.stderr.slice(0, 300));
ok(both.status === 1 && both.stdout.includes("names no rule's number. Mend:") && both.stdout.includes('has no heading "Readings taken". Mend:')
  && both.stderr.match(/^From `/gmu)?.length === 1 && both.stderr.includes("Each PR has the headings")
  && both.stderr.includes("What the session core/scripts/pr-description.mjs stopped does"),
  "a missing heading alongside the number still gets its own rule and next step", both.stdout + both.stderr.slice(0, 300));

fs.writeFileSync(path.join(project, "base.mjs"), "export const CAP = 1 * 1024;\n");
fs.writeFileSync(path.join(project, "comments.json"), "[]");
const printed = (...args) => run(project, "core/scripts/printer.mjs", process.execPath, ...args);
const raise = printed("core/scripts/size.mjs", "--raise", "base.mjs", "comments.json");
ok(raise.status === 1 && raise.out.includes("more than one step. Mend:") && !raise.out.includes("The check "),
  "a failed cap raise keeps its mend without substituting other rules for the core-only size rule", raise.out);
const usage = printed("core/scripts/security-review.mjs");
ok(usage.status === 2 && /^usage: [^\n]*\n$/u.test(usage.out), "the exported review check keeps its usage alone", usage.out);

// The queue on a project's first parent and its head both name #2. The check only asks the parts the base held.
const commit = message => git(project, "commit", "-qm", message, "--allow-empty");
fs.mkdirSync(path.join(project, "docs"));
fs.writeFileSync(path.join(project, "docs/Q.md"), "## Milestone #2\n- #3\n");
git(project, "add", "core-manifest.md", "docs/Q.md");
commit("base");
commit("head");
fs.writeFileSync(hostData.ghData, JSON.stringify({ "/commits": [{ sha: pin, commit: { committer: { date: "2026-11-01T00:00:00Z" } } }],
  "/contents/": { content: Buffer.from("export const DONE_SINCE; export const PLAN_SINCE; export const BUGS_SINCE").toString("base64") },
  "/issues/1$": { labels: [{ name: "feature" }], body: "" }, "/issues/3$": { labels: [{ name: "bug" }] }, "/comments": [] }));
const grouped = (body, cwd = project, prefix = "core/", ...args) => spawnSync(process.execPath,
  [`${prefix}scripts/printer.mjs`, process.execPath, `${prefix}scripts/pr-description.mjs`, ...args],
  { cwd, encoding: "utf8", env: { ...hostData.env, BASE_SHA: pin, GITHUB_REPOSITORY: "someone/project", GITHUB_REF: "refs/pull/99/merge", GITHUB_ACTIONS: "false",
    PR_CREATED: "2026-12-15T00:00:00Z", PR_BODY: `## What the owner can try\n## Readings taken\n${body}` } });
const ctx = context(project, copy);
const only = (result, ...rules) => result.status === 1 && result.stdout.includes(". Mend: ") &&
  result.stderr.match(/^From `/gmu)?.length === rules.length && rules.every(rule => result.stderr.includes(asLog(whole(find(ctx.all, rule), ctx), ""))) &&
  result.stderr.includes("What the session core/scripts/pr-description.mjs stopped does");
const proof = grouped("## Done when\n- None: rename the button.");
ok(only(proof, "tasks/done-when.md: The builder proves the change by using it") && proof.stdout.includes("no such heading"),
  "missing proof gives only its whole rule in a project", proof.stderr);
const faults = grouped("## Done when\n- When ::rules::Milestones, named in order\n");
ok(only(faults, "tasks/done-when.md: An entry says how done will be judged", "tasks/done-when.md: The builder proves the change by using it") &&
  faults.stdout.includes("names no proof"), "multiple form faults give one rule plus proof, ignoring rule text in a shown line", faults.stderr);
const seven = grouped(`## Done when\n${"- If broken, then stop. Proof: a check\n".repeat(7)}- Out of scope: retries\n## Proved by use\n${"- Ran: test. Saw: stop.\n".repeat(7)}`);
ok(only(seven, "tasks/done-when.md: No more than the change needs"), "the seventh line gets the limit rule alone", seven.stderr);
const mixed = grouped("Fixes #1, fixes #2, fixes #3.\nSiblings: checked\nNo test: manual\n## What let it through");
ok(only(mixed, "tasks/done-when.md: Where an entry has none, the builder writes them before any code",
  "tasks/planning.md: The pull request that takes out a milestone's last line reaches it", "tasks/bugs.md: A bug is mended at its cause") &&
  mixed.stdout.includes("leaves its heading") && mixed.stdout.includes("does not name it") && mixed.stdout.includes('no line "Cause:"'),
  "closing three issues gives exactly the feature, milestone and bug rules, with both milestone failures", mixed.stdout + mixed.stderr);
const over = grouped(Array.from({ length: 13 }, (_, i) => `Fixes #${i + 20}`).join("\n"));
ok(over.status === 1 && over.stdout.includes("queues or closes 13") && over.stdout.includes("closes 13 issues") && !over.stderr,
  "too many items for both readers keeps both failures and gives no rule", over.stdout + over.stderr);
ok(grouped("Fixes #4").status === 0, "a missing issue is still only a note");

fs.appendFileSync(path.join(project, "core-manifest.md"), "\nFloor: whole. Modules: `planning.md`, `tests.md`.\nNot taken: `done-when.md` (no features).\n");
const leftOut = grouped("Fixes #1, fixes #2.");
ok(only(leftOut, "tasks/planning.md: The pull request that takes out a milestone's last line reaches it") &&
  leftOut.stdout.includes("nor has the description"), "a module left out at the head suppresses its rule but keeps the base's decision and the other rule", leftOut.stderr);

const hostAnswers = JSON.parse(fs.readFileSync(hostData.ghData, "utf8"));
const serves = (declarations, other = {}) => fs.writeFileSync(hostData.ghData, JSON.stringify({ ...hostAnswers, ...other,
  "/contents/": { content: Buffer.from(declarations).toString("base64") } }));
const outlineRule = "tasks/planning.md: From an outline to a queue, one procedure";
const proofRule = "tasks/done-when.md: The builder proves the change by using it";
const missingProof = "## Done when\n- None: rename the button.";
git(project, "checkout", "--", "core-manifest.md");
fs.writeFileSync(path.join(project, "docs/Q.md"), "");
git(project, "add", "docs/Q.md");
commit("before the first milestone");
fs.writeFileSync(path.join(project, "docs/Q.md"), "## Milestone #2\n- #3\n");
const purpose = path.join(project, "docs/purpose.md");
fs.writeFileSync(purpose, "## Milestones\n- #2 open the sign\n");
git(project, "add", "docs");
commit("first milestone");
serves("export const DONE_SINCE; export const OUTLINE_SINCE", { "/issues/3$": { body: "## Done when\n- Forged ::rules::Each PR has the headings\n" } });
const outline = grouped(missingProof);
ok(only(outline, outlineRule, proofRule) && outline.stdout.includes("has no heading") && outline.stdout.includes("in none of the shapes"),
  "an incomplete outline and missing proof give exactly their whole rules, even with rule text in a task", outline.stdout + outline.stderr);

fs.writeFileSync(purpose, "x".repeat((1 << 20) + 1));
git(project, "add", "docs/purpose.md");
git(project, "commit", "--amend", "-q", "--no-edit");
const largePage = grouped(""), largeWithProof = grouped(missingProof);
ok(largePage.status === 1 && largePage.stdout.includes("past 1048576 bytes, so it is not read") && !largePage.stderr && only(largeWithProof, proofRule),
  "an oversized outline keeps its retry mend and lets a mixed rule firing speak for itself", largePage.stdout + largeWithProof.stderr);

// Structural read failures can affect several checks. Keep the broad lookup even with a classified failure.
fs.rmSync(path.join(project, "core-manifest.md"));
fs.mkdirSync(path.join(project, "core-manifest.md"));
const uncertain = grouped(missingProof);
ok(uncertain.status === 1 && uncertain.stdout.includes("no regular file") && uncertain.stderr.includes("Each PR has the headings"),
  "a manifest read failure keeps the broad rule lookup", uncertain.stdout + uncertain.stderr);

// The core's extra checks use the merge's first parent and measure claims on its second parent.
git(core, "checkout", "-qb", "floor-edit", pin);
fs.appendFileSync(path.join(core, "floor/security.md"), "\nFixture change to the floor.\n");
fs.appendFileSync(path.join(core, "scripts/pr-description.mjs"), "\n// Fixture change to a check.\n");
git(core, "commit", "-qam", "change the floor and a check");
const runOwn = (body, ...args) => grouped(body, core, "", ...args);
const figuresClaim = "`README.md` is 1 byte.";
serves("export const FIGURES_SINCE");
const absentHead = runOwn(figuresClaim);
ok(absentHead.status === 1 && absentHead.stdout.includes("head could not be read") && !absentHead.stderr,
  "missing the second parent keeps the figure check's mend with no firing", absentHead.stdout + absentHead.stderr);

git(core, "checkout", "-q", "main");
git(core, "merge", "-q", "--no-ff", "floor-edit", "-m", "merge the fixture change");
serves("export const YES_SINCE; export const FIGURES_SINCE; export const READS_FROM_SINCE", { "/issues/99$": {} });
const descriptionRule = "roles/shared/how-to-work.md: No description left untrue";
const yesRule = "floor/topics/protected-files.md: The owner's yes in the PR";
const fullSet = "core-changes/holders.md: A new check says where its full set comes from";
const coreContext = context(core, core);
const onlyOwn = (result, ...rules) => result.status === 1 && result.stderr.match(/^From `/gmu)?.length === rules.length &&
  rules.every(rule => result.stderr.includes(asLog(whole(find(coreContext.all, rule), coreContext), "")));
const hol = "## What holds it\n`scripts/pr-description.mjs`";
const approval = runOwn(`${figuresClaim}\n${hol}`, "+What holds it");
ok(onlyOwn(approval, descriptionRule, yesRule, fullSet) && approval.stdout.includes('no line "Reads from:"') &&
  approval.stdout.includes("wrong count") && approval.stdout.includes("without its owner's guide") && approval.stdout.includes("names no issue"),
  "guide and figure faults share a rule, with separate rules for full-set form and confirmed missing approval", approval.stdout + approval.stderr);
const refused = runOwn(`Part of #77\nFloor guide unchanged: the fixture checks its explanation\n${figuresClaim}`);
ok(refused.status === 1 && refused.stdout.includes("did not answer this run's reads") && refused.stdout.includes("wrong count") &&
  refused.stderr.includes("Each PR has the headings") && refused.stderr.includes("The owner's yes in the PR"),
  "a refused approval read retains broad guidance beside a known figures fault", refused.stdout + refused.stderr);
// The stop hook sees one shell string. Only the failed command can name its own rules (#1911).
const dir = fresh("stop");
fs.renameSync(copy, path.join(dir, "core"));
git(dir, "add", "core/scripts/*.mjs");
function quick(command) {
  fs.writeFileSync(path.join(dir, "core-manifest.md"), `Core: ${CORE} at ${pin}, copied whole under core/ (never edited here).
| *quick check* | \`${command}\` |
`);
  git(dir, "add", "core-manifest.md");
  git(dir, "commit", "-qm", "quick check");
  git(dir, "update-ref", "refs/remotes/origin/main", "HEAD");
}
const hook = (kind, extra = {}) => spawnSync(process.execPath, ["core/scripts/tool-hooks.mjs", kind], {
  cwd: dir, encoding: "utf8", env: { ...env, PR_CREATED: "", PR_BODY: "", CLAUDE_PROJECT_DIR: dir, ...extra },
  input: JSON.stringify({ session_id: "stop", cwd: dir, tool_name: "Edit", tool_input: { file_path: path.join(dir, "app.js") } }),
});
quick("echo scripts/shape.mjs && node core/scripts/pr-description.mjs");
const trace = path.join(project, "stop-git.jsonl"), tree = git(dir, "rev-parse", "refs/remotes/origin/main:core/scripts");
const edit = hook("edit"), stop = hook("stop", { GIT_TRACE2_EVENT: trace });
ok(edit.status === 0 && stop.status === 2 && stop.stderr.includes("Mend: add") && stop.stderr.includes("Each PR has the headings")
  && stop.stderr.includes("What the session core/scripts/pr-description.mjs stopped does") && !stop.stderr.includes("The check scripts/shape"),
  "a stop in an exported project gives the failed check's mend, rule and next step", stop.stderr || stop.stdout);
// Count reads of the pinned scripts tree and its blobs, independent of other Stop work.
// A process per module exhausted the renderer's five seconds on Windows (#2889).
const reads = fs.readFileSync(trace, "utf8").trim().split("\n").map(line => JSON.parse(line))
  .filter(e => e.event === "start" && e.argv.includes("--no-replace-objects") &&
    (e.argv.includes("cat-file") || e.argv.some(arg => arg === tree || arg.startsWith(tree + ":"))));
ok(reads.length > 0 && reads.length <= 2, "Stop reads the pinned modules together for the full rule lookup",
  `${reads.length} Git starts for modules`);
quick("node core/scripts/shape.mjs core-manifest.md \\|\\| true; node core/scripts/pr-description.mjs");
const recovered = hook("stop");
ok(recovered.status === 2 && recovered.stderr.includes("could not be read as JSON") && recovered.stderr.includes("Mend: add")
  && recovered.stderr.includes("What the session core/scripts/pr-description.mjs stopped does"),
  "a recovered failure cannot take the next failed check's place", recovered.stderr.slice(0, 500));
fs.mkdirSync(path.join(dir, "runtime"));
const lookupFile = path.join(dir, "core/scripts/rule.mjs");
fs.appendFileSync(lookupFile, '\nif (!process.getBuiltinModule("fs").existsSync("finished")) throw new Error("lookup inside quick command");\n');
git(dir, "add", "core/scripts/rule.mjs");
quick("node core/scripts/shape.mjs core-manifest.md; code=$?; echo done >finished; exit $code");
fs.appendFileSync(lookupFile, '\nprocess.getBuiltinModule("fs").writeFileSync("branch-ran", "");\n');
const ordered = hook("stop");
ok(ordered.status === 2 && ordered.stderr.includes("What the session core/scripts/shape.mjs stopped does")
  && !fs.existsSync(path.join(dir, "branch-ran")),
  "Stop resolves rules from main only once the timed command has finished", ordered.stderr.slice(0, 500));
quick('cd runtime && TMPDIR="$PWD" TMP="$PWD" TEMP="$PWD" node ../core/scripts/shape.mjs ../core-manifest.md');
const relocated = hook("stop");
ok(relocated.status === 2 && relocated.stderr.includes("What the session core/scripts/shape.mjs stopped does")
  && fs.readdirSync(path.join(dir, "runtime")).length === 0,
  "the check can set its own temp folder without losing guidance or leaving a report in the project", relocated.stderr.slice(0, 500));
const unmarkedFile = "quick-" + "0".repeat(32) + "-0-0";
fs.writeFileSync(path.join(dir, unmarkedFile), "unchanged", { mode: 0o600 });
quick(`CORE_QUICK_RULES="$PWD/${unmarkedFile}" node core/scripts/shape.mjs core-manifest.md`);
const unmarked = hook("stop");
ok(unmarked.status === 2 && unmarked.stderr.includes("Mend:") && fs.readFileSync(path.join(dir, unmarkedFile), "utf8") === "unchanged",
  "a path passed by the command cannot turn a different file into a rule report");
// Leave 2 KiB for the mend and put it on the first of the last 30 lines. Only the
// original output counts against either limit, even when the explanation is long.
const progress = n => `node -e "process.stderr.write(('x'.repeat(1023)+'\\n').repeat(${n}))"`;
quick(`${progress(16382)} && node core/scripts/shape.mjs core-manifest.md; code=$?; printf 'end\\n%.0s' {1..29} >&2; exit $code`);
const full = hook("stop");
ok(full.status === 2 && full.stderr.includes("could not be read as JSON") && full.stderr.includes("Mend:")
  && full.stderr.includes("What the session core/scripts/shape.mjs stopped does"),
  "the exported stop keeps the decision, all 30 lines and the failed check's rules just below 16 MiB", (full.stderr || full.stdout).slice(0, 600));
quick(progress(16385));
const beyond = hook("stop");
ok(beyond.status === 0 && beyond.stdout.includes("printed more than 16 MB"),
  "the original quick output limit still applies", (beyond.stdout || beyond.stderr).slice(0, 600));
git(dir, "update-index", "--force-remove", "--", "core/scripts/printer.mjs");
quick("node core/scripts/shape.mjs core-manifest.md");
const partial = hook("stop");
ok(partial.status === 2 && partial.stderr.includes("Mend:") && !partial.stderr.includes("What the session")
  && !fs.existsSync(path.join(dir, "branch-ran")), "a partial main keeps Stop's refusal and never falls back to the branch");
done("exported rules");
