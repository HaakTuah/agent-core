// #2539: a retired workflow can make a stored key ambiguous, and a PR head alone cannot prove what ran.
import fs from "node:fs";
import path from "node:path";
import { gitExec } from "../scripts/git-entry.mjs";
import { costs, weakOf, wronglyOf } from "../scripts/check-cost.mjs";
import { list, stepsOf } from "../scripts/pruning-list.mjs";
import { changes, ever } from "../scripts/pruning-questions.mjs";
import { runsRead, stepsAt } from "../scripts/pruning-read.mjs";
import { R, wholePass } from "../scripts/pruning-scratch.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { scratchHistory } from "../scripts/scratch-shallow.mjs";

const { ok, done } = tally();
const file = ".github/workflows/check.yml", longer = file + "#one.yml", shared = longer + "#same";
const step = (name, script) => ({ name, run: `node scripts/${script}.mjs` });
const yaml = (...steps) => JSON.stringify({ on: "pull_request", jobs: { test: { "runs-on": "ubuntu-latest", steps } } });
const { src } = scratchHistory("attribution-", [
  { day: "2026-01-01", subject: "old names", files: {
    [longer]: yaml(step("same", "right")), [file]: yaml(step("other", "left"), step("A", "x"), step("Before", "watch")),
  } },
  { day: "2026-01-02", subject: "base changes both names", files: {
    [file]: yaml(step("one.yml#same", "left"), step("one.yml#other", "separate"), step("B", "x"), step("A", "y"), step("After", "watch")),
  } },
]);
const git = (...args) => gitExec(["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false",
  ...args], { cwd: src, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const old = git("rev-parse", "HEAD~1"), current = git("rev-parse", "HEAD");
git("mv", longer, "retired.yml");
git("commit", "-qm", "retire the longer path");
const base = git("rev-parse", "HEAD");
git("checkout", "-qb", "pr", old);
const oldSteps = await stepsAt(src);
fs.writeFileSync(path.join(src, "note.md"), "Only the note changed.");
git("add", "note.md");
git("commit", "-qm", "note");
const head = git("rev-parse", "HEAD");
git("checkout", "-q", "main");
const merge = git("merge-tree", "--write-tree", base, head);
ok(git("rev-parse", merge + ":" + file) === git("rev-parse", base + ":" + file)
  && git("rev-parse", merge + ":" + file) !== git("rev-parse", head + ":" + file), "the merge used the base workflow");

const steps = await stepsAt(src), known = new Set(stepsOf(file, steps)), from = "2026-01-01", to = "2026-01-06";
const answer = (span, script) => {
  const checks = ["scripts/" + script + ".mjs"], runs = checks.map(c => stepsOf(c, steps));
  const now = ever([{ at: to, from, recorded: true, prevented: {}, ...span }], from, steps);
  // A whole staged pass would support a no only if the history is clear.
  return changes({ key: "rule", checks, runs, harm: false, ...wholePass(now, { key: "rule", text: "a rule" }) }).answer;
};
const legacy = { fired: { [shared]: 1 } };
ok(answer(legacy, "left") === "unread" && answer({ ...legacy, fireRevisions: { [longer]: old } }, "left") === "unread",
  "a retired workflow cannot give its old count to the same key in the shorter one");
ok(answer({ ...legacy, fireRevisions: { [file]: current } }, "left") === "yes"
  && answer({ fired: { [file + "#other"]: 1 } }, "left") === "yes", "an explicit origin and an unambiguous old name remain evidence");
ok(answer({ fired: { [longer + "#other"]: 1 } }, "separate") === "yes",
  "a retired path that never held this name leaves one meaning");
const wrong = wronglyOf([{ created_at: from, user: { login: "own" }, body: "Fired wrongly: " + shared }],
  { owner: "own", from, to, known, steps });
ok(!Object.keys(wrong).length, "a bug with the ambiguous key implicates neither check");

const pull = (sha, tip = head) => ({ number: 3, base: { sha }, head: { sha: tip } });
const run = pull_requests => runsRead({ repo: "a/b", from, to, steps, known,
  gh: route => JSON.stringify(route.includes("/jobs?")
    ? { jobs: [{ steps: [...(pull_requests?.[0]?.base.sha === base ? [{ name: "B", conclusion: "success" }] : []), { name: "A", conclusion: "failure" }] }] }
    : { workflow_runs: [{ id: 1, event: "pull_request", head_sha: head, path: file, pull_requests,
      created_at: "2026-01-03T00:00:00Z", conclusion: "failure" }] }),
});
const agreed = run([pull(old)]);
ok(agreed.fired[file + "#B"] === 1 && answer(agreed, "x") === "yes" && answer(agreed, "y") === "no",
  "the same workflow on distinct PR and base commits proves the rename");
for (const [why, pulls] of [
  ["a base-only change", [pull(base)]], ["the head alone", undefined], ["no associated PR", []],
  ["a missing base commit", [pull("e".repeat(40))]], ["a mismatched head", [pull(old, base)]],
  ["multiple possible bases", [pull(old), pull(base)]], ["a revision expression", [pull("HEAD")]],
]) {
  const result = run(pulls);
  ok(!Object.keys(result.fired).length && !Object.keys(result.ran).length
    && ["x", "y"].every(s => answer(result, s) === "unread"), `${why} establishes neither credit nor zero`);
}

// #3124. Keep the recorded names even when history proves a rename. Exercise the compact note too.
const rule = R("tasks/example.md", "Example"), before = file + "#Before", after = file + "#After";
const watch = (at, steps, pr) => ({ at, checks: costs({ weak: weakOf([], {
  from, to, steps, known: new Set(stepsOf(file, steps)), posted: [{ key: "scripts/watch.mjs", pr }],
}) }) });
const earlier = watch(from, oldSteps, 5), later = watch(to, steps, 9);
const note = (prunings, full) => list({ all: [rule], steps, named: {}, numbers: {}, starts: new Set(), cases: [],
  record: { prunings }, full, none: [rule.key], proposals: { [rule.key]: { mark: "case", why: "x".repeat(65000) } } });
const detail = rows => rows.filter(l => l.startsWith("- Check "));
for (const full of [false, true]) {
  const output = note([earlier, later], full), lines = detail(output);
  ok(output.some(l => l.includes("--full")) === !full && lines.length === 1 && lines[0].includes(after)
    && lines[0].includes(before) && /weak on 1 PR.*previously weak on 1 PR.*verify.*distinct PRs/u.test(lines[0]),
    "a proven rename keeps both names and asks for distinct PRs in the " + (full ? "full" : "compact") + " list", lines.join());
}
const weak = (at, name, revision, n = 1) => ({ at, checks: costs({ weak: { [file + "#" + name]: n } }),
  fireRevisions: revision && { [file]: revision } });
const paired = (a, b) => detail(note([a, b], false));
const renamed = paired(weak(from, "A", old), weak(to, "B", current));
ok(renamed.length === 1 && renamed[0].includes(file + "#A") && renamed[0].includes(file + "#B"),
  "a recording revision identifies a former name which another step now uses");
ok(!paired(weak(from, "A", old), weak(to, "A", current)).length, "a reused spelling alone cannot combine two different checks");
for (const name of ["A", "one.yml#same"]) {
  const unresolved = paired(weak(from, name), weak(to, name, current, 2));
  ok(unresolved.some(l => l.includes("unresolved") && l.includes("previously weak on 1 PR"))
    && unresolved.some(l => l.includes("weak on 2 PRs") && l.includes("Weigh") && !l.includes("previously weak")),
    "an ambiguous prior step stays separate from a proven current lead for " + name, unresolved.join());
}
const unknown = paired(weak(from, "Before", "7".repeat(40), 2), later);
ok(unknown.some(l => l.includes(before) && l.includes("unresolved") && l.includes("Weigh") && !l.includes(after)),
  "an unknown revision cannot borrow a known alias or erase a prior-only lead");

const collision = paired({ ...earlier, checks: { ...earlier.checks, ...later.checks } }, later);
ok(collision.length === 3 && collision.every(l => l.includes("unresolved") && !l.includes("Weigh")),
  "two aliases in one span cannot be collapsed, overwritten or paired arbitrarily");

// Two failed runs for the same commit and branch. Only one supplies its PR number.
const mixed = runsRead({ repo: "a/b", from, to, steps, known, requireTotals: true, gh: route => {
  const id = Number(/runs\/(\d+)\/jobs/u.exec(route)?.[1]);
  return JSON.stringify(id ? { total_count: 1, jobs: [{ id, run_id: id, run_attempt: 1, steps: [{ name: "B", conclusion: "failure" }] }] }
    : { total_count: 2, workflow_runs: [1, 2].map(id => ({ id, run_attempt: 1, path: file, head_sha: base, head_branch: "topic",
      pull_requests: [{ ...pull(base, base), number: id === 1 ? 7 : undefined }], created_at: "2026-01-03T00:00:00Z", conclusion: "failure" })) });
} });
const key = file + "#B", checks = costs({ ...mixed, wrongly: { [key]: 2 } });
const rendered = note([{ at: to, checks }], false);
ok(mixed.ran[key]?.prs.join() === "7,topic" && checks[key].stopped === 2 && rendered.some(l => l.includes("2 check/stop identifier pairs"))
  && detail(rendered)[0]?.includes("2 stop identifiers, 2 reports") && !rendered.some(l => l.includes("2 stopped PRs")),
  "a PR number and a fallback branch count as two identifiers, even on the same head");
done("identifying recorded and merged workflow steps");
