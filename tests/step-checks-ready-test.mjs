// Sync step 080 must not mistake a reusable workflow's caller for its check (#1404), or
// promise that changing a stand-in alone can match an unknown suite check (#1403).
import { Unread } from "../scripts/workflow-calls.mjs";
import { pathsLetThrough } from "../scripts/workflow-run.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { coreCall, inMemory } from "../scripts/steps-kit.mjs";
import step from "../scripts/steps/080-a-sync-and-the-project-s-own-suites.mjs";

const { ok, done } = tally();
const paths = ["core/**", "core-manifest.md", ".github/workflows/core.yml"];
const plain = { "runs-on": "ubuntu-latest", steps: [{ uses: "actions/checkout@v4" }] };
const call = { uses: "./.github/workflows/unit.yml" };
const strategy = { matrix: { os: ["linux", "mac"] } };

const filtered = (suite, stand, ignore, trigger) => step.check(inMemory({
  "core.yml": coreCall("core.yml"),
  "suite.yml": { on: { pull_request: { "paths-ignore": ignore } }, jobs: suite },
  "stand.yml": { on: { pull_request: trigger }, jobs: stand },
  "unit.yml": { on: "workflow_call", jobs: { unit: plain } },
}));
const check = (suite, stand, cover = paths) => filtered(suite, stand, paths, { paths: cover });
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

// #3040: a later exclusion can remove all or part of an ignored pattern.
const ordered = (...tail) => check(bare, bare, [...paths, ...tail]);
for (const [exclude, file] of [
  ["!core/**", "core/a.js"], ["!core/*.js", "core/a.js"], ["!core/a.js", "core/a.js"],
  ["!**/a.js", "core/sub/a.js"], ["!cor[e]/**", "core/a.js"], ["!core-manifest.*", paths[1]],
  ["!co+re/**", "core/a.js"], ["!core-/?manifest.md", paths[1]], ["!core\\/a.js", "core/a.js"],
  ["!.github/workflows/**", paths[2]], ["!core-manifest.md", paths[1]],
]) {
  const mend = ordered(exclude);
  ok(!pathsLetThrough([...paths, exclude], [file]) && possible(mend) && mend.includes("exclusion")
    && mend.includes("required checks"), `${exclude} leaves ${file} uncovered and calls only for stand-in advice`, mend);
}
ok(ordered() === null && ordered("!docs/**") === null && ordered("!.github/workflows/other.yml") === null,
  "an unrelated exclusion leaves every ignored path covered");
ok(ordered("!core/**", "core/**") === null && ordered("!core/*.js", "core/*.js") === null
  && ordered("!core/a.js", "core/**") === null, "a later inclusion can restore coverage");
ok(possible(ordered("!core/**", "core/*.js")) && possible(ordered("!core/**", "core/**", "!core/private/**")),
  "restoring only part of a directory or excluding part again leaves the step open");
ok(ordinary(check(bare, named("other"), [...paths, "!core/**"])),
  "an unrelated job starting on a pin still gets ordinary advice");
let unread;
try { ordered({ pattern: "!core/**" }); } catch (e) { unread = e; }
ok(unread instanceof Unread && !unread.message.includes("!core/**"), "a non-text path is unread without quoting it");
// A glob in the stand-in can be the only positive match for a pin. A shared
// check still needs the stand-in advice when the final filter removes that pin.
const pin = paths[2], excludePin = `!${pin}`;
for (const pattern of [".github/workflows/*.yml", ".github/workflows/**", "**/co+re.ya?ml", "**"]) {
  const all = [...paths.slice(0, 2), pattern], gap = [...all, excludePin];
  const same = cover => filtered(bare, bare, all, { paths: cover });
  ok(pathsLetThrough(all, [pin]) && !pathsLetThrough(gap, [pin]) && possible(check(bare, bare, gap))
    && possible(same(gap)), `losing the pin matched by ${pattern} warns with either a literal or matching suite pattern`);
  ok(same(all) === null && same([...gap, pattern]) === null && check(bare, bare, [...gap, pin]) === null,
    `a final inclusion restores ${pattern} or the suite's literal pin`);
  ok(ordinary(check(bare, named("other"), all)) && check(bare, named("other"), gap) === null,
    `an unrelated job gets ordinary advice only if ${pattern} still starts it`);
}
ok(possible(check(byExpression, named("ci mac / unit"), ["**", excludePin])),
  "possible shared names retain stand-in advice after exclusion");

// #3066: a suite can skip a pin that no positive stand-in pattern ever included.
const withoutPin = paths.slice(0, 2);
const initialGap = check(bare, bare, withoutPin);
ok(!pathsLetThrough(withoutPin, [pin]) && possible(initialGap) && initialGap.includes(pin)
  && initialGap.includes("Preserve all required checks"), "a missing initial pin gets stand-in advice naming the pin", initialGap);
ok(check(bare, bare, paths) === null && check(bare, named("other"), withoutPin) === null,
  "including the pin clears the gap, and an unrelated job has no gap to report");
ok(possible(check(suite, full, withoutPin)) && possible(check(full, suite, withoutPin))
  && check(suite, named("other / unit"), withoutPin) === null,
  "an uncertain name on either side can share a missing pin only if its prefix fits");
ok(possible(filtered(bare, bare, [...withoutPin, ".github/workflows/*.yml"], { paths: withoutPin })),
  "a suite can skip the initially missing pin through a glob");
const suiteRuns = filtered(bare, bare, withoutPin, { paths: [paths[0]] });
ok(suiteRuns?.includes("Started by such a file alone: `.github/workflows/suite.yml`") && !suiteRuns.includes("stand.yml"),
  "a suite that runs on the pin gets ordinary advice and its matching workflow stays out", suiteRuns);

const otherPin = ".github/workflows/copies.yml";
const ignores = (jobs, list) => ({ on: { pull_request: { "paths-ignore": list } }, jobs });
const twoPins = step.check(inMemory({
  "core.yml": coreCall("core.yml"),
  "copies.yml": coreCall("copies.yml"),
  "suite.yml": ignores(bare, paths),
  "other-suite.yml": ignores(named("other"), [...paths, otherPin]),
  "stand.yml": { on: { pull_request: { paths: withoutPin } }, jobs: bare },
}));
ok(twoPins?.includes(`Started by such a file alone: \`.github/workflows/suite.yml\` (${otherPin}).`)
  && twoPins.includes(`Check pin coverage in \`.github/workflows/stand.yml\` (${pin}).`),
  "each pin is tied to the suite that both skips it and may share the check", twoPins);

function rejects(ignore, trigger) {
  try { filtered(bare, bare, ignore, trigger); } catch (e) {
    return e instanceof Unread && !e.message.includes("untrusted");
  }
  return false;
}
for (const invalid of ["untrusted", null, {}, [], [""], ["untrusted", 1], ["!untrusted"]]) {
  ok(rejects(paths, { paths: invalid }) && rejects(invalid, { paths }),
    "both filters report unsupported lists as unread without quoting their contents");
}
ok(rejects(paths, { paths, "paths-ignore": paths }) && rejects(paths, { paths: [...paths, "!"] }),
  "conflicting filters and an empty exclusion are unread");
ok(filtered(bare, bare, paths, {}) === null, "a trigger without a path filter is still supported");
done("step-checks-ready");
