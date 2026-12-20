// #2539: a retired workflow can make a stored key ambiguous, and a PR head alone cannot prove what ran.
import fs from "node:fs";
import path from "node:path";
import { gitExec } from "../scripts/git-entry.mjs";
import { wronglyOf } from "../scripts/check-cost.mjs";
import { stepsOf } from "../scripts/pruning-list.mjs";
import { changes, ever } from "../scripts/pruning-questions.mjs";
import { runsRead, stepsAt } from "../scripts/pruning-read.mjs";
import { wholePass } from "../scripts/pruning-scratch.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { scratchHistory } from "../scripts/scratch-shallow.mjs";

const { ok, done } = tally();
const file = ".github/workflows/check.yml", longer = file + "#one.yml", shared = longer + "#same";
const step = (name, script) => ({ name, run: `node scripts/${script}.mjs` });
const yaml = (...steps) => JSON.stringify({ on: "pull_request", jobs: { test: { "runs-on": "ubuntu-latest", steps } } });
const { src } = scratchHistory("attribution-", [
  { day: "2026-01-01", subject: "old names", files: {
    [longer]: yaml(step("same", "right")), [file]: yaml(step("other", "left"), step("A", "x")),
  } },
  { day: "2026-01-02", subject: "base changes both names", files: {
    [file]: yaml(step("one.yml#same", "left"), step("one.yml#other", "separate"), step("B", "x"), step("A", "y")),
  } },
]);
const git = (...args) => gitExec(["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false",
  ...args], { cwd: src, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const old = git("rev-parse", "HEAD~1"), current = git("rev-parse", "HEAD");
git("mv", longer, "retired.yml");
git("commit", "-qm", "retire the longer path");
const base = git("rev-parse", "HEAD");
git("checkout", "-qb", "pr", old);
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
done("identifying recorded and merged workflow steps");
