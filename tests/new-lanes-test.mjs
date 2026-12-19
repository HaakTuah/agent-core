// #2697. Forecast independent starts together, charging only accepted work to the next candidate.
import assert from "node:assert/strict";
import { test } from "node:test";
import { main } from "../scripts/new-lane.mjs";

const ready = number => ({ number, draft: false, base: { ref: "main" } });
function run(flags, open = [], merged = []) {
  const lines = [], reads = [];
  function gh(route) {
    reads.push(route);
    if (route === "repos/o/n") return '{"default_branch":"main"}';
    if (route.includes("state=open")) return JSON.stringify(open);
    if (route.includes("state=closed")) return JSON.stringify(merged);
    if (route.includes("/timeline")) return "[]";
    assert.fail(route);
  }
  const code = main(["--repo", "o/n", ...flags.split(" ")], { gh, say: line => lines.push(line) });
  return { code, lines, reads };
}

for (const unplaced of [false, true]) test(`four starts match separate forecasts with ${Number(unplaced)} unplaced merges`, () => {
  const open = [ready(101), ready(102)];
  if (unplaced) open.push(ready(103));
  const merged = Array.from({ length: 30 }, (_, i) => ({ ...ready(i + 1), head: { ref: "branch" },
    created_at: "2026-12-01T09:00:00Z", merged_at: `2026-12-01T10:${String(i).padStart(2, "0")}:00Z` }));
  const jobs = ["30,44-58,30-44,58-64", "26,40-52,26-40,52-58", "43,59-72,43-59,72-79", "37,55-66,40-55,66-72"];
  const review = ["12-20", "14-28"], ci = ["0-14", "0-15"], merge = ["20-26", "28-34"];
  if (unplaced) { review.push("0-0"); ci.push("0-0"); }
  const separate = jobs.map((job, i) => {
    const [minutes, r, c, m] = job.split(",");
    const flags = `--reviews 3 --ci 3 --building ${i} --lane ${minutes} --review-window ${r},${review} --ci-window ${c},${ci} --merge-window ${m},${merge}`;
    review.push(r); ci.push(c); merge.push(m);
    return { flags, ...run(flags, open, merged) };
  });
  const batch = run([separate[0].flags, ...jobs.slice(1)].join(" --next "), open, merged);
  assert.equal(batch.code, 0);
  assert.deepEqual(batch.lines, separate.flatMap(x => x.lines));
  assert.equal(batch.reads.length, unplaced ? 33 : 2);
  assert.deepEqual(batch.reads, separate[0].reads);
  assert.equal(separate.flatMap(x => x.reads).length, unplaced ? 132 : 8);
  if (unplaced) assert.match(batch.lines[0], /1 × 1 min a merge \(median of 30\)/);
  else assert.deepEqual(batch.reads, ["repos/o/n/pulls?state=open&per_page=100&page=1", "repos/o/n"]);
});

test("a mixed batch measures once and keeps only accepted bookings", () => {
  const first = "--reviews 2 --ci 2 --lane 5 --review-window 5-10 --ci-window 5-10 --merge-window 10-15";
  const held = first + " --next 5,5-10,5-10,14-20";
  const merged = [{ ...ready(3), head: { ref: "work" },
    created_at: "2026-12-01T09:00:00Z", merged_at: "2026-12-01T09:10:00Z" }];
  const complete = run(held, [], merged);
  assert.equal(complete.reads.length, 2);
  assert.match(complete.lines[1], /^hold: merge turn committed/);
  const mixed = run(held + " --next 5,5-10,5-10,? --next 15,15-20,15-20,20-25", [], merged);
  assert.equal(mixed.reads.length, 4);
  assert.deepEqual(mixed.lines.slice(0, 2), complete.lines);
  assert.match(mixed.lines[2], /^hold: merge turn committed.*median of 1/);
  const changed = "--reviews 2 --ci 2 --building 1 --lane 15 --review-window 15-20,5-10 --ci-window 15-20,5-10 --merge-window 20-25,10-15";
  assert.match(mixed.lines[3], /^start:/);
  assert.equal(mixed.lines[3], run(changed, [], merged).lines[0]);
  for (const gap of ["--lane 15 ", ",5-10", ",10-15"]) {
    assert.equal(run(changed.replace(gap, ""), [], merged).reads.length, 4, gap);
  }
});

test("a held line spends no capacity, later starts reserve review, CI and merge in turn", () => {
  const first = "--reviews 1 --ci 1 --lane 5 --review-window 10-15,0-0 --ci-window 5-10,0-6 --merge-window 15-20,6-8";
  const { code, lines } = run(first + " --next 6,10-15,6-10,15-20 --next 6,15-20,9-10,20-25" +
    " --next 6,14-20,10-15,20-25 --next 6,6-8,10-14,14-16 --next 10,15-20,10-15,20-25", [ready(1)]);
  assert.equal(code, 1);
  assert.deepEqual(lines.map(line => line.split(".")[0]), ["hold: CI capacity committed", "start: room for work",
    "hold: CI capacity committed", "hold: review capacity committed", "hold: merge turn committed", "start: room for work"]);
});

test("priority and blockers belong to one line, the look's hold and commitments to all", () => {
  const first = "--reviews 1 --ci 1 --exempt bug --urgent 10";
  assert.match(run(first + " --next 15,?,?,?").lines[1], /^hold: review capacity/);
  assert.match(run(first + " --late --next 15,?,?,?").lines[1], /^hold: ready wait/);
  assert.match(run("--blocked --next 15,?,?,?").lines[1], /^start:/);
  const next = "--reviews 2 --ci 2 --exempt open-pr --pr 1 --next 15,?,?,?";
  assert.match(run(next, [ready(1)]).lines[1], /^start:/);
  assert.match(run(next, [ready(1), ready(2)]).lines[1], /^hold:/);
  assert.match(run("--lane 30 --next 15,?,?,?").lines[1], /^hold: finish active work/);
});

test("an unknown duration uses its own fallback and unknown commitments remain charged", () => {
  const merged = [{ ...ready(3), head: { ref: "work" },
    created_at: "2026-12-01T09:00:00Z", merged_at: "2026-12-01T09:10:00Z" }];
  const { lines } = run("--lane 30 --next ?,?,?,? --next 9,?,?,? --next 10,?,?,?", [], merged);
  assert.match(lines[1], /^hold: .*lane time unknown/);
  assert.match(lines[2], /^hold: finish work ahead/);
  assert.match(lines[3], /^start: .*10 min to ready/);
  const mixed = run("--reviews 1 --ci 1 --next 20,20-30,20-30,30-40");
  assert.match(mixed.lines[1], /^hold: review capacity committed.*1 unplaced/);
});

test("no partial verdict on malformed or impossible later estimates", () => {
  const lines = [];
  for (const bad of ["15", "0,?,?,?", "5,20-20,?,?", "5,10-15,?,14-20", "5,?,?,4-10", "?,20-30,?,?,1"]) {
    assert.throws(() => main(["--repo", "o/n", "--reviews", "2", "--next", bad], {
      gh: route => route === "repos/o/n" ? '{"default_branch":"main"}' : "[]", say: line => lines.push(line)
    }), /\. Mend:/);
  }
  assert.deepEqual(lines, []);
});
