// Exercise rule delivery from the core and the actual git archive a project receives (#2769).
// Regenerate the delivery data with node tests/rule-export-test.mjs --write-references.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { untar } from "../scripts/releases.mjs";
import { context, joined, pointed, RULE_REFERENCES, unheld, whole } from "../scripts/rule.mjs";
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

const { core, env, fresh, pin, run } = scratch("rule-export-");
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
done("exported rules");
