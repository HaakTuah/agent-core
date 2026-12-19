// #3045. An unknown review or CI window must retain the peak of known commitments.
import assert from "node:assert/strict";
import { test } from "node:test";
import { main } from "../scripts/new-lane.mjs";

function run(flags, history = true) {
  const lines = [];
  function gh(route) {
    if (route === "repos/o/n") return '{"default_branch":"main"}';
    if (route.includes("state=open")) return '[{"number":1,"draft":false,"base":{"ref":"main"}}]';
    if (route.includes("/timeline")) return "[]";
    if (route.includes("state=closed")) return history ? JSON.stringify([{ number: 2, base: { ref: "main" },
      head: { ref: "work" }, created_at: "2026-12-01T09:00:00Z", merged_at: "2026-12-01T09:10:00Z" }]) : "[]";
    assert.fail(route);
  }
  main(["--repo", "o/n", ...flags.split(" ")], { gh, say: line => lines.push(line) });
  return lines;
}

for (const stage of ["review", "CI"]) {
  const review = stage === "review";
  const next = review ? "?,21-30" : "21-30,?";
  test(`a held start leaves completed ${stage} free, then an unknown start claims it`, () => {
    const done = "10-20,0-0", busy = "10-20,0-11";
    const first = `--reviews 1 --ci 1 --lane 10 --review-window ${review ? done : busy} --ci-window ${review ? busy : done}` +
      " --merge-window 20-25,11-20";
    const lines = run(first + ` --next 21,${next},30-40 --next 41,41-50,41-50,50-60`);
    assert.match(lines[0], review ? /^hold: CI capacity/ : /^hold: review capacity/);
    assert.match(lines[1], /^start:/);
    assert.match(lines[1], review ? /Review 0\/1 at peak \(0 unplaced\)/ : /CI 0\/1 at peak \(0 unplaced\)/);
    assert.match(lines[2], review ? /^hold: review capacity/ : /^hold: CI capacity/);
  });

  test(`unknown ${stage} counts simultaneous bookings and unplaced work`, () => {
    const first = `--reviews 2 --ci 2 --lane 10 --${stage.toLowerCase()}-window 10-20,0-10` +
      ` --${review ? "ci" : "review"}-window 10-20,0-0`;
    const later = ` --next 21,${next},30-40`;
    const lines = run(first + later);
    assert.match(lines[0], /^start:/);
    assert.match(lines[1], /^start: .*1\/2 at peak \(0 unplaced\)/);
    const full = review ? /^hold: review capacity/ : /^hold: CI capacity/;
    assert.match(run(first.replace("0-10", "0-11") + later)[1], full);
    assert.match(run(first + " --blocked --building 1" + later)[1], full);
  });
}

test("a blocked start leaves the whole unplaced merge turn to fit around a booking", () => {
  const first = "--blocked --building 1 --reviews 2 --ci 2 --review-window 10-20,0-0 --ci-window 10-20,0-0" +
    " --merge-window 20-25,6-10";
  const lines = run(first + " --next 11,?,?,15-25 --next 11,?,?,20-25");
  assert.match(lines[1], /^hold: finish work ahead/);
  assert.match(lines[2], /^start:/);
});

test("a later unknown window cannot hide excess bookings from a blocked candidate", () => {
  assert.throws(() => run("--blocked --reviews 2 --review-window 10-20,0-0,0-0 --next 10,?,?,?"),
    /at most one window per active commitment.*Mend:/);
});

const booked = "--blocked --building 1 --reviews 1 --ci 1 --review-window 10-20,0-0,0-0" +
  " --ci-window 10-20,0-0,0-0 --merge-window 20-25,";

test("with no candidate booking the ten-minute turn still needs a single gap", () => {
  const split = run(booked + "6-16 --next 22,?,?,? --next 26,?,?,?");
  assert.match(split[1], /^hold: finish work ahead.*1 × 10 min.*26 min ahead/);
  assert.match(split[2], /^start: .*26 min ahead/);
  const fit = run(booked + "0-8 --next 17,?,?,? --next 18,?,?,?");
  assert.match(fit[1], /^hold: finish work ahead.*18 min ahead/);
  assert.match(fit[2], /^start: .*18 min ahead/);
});

test("inferred arrival includes stage completion and needs a free merge turn", () => {
  for (const booking of ["20-30", "21-30", "30-40"]) {
    assert.match(run(booked + booking + " --next 10,10-21,?,?")[1], /^hold: merge turn committed/);
  }
  for (const booking of ["11-21", "31-40"]) {
    assert.match(run(booked + booking + " --next 10,?,10-21,?")[1], /^start:/);
  }
});

test("accepted merge bookings persist and accepted estimates remain unplaced", () => {
  const first = "--reviews 4 --ci 4 --lane 9 --merge-window 10-18,0-10";
  const lines = run(first + " --next 18,?,?,? --next 27,?,?,? --next 28,?,?,?");
  assert.match(lines[1], /^start: .*0 × 10 min.*18 min ahead/);
  assert.match(lines[2], /^hold: finish work ahead.*1 × 10 min.*28 min ahead/);
  assert.match(lines[3], /^start: .*28 min ahead/);
});

test("missing timing cannot erase merge bookings or their inventory check", () => {
  assert.match(run(booked + "10-20 --next 15,?,?,?", false)[1], /^hold: merge turn committed.*merge time unknown/);
  assert.match(run(booked + "10-20 --next 20,?,?,?", false)[1], /^start: .*merge time unknown/);
  assert.match(run(booked + "10-20 --next ?,?,?,?", false)[1], /^hold: .*lane time unknown/);
  assert.throws(() => run(booked + "0-5,5-10,10-15 --next 25,?,?,?"), /at most one window per active commitment.*Mend:/);
});
