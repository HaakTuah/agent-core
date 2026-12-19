// Sync step 080 must not mistake a reusable workflow's caller for its check (#1404), or
// promise that changing a stand-in alone can match an unknown suite check (#1403).
import { tally } from "../scripts/scratch-core.mjs";
import { coreCall, inMemory } from "../scripts/steps-kit.mjs";
import step from "../scripts/steps/080-a-sync-and-the-project-s-own-suites.mjs";

const { ok, done } = tally();
const paths = ["core/**", "core-manifest.md", ".github/workflows/core.yml"];
const plain = { "runs-on": "ubuntu-latest", steps: [{ uses: "actions/checkout@v4" }] };
const call = { uses: "./.github/workflows/unit.yml" };
const strategy = { matrix: { os: ["linux", "mac"] } };

const check = (suite, stand, cover = paths) => step.check(inMemory({
  "core.yml": coreCall("core.yml"),
  "suite.yml": { on: { pull_request: { "paths-ignore": paths } }, jobs: suite },
  "stand.yml": { on: { pull_request: { paths: cover } }, jobs: stand },
  "unit.yml": { on: "workflow_call", jobs: { unit: plain } },
}));
const ordinary = mend => mend?.includes("takes each out with `!<its path>`") && mend.includes("stand.yml") && !mend.includes("may stand in");
const possible = mend => mend?.includes("may stand in") && mend.includes("stand.yml") && !mend.includes("takes each out");
const named = name => ({ report: { ...plain, name } });

const suite = { t: call }, bare = { t: plain }, full = named("t / unit");
ok(ordinary(check(suite, bare)) && ordinary(check(bare, suite)),
  "a bare job key cannot match a reusable workflow call on either side");
ok(possible(check(suite, full)) && possible(check(full, suite)) && possible(check(suite, suite)),
  "a caller and a complete check or two callers may overlap but never prove a stand-in");
ok(ordinary(check(suite, named("t /unit"))) && ordinary(check(suite, named("t extra / unit"))),
  "the literal separator, including both spaces, is part of the prefix");

const aliased = { t: { ...call, name: "lint" } };
ok(possible(check(aliased, named("lint / unit"))) && ordinary(check(aliased, full)),
  "a caller's explicit name replaces its key");
const byMatrix = { t: { ...call, strategy } }, byExpression = { t: { ...call, strategy, name: "ci ${{ matrix.os }}" } };
ok(possible(check(byMatrix, named("t (mac) / unit"))) && ordinary(check(byMatrix, full)),
  "a matrix expands the caller before the called job");
ok(possible(check(byExpression, named("ci mac / unit"))) && ordinary(check(byExpression, named("build mac / unit"))),
  "only text before the first expression is known, even for a matrix caller");

ok(possible(check({ t: { ...call, name: "${{ github.workflow }}" } }, bare)),
  "a caller named entirely by an expression can share any check");
ok(ordinary(check({ t: { uses: null } }, bare)),
  "an invalid job-level call never proves a matching plain job");

const mixed = { ...suite, lint: plain };
ok(check(mixed, named("lint")) === null && possible(check(mixed, { ...bare, lint: plain }))
  && possible(check({ ...bare, lint: plain }, mixed)),
  "one exact suite check can suffice, but cannot vouch for a second unmatched stand-in job");

for (const [kind, jobs, name] of [
  ["expression", { t: { ...plain, name: "ci ${{ github.event_name }}" } }, "ci pull_request"],
  ["matrix", { t: { ...plain, strategy } }, "t (mac)"],
  ["reusable workflow", suite, "t / unit"],
]) {
  const stand = named(name), mend = check(jobs, stand);
  ok(possible(mend) && mend.includes("both workflows") && mend.includes("expression") && mend.includes("matrix")
    && mend.includes("reusable workflow") && mend.includes("stays open") && mend.includes("required checks"),
    `a suite's ${kind} leaves the step open with a reason and advice to preserve required checks`, mend);
  ok(check(named(name), stand) === null && possible(check(named(name), stand, paths.slice(1))),
    `the exact check on both sides resolves the ${kind} case only with full path coverage`);
}
done("step-checks-ready");
