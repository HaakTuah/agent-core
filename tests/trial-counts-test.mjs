// #534, #1528. The current push of the core alone can supply the fixture matrix, both at record and cut.
import fs from "node:fs";
import path from "node:path";
import { CORE, CORE_ID } from "../scripts/core-address.mjs";
import { TESTS } from "../scripts/full-tests.mjs";
import { PARTS, STEP, fixtures } from "../scripts/trial-fixtures.mjs";
import { compared, fixtureLosses, fixtureVerdicts, RECORD_HOLD, regressions, trialAt, trialResult } from "../scripts/release-trial.mjs";
import { run } from "../scripts/trial-brief.mjs";
import { whyNot } from "../scripts/release.mjs";
import { answerOf } from "../scripts/adoption.mjs";
import { ownMendOf } from "../scripts/own-mend.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const sha = "a".repeat(40), other = "b".repeat(40), tmp = scratchDir("trial-counts-");
const file = (name, text) => { const at = path.join(tmp, name); fs.writeFileSync(at, text); return at; };
const measure = { sha, seconds: 9, verdict: "attached: yes", bytes: 40000 };
const args = [sha, "--adoption", file("measure", answerOf(measure, null))];
const passed = { status: "completed", conclusion: "success" };
const repo = { id: CORE_ID, full_name: CORE };
const times = { started_at: "2026-12-01T10:00:00Z", completed_at: "2026-12-01T10:01:00Z" };
const push = { ...passed, run_started_at: times.started_at, path: TESTS, id: 77, run_attempt: 2, event: "push",
  head_sha: sha, head_branch: "main", repository: repo, head_repository: repo };
const jobs = PARTS.map((part, i) => ({ ...passed, ...times, id: i + 1, run_id: push.id, run_attempt: push.run_attempt, head_sha: sha,
  name: `upgrade (ubuntu-latest, ${part})`, steps: [{ ...passed, ...times, name: STEP }] }));
const pushes = { total_count: 1, workflow_runs: [push] };
const full = { ...passed, path: TESTS, event: "schedule", id: 22 };
const pushFile = file("runs", JSON.stringify(pushes)), fullFile = file("full", JSON.stringify({ workflow_runs: [full] }));
const route = `repos/${CORE}/actions`, asked = [];
const green = (root, ask, depth, clock, target) => ({ sha: target });
const host = ({ initial = pushes, latest = initial, matrix = jobs, count = matrix.length } = {}) => {
  let seen = false;
  return arg => {
    asked.push(arg);
    if (arg === `${route}/workflows/tests.yml/runs?head_sha=${sha}&branch=main&event=push&per_page=100`) {
      const data = seen ? latest : initial;
      seen = true;
      return JSON.stringify(data);
    }
    if (arg === `${route}/runs/77/attempts/2/jobs?per_page=100`) return JSON.stringify({ total_count: count, jobs: matrix });
    if (arg === `repos/${CORE}/commits/main`) return sha;
    if (arg === `${route}/runs?head_sha=${sha}&branch=main&event=push&per_page=100`) return JSON.stringify(pushes);
    if (arg === "--paginate") return JSON.stringify(full);
    throw new Error("unexpected route");
  };
};
const recordOf = (gh = host(), input = args) => trialResult(input, { gh, green }).record;
const record = recordOf();
const read = (value, at = sha) => trialAt(at, () => JSON.stringify(value));
const hold = (gh = host(), value = record) => whyNot("release-10", sha, sha, { held: null }, read(value), pushFile, fullFile, gh);
ok(record?.commit === sha && record.fixtures === 5 && record.run === 77 && record.attempt === 2 && record.adoption.seconds === 9
  && !Object.hasOwn(record, "projects") && read(record).said.includes("were not measured") && hold() === null,
  "a complete push qualifies only as a synthetic trial for the precise commit and attempt");
ok(read(null).held?.includes("do not submit or merge the trial record or publish"),
  "the mend for a missing fixture record keeps both holds");
const retry = "no fixture trial stands for this exact commit. Mend: follow `node scripts/trial-brief.mjs <the commit tried>` and record the fixture trial locally with "
  + "`node scripts/release.mjs --trial <the commit tried> --adoption <the measure>`. " + RECORD_HOLD;
const retries = [read(null).held, read(record, other).held];
ok(retries.every(message => message === retry && !/check\.mjs|--verdicts|--draft|--sync|--repo|--cut|pull request/u.test(message)),
  "a missing or mismatched record calls for the local fixture retry with adoption and no project or publication step", retries.join("\n"));
const brief = run([sha], host());
ok(brief.text?.includes("run 77, attempt 2") && asked.every(a => a.startsWith(`repos/${CORE}/`) || a === "--paginate"),
  "the brief, record and cut read only the core and identify one attempt", brief.why);
const workflow = name => parseYaml(fs.readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), "utf8"));
const linux = workflow("tests").jobs.upgrade, windows = workflow("release").jobs;
const step = linux.steps.find(s => s.name === STEP);
ok(step?.run.includes('node tests/upgrade-test.mjs --part "$PART"') && step.env.PART === "${{ matrix.part }}"
  && PARTS.every(p => linux.strategy.matrix.include.includes(`"part":"${p}"`)) && windows.upgrade.strategy.matrix.part.join() === PARTS.join()
  && windows.release.needs.includes("upgrade") && windows.upgrade["runs-on"] === "windows-latest",
  "the five observed Linux legs run the upgrade suite and the cut still requires their Windows counterparts");
const rejects = opts => !recordOf(host(opts)) && !!hold(host(opts)) && !run([sha], host(opts)).text;
const changed = change => ({ ...pushes, workflow_runs: [{ ...push, ...change }] });
const badRuns = [{ path: "../tests.yml" }, { event: "pull_request" }, { head_branch: "side" }, { head_sha: other },
  { repository: { ...repo, id: 5 } }, { head_repository: null }, { status: "in_progress" }, { conclusion: "failure" },
  { id: "<b>1</b>" }, { id: "../x" }, { id: 0 }, { id: null }, { run_attempt: Number.MAX_SAFE_INTEGER + 1 }, { run_attempt: "2" }];
ok(badRuns.every(change => rejects({ initial: changed(change) })) && [null, {}, { ...pushes, total_count: 2 },
  { total_count: 2, workflow_runs: [push, push] }].every(initial => rejects({ initial })),
  "wrong source, missing, malformed, failed, incomplete or ambiguous push evidence never qualifies");
const alter = change => [{ ...jobs[0], ...change }, ...jobs.slice(1)];
const old = { started_at: "2026-12-01T09:58:00Z", completed_at: "2026-12-01T09:59:59Z" };
const upgrade = change => [{ ...jobs[0].steps[0], ...change }];
const carried = { matrix: alter({ ...old, steps: upgrade(old) }) };
ok(rejects(carried), "a retry cannot reuse a passing upgrade completed before it started");
const mend = ownMendOf(hold(host(carried)));
ok(mend?.includes("all five upgrade jobs and their steps") && mend.includes("retry start") && mend.includes("Hold the record and cut"),
  "the cut tells a reader how to check retry times and what must wait");
ok(rejects({ matrix: alter({ started_at: old.started_at }) }) && rejects({ matrix: alter({ steps: upgrade(old) }) }),
  "the job and the upgrade step must both have run in the retry");
ok([undefined, "2026-02-30T10:00:00Z", [times.started_at]].every(value =>
  rejects({ initial: changed({ run_started_at: value }) }) &&
  ["started_at", "completed_at"].every(field => rejects({ matrix: alter({ [field]: value }) })
    && rejects({ matrix: alter({ steps: upgrade({ [field]: value }) }) }))),
  "unavailable or malformed retry, job or step times cannot prove a fresh upgrade");
ok(rejects({ matrix: alter({ completed_at: times.started_at }) })
  && rejects({ matrix: alter({ steps: upgrade({ started_at: times.completed_at, completed_at: times.started_at }) }) }),
  "a reversed step or one ending after its job cannot qualify");
ok(rejects({ latest: changed({ run_started_at: old.started_at }) }),
  "the retry start must still match after reading the jobs");
const badJobs = [{ id: jobs[1].id }, { head_sha: other }, { run_id: 8 }, { run_attempt: 1 }, { status: "queued" },
  { conclusion: "failure" }, { name: jobs[1].name }, { steps: [] }, { steps: null }, { steps: upgrade({ conclusion: "failure" }) },
  { steps: upgrade({ conclusion: "skipped" }) }, { steps: upgrade({ name: "Other" }) }, { steps: [...jobs[0].steps, ...jobs[0].steps] }];
ok(badJobs.every(change => rejects({ matrix: alter(change) })) && rejects({ count: 6 }) && rejects({ matrix: jobs.slice(1) })
  && rejects({ matrix: [...jobs, ...Array.from({ length: 96 }, (_, i) => ({ id: i + 70, name: "other" }))] }),
  "jobs must be complete, unique and successful including the tested step, in a single page and attempt");
ok(rejects({ latest: changed({ run_attempt: 3 }) }) && rejects({ latest: changed({ conclusion: "cancelled" }) })
  && !!hold(host(), { ...record, run: 9 }) && !!hold(host(), { ...record, attempt: 1 }) && !!hold(() => { throw new Error("offline"); }),
  "a rerun while jobs are read, an unreadable host, a different run or a superseded record stops the cut");
ok([null, {}, { ...record, fixtures: 0 }, { ...record, projects: 0 }, { ...record, day: "2026-02-30" }, { ...record, run: 0 },
  { ...record, adoption: null }, { ...record, adoption: { ...record.adoption, verdict: null } }].every(value => read(value).held)
  && read(record, other).held && !trialResult(args, { gh: host(), green: () => ({ sha: other }) }).record,
  "no empty, mixed, failed or malformed record, no substitute commit");
ok(["--sync", "--draft", "--repo", "--run", "--other"].every(flag => !recordOf(host(), [...args, flag, "a/b"]))
  && !recordOf(host(), [sha]) && [{ sha: other }, { verdict: null }, { verdict: "attached: no" }, { seconds: 601 }]
    .every(change => !recordOf(host(), [sha, "--adoption", file("bad", answerOf({ ...measure, ...change }, null))])),
  "no project arguments or exception for an absent, failed or unrelated synthetic install");
ok(!fixtures("<b>", host()) && !fixtures(sha, () => "{") && !fixtures(sha, () => "[".repeat(201) + "]".repeat(201)),
  "invalid input, unreadable or overly deep answers cannot supply evidence");
const losses = (before, after) => regressions(compared({ job: before }, { job: after }));
ok(["stopped", "unread", "unrun", "failed"].every(state => losses("passed", state).includes("job"))
  && losses("unread", "failed").includes("job") && regressions(compared({}, { job: "failed" })).includes("job")
  && !losses("failed", "failed").length, "earlier failures stay distinct from regressions and lost measurements");
ok(["passed", "failed"].every(state => regressions(compared({ job: state }, {})).includes("job")),
  "a check that disappears after the sync is lost whatever its earlier result");
// The same reader and loss check as the upgrade legs. Each side must stand independently.
const core = { "(run from)": "a clone of the core", "core.yml/core/core": "passed" };
const checks = { ...core, "own-checks.yml/own": "passed" };
const evidence = (run, status = 0, expected = [], fresh = false) => fixtureVerdicts(JSON.stringify(run), status, expected, fresh);
ok(evidence(checks) && evidence(core, 0, [], true) && !evidence(core) && !evidence(checks, 0, ["a.yml/test"])
  && !evidence(checks, 1) && !evidence(checks, null) && !fixtureVerdicts("{", 0, [])
  && [undefined, null, [], {}, { "own-checks.yml/own": "passed" }, { ...checks, "(run from)": "unknown" }].every(r => !evidence(r)),
  "a missing, malformed, incomplete or contradictory result cannot serve as a baseline, after run or fresh install");
ok(["unknown", "unread", "stopped", "unrun", "failed-unread", "invalid-call", null, 0, ["passed"]]
  .every(v => !evidence({ ...checks, "a.yml/test": v })) && !evidence({ ...core, "a.yml/test": "failed" }, 1, [], true),
  "a fixture measures all local jobs and a fresh install needs actual passes");
const dropped = { ...checks, "copies.yml/copies/copies": "passed", "nuget.yml/nuget/nuget": "failed" };
const former = evidence({ ...checks, "a.yml/test": "failed" }, 1, ["a.yml/test"]);
const nested = evidence({ ...checks, "a.yml/test/renamed": "passed" }, 0, ["a.yml/test/renamed"]);
ok(former && nested && fixtureLosses(former, nested).join() === "a.yml/test",
  "a passing call under the old job name cannot erase the loss of a failing local job");
ok(fixtureLosses(evidence({}), evidence(checks)).length && fixtureLosses(checks, evidence(null)).length
  && fixtureLosses(checks, { ...checks, "own-checks.yml/own": "failed" }).length
  && !fixtureLosses(evidence(checks), evidence(checks)).length,
  "green checks cannot conceal an empty baseline, a missing second run or an own check failure");
const gone = ran => fixtureLosses(evidence(dropped, 1), evidence(checks), ran);
ok(gone().length === 2 && gone(step => step === "No new copies").join() === "nuget.yml/nuget/nuget"
  && !gone(() => true).length && fixtureLosses({ ...dropped, "other.yml/job": "passed" }, checks, () => true).join() === "other.yml/job"
  && fixtureLosses(dropped, { ...checks, "core.yml/core/core": "failed" }, () => true).length === 3,
  "only the exact jobs folded into the passing core job can be replaced by observed steps");
done("core fixture qualification");
