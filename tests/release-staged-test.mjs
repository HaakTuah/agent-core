// A later staged report cannot lose a tried verdict or lend a later fix to the release (#1465).
import assert from "node:assert/strict";
import test from "node:test";
import { atRelease, RECORD } from "../scripts/staged.mjs";

const ancestor = "a".repeat(40), tried = "b".repeat(40), tip = "c".repeat(40);
const pass = { verdict: "pass" }, fail = { verdict: "fail" };
const run = (commit, at, stop) => ({ commit, at, all: ["stop"], cases: { stop } });
const prior = ["01", "02", "03"].map(month => run(ancestor, `2026-${month}-01`, pass));
const failure = run("side", "2026-04-01", fail), own = [...prior, failure];
const later = commit => run(commit, "2026-05-01", pass);
const absent = Symbol("no record in the previous release");

function read(base, newer, calls = [], previous = prior, interrupt = () => {}) {
  const data = new Map([[ancestor, previous === absent ? undefined : previous], [tried, base], [tip, newer]]);
  return atRelease(tried, previous === null ? null : { sha: ancestor }, ([command, option, left, right]) => {
    const rev = command === "log" ? right : (left ?? option).split(":" + RECORD)[0];
    interrupt(command, rev);
    if (command === "log") return "2026-03-01";
    if (command === "merge-base") {
      calls.push(left);
      if (option === "--is-ancestor" && right === tried && [ancestor, tried, "HEAD", "release-1"].includes(left)) return "";
      throw Object.assign(new Error("not an ancestor"), { status: 1 });
    }
    const rows = data.get(rev);
    if (command === "ls-tree") return rows === undefined ? "" : `100644 blob ${"d".repeat(40)}\t${RECORD}\0`;
    if (rows === undefined) throw new Error("absent");
    return rows === null ? "{" : JSON.stringify({ runs: rows });
  }, tip);
}

test("only full commit IDs reach Git, even when a ref resolves to an ancestor", () => {
  const calls = [];
  const refs = ["HEAD", "release-1", [tried], tried.slice(1), tried + "0", "../main", "<tag>", 42, null, undefined];
  assert.match(read(own, [...own, ...refs.map(later)], calls).held, /stop .*failed/);
  assert.deepEqual(calls, []);
});

test("a later fix never counts, even before or in place of the tried failure", () => {
  for (const rows of [[later(tip), ...own], [later(tip), ...prior], [...prior], undefined]) {
    assert.match(read(own, rows).held, /stop .*failed/);
  }
  for (const commit of [ancestor, tried]) assert.equal(read(own, [later(commit), ...own.toReversed()]).held, null);
});

test("keep the original verdict but take its correction, independent of position", () => {
  const corrected = run("side", failure.at, { ...fail, wrong: "misread" });
  assert.equal(read(own, [corrected, ...prior]).held, null);
  assert.match(read(own, [run("side", failure.at, pass), ...prior]).held, /stop .*failed/);
  assert.match(read([...prior, corrected], [...prior, failure]).said, /none failing/);
  for (const pair of [[corrected, failure], [failure, corrected]]) {
    assert.match(read(own, [...prior, ...pair]).held, /recorded twice/);
  }
});

test("only the matching verdict in a grouped run is old, even on a rerun the same day", () => {
  const recorded = hour => `2026-05-01T${hour}:00:00Z`;
  const first = later(ancestor);
  first.cases.stop = { ...fail, recorded: recorded(10) };
  const base = [...prior, first];
  const second = later(ancestor);
  second.cases.stop = { ...pass, recorded: recorded(11) };
  assert.equal(read(base, [second, ...base]).held, null);
  const grouped = { ...first, cases: { stop: first.cases.stop, secret: fail } };
  assert.match(read(base, [second, grouped]).held, /secret .*failed/);
});

test("a missing record starts empty, unreadable records and duplicate verdicts hold", () => {
  assert.equal(read(undefined, [...prior, later(tried)]).held, null);
  assert.match(read(null, prior).held, /cannot be read/);
  assert.match(read(own, null).held, /cannot be read/);
  assert.match(read(prior, [...prior, prior[0]]).held, /recorded twice/);
  assert.match(read(own, [null]).held, /cannot be read/);
  assert.match(read(prior.slice(1), []).held, /lost|no longer holds/);
  const advisory = read([failure], [later(tip)], [], null);
  assert.equal(advisory.held, null);
  assert.match(advisory.said, /1 failing .*advisory/);
});

test("inspection must succeed for each record and for ancestry", () => {
  const inspect = (command, rev, status) => read(prior, [later(tried)], [], prior, (op, at) => {
    if (op === command && at === rev) throw Object.assign(new Error("unavailable"), { status });
  });
  for (const rev of [tried, tip, ancestor]) for (const command of ["ls-tree", "cat-file"]) {
    assert.match(inspect(command, rev, 1).held, /Mend: .*Git/);
  }
  for (const status of [undefined, 128]) assert.match(inspect("merge-base", tried, status).held, /Mend: .*Git/);
  assert.match(inspect("log", ancestor, 1).held, /Mend: .*Git/);
  assert.equal(read(prior, [later(tip)]).held, null);
  assert.equal(read(undefined, undefined, [], null).held, null);
  assert.equal(read(prior, [], [], absent).held, null);
  assert.match(read(prior, [], [], [null]).held, /cannot be read/);
});

test("corrections need a recorded reason in every report", () => {
  for (const wrong of [true, 42, {}, [], null, "", " \t "]) {
    const correction = run("side", failure.at, { ...fail, wrong });
    assert.match(read(own, [correction]).held, /cannot be read.*Mend:/);
    assert.match(read([...prior, correction], []).held, /cannot be read.*Mend:/);
    assert.match(read(own, [], [], [correction]).held, /cannot be read.*Mend:/);
  }
});

test("duplicate verdicts have the same remedy with and without a previous release", () => {
  const twice = [later(tried), later(tried)];
  for (const previous of [null, absent, prior]) {
    for (const result of [read(prior, twice, [], previous), read([...prior, ...twice], [], [], previous)]) {
      assert.match(result.held, /recorded twice.*Mend: .*original.*duplicate/);
      assert.doesNotMatch(result.said, /lost/);
    }
  }
  assert.match(read(prior, [], [], [...prior, prior[0]]).held, /recorded twice/);
  assert.match(read([], []).held, /no longer holds.*Mend: put them back/);
});
