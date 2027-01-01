// #2539: a retired workflow can make a stored key ambiguous, and a PR head alone cannot prove what ran.
import fs from "node:fs";
import path from "node:path";
import { gitExec } from "../scripts/git-entry.mjs";
import { costLines, costs, weakOf, wronglyOf } from "../scripts/check-cost.mjs";
import { list, stepsOf } from "../scripts/pruning-list.mjs";
import { changes, ever } from "../scripts/pruning-questions.mjs";
import { counts, runsRead, stepsAt } from "../scripts/pruning-read.mjs";
import { reviewedBlobs, runBlobs } from "../scripts/pruning-history.mjs";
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
  const result = changes({ key: "rule", checks, runs, harm: false, ...wholePass(now, { key: "rule", text: "a rule" }) });
  if (result.answer === "unread" && runs[0].some(id => now.fired[id] === 1)) return "matched";
  return result.answer;
};
const legacy = { fired: { [shared]: 1 } };
ok(answer(legacy, "left") === "unread" && answer({ ...legacy, fireRevisions: { [longer]: old } }, "left") === "unread",
  "a retired workflow cannot give its old count to the same key in the shorter one");
ok(answer({ ...legacy, fireRevisions: { [file]: current } }, "left") === "matched"
  && answer({ fired: { [file + "#other"]: 1 } }, "left") === "matched", "an explicit origin and an unambiguous old name identify a step but leave the rule unjudged");
ok(answer({ fired: { [longer + "#other"]: 1 } }, "separate") === "matched",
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
ok(agreed.fired[file + "#B"] === 1 && answer(agreed, "x") === "matched" && answer(agreed, "y") === "no",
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

// #3163. A right-side review stays with the reviewed command, even after a reorder.
const flow = (...names) => ["jobs:", "  test:", "    steps:", ...names.flatMap(name =>
  ["      - name: " + name, "        run: node scripts/" + name + ".mjs"])].join("\n");
const stale = ".github/workflows/stale.yml", duplicate = ".github/workflows/duplicate.yml";
const decoy = ".github/workflows/decoy.yml", alias = ".github/workflows/alias.yml", compact = ".github/workflows/flow.yml";
const helpers = ".github/workflows/helpers.yaml", helper = ".github/workflows/helper.sh", nested = ".github/workflows/scripts/ci.sh";
const extras = {
  [helper]: "echo helper", [nested]: "echo ci",
  [helpers]: yaml({ name: "First", run: "bash " + helper }, { name: "Second", run: "bash " + nested }),
  [decoy]: ["jobs:", "  test:", "    steps:", "      - run: |", "          - name: A", "            run: fake",
    "      - name: A", "        run: node scripts/A.mjs"].join("\n"),
  [alias]: ["jobs:", "  test:", "    steps:", "      - &copy", "        name: A", "        run: test", "      - *copy"].join("\n"),
  [compact]: yaml(step("A", "x"), step("B", "y")),
};
const { src: root } = scratchHistory("inline-cost-", [
  { day: from, subject: "reviewed", files: { ...extras, [file]: flow("A", "B"), [stale]: flow("S"), [duplicate]: flow("D", "D") } },
  { day: "2026-01-02", subject: "reorder and replace", files: { [file]: flow("B", "A"), [stale]: flow("S").replace("S.mjs", "T.mjs") } },
]);
const [tip, reviewed] = gitExec(["log", "--format=%H"], { cwd: root, encoding: "utf8" }).trim().split("\n");
const workflows = await stepsAt(root), A = file + "#A", B = file + "#B";
const first = helpers + "#First", second = helpers + "#Second";
const scope = { from, to, steps: workflows, known: new Set([A, B, first, second,
  stale + "#S", duplicate + "#D", decoy + "#A", alias + "#A", compact + "#A", compact + "#B"]) };
const comment = (pr, extra = {}) => ({
  user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, path: file,
  body: "<!-- codex-security-review-finding:v1 -->\n![P1 Badge]", created_at: "2026-01-02T00:00:00Z",
  pull_request_url: "https://api.github.com/repos/a/b/pulls/" + pr, side: "RIGHT", original_line: 5, ...extra,
});
const bare = [comment(1), comment(2)];
const report = (inline, steps = workflows) => counts({ ...scope, steps, root, repo: "a/b", owner: "a", all: [], numbers: {},
  gh: route => JSON.stringify(route.includes("/actions/runs?") ? { workflow_runs: [] } : route.includes("/pulls/comments?") ? inline : []) });
const scripts = await report([comment(1, { path: helper }), comment(1, { path: helper }), comment(2, { path: helper }),
  comment(2, { path: nested }), comment(3, { path: nested }), comment(4, { path: first }),
  comment(5, { path: ".github/workflows/gone.yaml", original_commit_id: reviewed })]);
ok(scripts.checks[first]?.weak === 2 && scripts.checks[second]?.weak === 2 && scripts.unreadInline?.join() === "4,5",
  "scripts beside workflows count once per PR for their own steps, while a step key and an absent workflow remain unassigned",
  JSON.stringify([scripts.checks, scripts.unreadInline]));
const missing = await report(bare);
ok(!Object.keys(weakOf(bare, scope)).length && !detail(costLines([missing])).length,
  "two original line numbers alone cannot recommend weighing the new occupant of line 5");
const oldLine = { original_commit_id: reviewed }, anchored = [comment(1, oldLine), comment(2, oldLine)];
const oldReport = await report(anchored);
ok(oldReport.checks[A]?.weak === 2 && !oldReport.checks[B] && detail(costLines([oldReport]))[0]?.includes(A),
  "the original blob and original range prove the same two PRs against A after B moves into its place");
const nowLine = { original_line: null, commit_id: tip, line: 5, start_line: 4, start_side: "RIGHT" };
const mix = await report([...anchored, comment(3, nowLine), comment(1, { path: "scripts/A.mjs" }),
  comment(4, { path: "scripts/A.mjs" }), comment(4), comment(4), comment(5, { ...oldLine, line: 5, commit_id: tip })]);
ok(mix.checks[A]?.weak === 4 && mix.checks[B]?.weak === 1 && mix.unreadInline?.join() === "4",
  "use the original pair before a relocated line, keep current-only and script evidence and deduplicate each PR");
const coverage = costLines([{}, mix]).join("\n");
ok(/Current attribution:.*unreadInline.*lower bounds/u.test(coverage) && /Previous attribution:.*unreadInline unavailable/u.test(coverage)
  && costLines([oldReport]).some(l => l.includes("unreadInline empty")), "partial, historical and complete hosted coverage stay distinct");
const bad = [
  { side: "LEFT" }, { side: null }, { subject_type: "file" }, { original_line: "5" }, { original_line: 0 },
  { original_line: Number.MAX_SAFE_INTEGER + 1 }, { original_start_line: 3, start_side: "RIGHT" },
  { original_start_line: 6, start_side: "RIGHT" }, { original_start_line: 4, start_side: "LEFT" },
  { original_start_line: 4 }, { start_line: 4, start_side: "RIGHT" }, { ...nowLine, original_commit_id: null, start_line: 2 },
  { commit_id: reviewed, line: 7 }, { ...nowLine, original_commit_id: reviewed }, { commit_id: tip, original_commit_id: null }, { line: 5, original_line: null }, { original_commit_id: "f".repeat(40) },
  { original_commit_id: "HEAD" }, { original_commit_id: reviewed + "\n" + tip }, { original_commit_id: [reviewed] },
  { path: decoy }, { path: alias }, { path: compact, original_line: 1 }, { path: stale }, { path: duplicate }, { path: ".github/workflows/lost.yml" },
];
const rejected = await report(bad.map((x, i) => comment(i + 1, { ...oldLine, ...x })));
ok(!Object.keys(rejected.checks).length && rejected.unreadInline?.length === bad.length,
  "wrong sides, incomplete or crossing ranges, missing or malformed revisions, replaced, duplicate and missing steps stay unassigned");
const real = await report([comment(1, { ...oldLine, path: decoy, original_line: 8, original_start_line: 7, start_side: "RIGHT" })]);
ok(real.checks[decoy + "#A"]?.weak === 1, "the real step remains readable after a lookalike in a multiline command");
const hostile = await report(["__proto__", file + "#A", "../x", "<tag>", file + "\nx", [file], null].map((path, i) => comment(i + 1, { ...oldLine, path })));
ok(!Object.keys(hostile.checks).length && !JSON.stringify(hostile).includes("<tag>"), "paths cannot inject a step key or reach the record");
// The host cannot choose extra queries, expressions, files or raw data to persist.
const queries = [];
const offline = await stepsAt(root, (args, options) => {
  queries.push({ args, options });
  throw new Error("local objects unavailable");
});
const lost = await report([...anchored, comment(3, { original_commit_id: "HEAD" }), comment(4, { ...oldLine, path: file + "\na" }),
  comment(5, { path: "scripts/B.mjs" }), comment(6, { ...oldLine, pull_request_url: "https://api.github.com/repos/a/c/pulls/6" }),
  comment(7, { ...oldLine, in_reply_to_id: 3 }), comment(8, { ...oldLine, created_at: to + "T00:00:00Z" })], offline);
const batch = queries[0];
ok(queries.length === 1 && batch.args.includes("--no-lazy-fetch") && batch.args.includes("--no-replace-objects")
  && batch.options.timeout === 10000 && batch.options.maxBuffer === 1 << 20 && batch.options.input === `${reviewed}\n${reviewed}:${file}\n`,
  "the one bounded local lookup includes each valid pair once");
ok(lost.unreadInline?.join() === "1,2,3,4" && lost.checks[B]?.weak === 1 && !lost.checks[A],
  "missing local history preserves script counts without accepting replies, other repositories or out-of-window comments");

// #3385: Git before 2.51 rejects the format before looking up any objects. Exercise that
// branch even on newer runners, using real trees and the same blob as both file and link.
const legacyCalls = [];
const older = (args, options) => {
  if (args.some(a => a.includes("%(objectmode)"))) throw Object.assign(new Error(), {
    status: 128, stdout: Buffer.alloc(0), stderr: Buffer.from("fatal: bad cat-file format: %(objectmode)\n"),
  });
  legacyCalls.push({ args, options });
  return gitExec(args, options);
};
const blob = git("rev-parse", base + ":" + file);
const atMode = (mode, id = blob) => {
  git("update-index", "--cacheinfo", mode + "," + id + "," + file);
  return git("commit-tree", git("write-tree"), "-m", mode);
};
const executable = atMode("100755"), link = atMode("120000"), submodule = atMode("160000", base);
const positions = [base, executable, link, submodule, git("rev-parse", base + "^{tree}"), "f".repeat(40), base]
  .map(commit => ({ commit, path: file }));
const expected = positions.map(({ commit }) => {
  if (commit === "f".repeat(40) || git("cat-file", "-t", commit) !== "commit") return undefined;
  return /^100(?:644|755) blob ([a-f0-9]+)\t/u.exec(git("ls-tree", commit, "--", file))?.[1];
});
const cases = positions.map(({ commit }) => ({ head_sha: base, path: file, pull_requests: [pull(commit, base)] }));
for (const read of [gitExec, older]) {
  const comments = reviewedBlobs(src, steps, positions, read), fired = runBlobs(src, steps, cases, read);
  ok(expected[0] === blob && expected[1] === blob && positions.every((row, i) =>
    comments.get(row) === expected[i] && fired.get(cases[i]) === expected[i]),
    "both lookups agree with Git on ordinary and executable files, links, gitlinks, trees and missing commits");
}
ok(legacyCalls.length === 2 && legacyCalls.every(({ args, options }) =>
  args.includes("--no-lazy-fetch") && args.includes("--no-replace-objects") && options.timeout > 0 && options.timeout <= 10000
  && options.maxBuffer === 1 << 20 && Buffer.byteLength(options.input) <= 1 << 20
  && options.input.split(base + ":" + file + "\n").length === 2),
  "one bounded local lookup per route even on a Git without objectmode");

// Keep the real directory entry but substitute a different blob in the file's info row.
const otherBlob = git("rev-parse", old + ":" + file);
let substitutions = 0;
const mismatch = (args, options) => {
  const reply = older(args, options), at = reply.indexOf(blob + " blob ");
  if (at >= 0 && otherBlob !== blob) {
    reply.write(otherBlob, at);
    substitutions++;
  }
  return reply;
};
const mismatchedReview = reviewedBlobs(src, steps, [positions[0]], mismatch);
const mismatchedRun = runBlobs(src, steps, [cases[0]], mismatch);
ok(substitutions === 2 && !mismatchedReview.get(positions[0]) && !mismatchedRun.has(cases[0]),
  "neither route accepts a directory entry contradicted by the blob lookup");

// Each distinct commit needs two info lines and one contents line. At 256 bytes all fit exactly.
for (const [letters, bytes, count] of [[72, 256, 4096], [73, 257, 4080]]) {
  const path = ".github/workflows/" + "x".repeat(letters) + ".yml", batches = [];
  const rows = Array.from({ length: 4096 }, (_, i) => ({ path, commit: (i + 1).toString(16).padStart(40, "0") }));
  reviewedBlobs(src, { [path]: [] }, rows, (args, options) => {
    if (!args.includes("--batch-command")) return older(args, options);
    batches.push(options.input);
    return Buffer.alloc(0);
  });
  ok(batches.length === 1 && Buffer.byteLength(batches[0]) === bytes * count
    && batches[0].match(/^contents /gmu)?.length === count,
    `the 1 MiB compatibility batch holds ${count} complete groups of ${bytes} bytes`);
}

const oldReader = await stepsAt(root, older);
const historic = await report([...anchored, comment(3, nowLine), comment(4, { original_commit_id: "f".repeat(40) })], oldReader);
ok(historic.checks[A]?.weak === 2 && historic.checks[B]?.weak === 1 && historic.unreadInline?.join() === "4",
  "a missing commit leaves only its own review unread beside a proven move");
const short = await stepsAt(root, (args, options) => {
  const result = older(args, options);
  return args.includes("--batch-command") ? result.subarray(0, -1) : result;
});
const incomplete = await report(anchored, short);
ok(!incomplete.checks[A] && incomplete.unreadInline?.join() === "1,2",
  "a truncated compatibility batch proves nothing even about the first position");

done("identifying recorded and merged workflow steps");
