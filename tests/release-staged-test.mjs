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

function read(base, newer, calls = [], previous = prior) {
  const data = new Map([[ancestor, previous], [tried, base], [tip, newer]]);
  return atRelease(tried, previous && { sha: ancestor }, ([command, option, left, right]) => {
    if (command === "log") return "2026-03-01";
    if (command === "merge-base") {
      calls.push(left);
      if (option === "--is-ancestor" && right === tried && [ancestor, tried, "HEAD", "release-1"].includes(left)) return "";
      throw new Error("not an ancestor");
    }
    const rows = data.get((left ?? option).split(":" + RECORD)[0]);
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
