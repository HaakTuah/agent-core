// #3393, #2965. A result can outlive the only chance to collect its evidence, even before a draft.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadedBy, root, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { run } from "../scripts/session-watch.mjs";
import { mended } from "../scripts/mend.mjs";

const { tmp, fresh, git, run: cli } = scratchRepositories("readings-");
const { ok, done } = tally();
const project = fresh("collector"), origin = fresh("origin"), file = path.join(tmp, "observations.json");
const args = ["--recovery", file], folder = path.join(project, "core/scripts");
fs.mkdirSync(folder, { recursive: true });
for (const name of loadedBy("session-watch.mjs", { staticOnly: true }))
  fs.copyFileSync(path.join(root, "scripts", name), path.join(folder, name));

const due = { work: "due", local: ["result"], independent: ["unavailable"], assigned: [], running: [], ended: [], complete: true };
function observe(change, dir) {
  fs.writeFileSync(file, JSON.stringify({ ...due, ...change }));
  if (!dir) return run(args, { now: 0 }).lines?.join(" ") ?? "";
  const { status, out } = cli(dir, "core/scripts/session-watch.mjs", ...args);
  if (status !== 0) console.error("Recovery command failed", status);
  return status === 0 ? out : "";
}

// Each reader gets the issue's branch and revision. The same Next: applies even if the push was incomplete.
function prepare(item) {
  git(project, "add", "--", item);
  git(project, "commit", "-qm", "Single scan", "-m", "Next: Verify peak.txt against readings.json before independent review.");
  return { branch: "peak", revision: git(project, "rev-parse", "HEAD") };
}
const push = () => git(project, "push", "-q", origin, "HEAD:refs/heads/peak");
function receive(dir, issue) {
  git(dir, "fetch", "-q", origin, issue.branch);
  if (git(dir, "rev-parse", "FETCH_HEAD") !== issue.revision) return { stale: true };
  git(dir, "checkout", "-q", "--detach", "FETCH_HEAD");
  const note = git(dir, "log", "-1", "--format=%B");
  const [, result, proof] = /^Next: Verify (\w+\.txt) against (\w+\.json) /mu.exec(note);
  const peak = Number(git(dir, "show", "HEAD:" + result));
  if (!git(dir, "ls-tree", "--name-only", "HEAD", "--", proof)) return { peak, missing: proof };
  return { peak, readings: JSON.parse(git(dir, "show", "HEAD:" + proof)) };
}

// Capture the original during the one allowed scan. A turnover interrupts saving after the result.
const plan = observe({ proof: "transient", local: [] }, project);
ok(/before.*operation/iu.test(plan) && /capture.*result/iu.test(plan) && /before.*draft/iu.test(plan),
  "arrange capture in advance without waiting for a draft");
prepare("core");
push();
const instrument = [[2, 9, 4]], scan = instrument.shift();
fs.writeFileSync(path.join(project, "readings.json"), JSON.stringify(scan));
fs.writeFileSync(path.join(project, "peak.txt"), String(Math.max(...scan)));
const first = fresh("first"), report = prepare("peak.txt");
assert.deepEqual(receive(first, report), { stale: true });
push();
const partial = receive(first, report);
assert.deepEqual(partial, { peak: 9, missing: "readings.json" });
const wait = observe({ work: "wait", local: ["result", "pending"], checkpoint: "gaps" }, first);
ok(/Respect the wait/u.test(wait) && /Verify unresolved/u.test(wait) && /gap/iu.test(wait) &&
  /original/iu.test(wait) && !/Try|Use the lease/u.test(wait), "retain the wait, pending operation and evidence gap together");
const held = observe({ work: "wait", checkpoint: "gaps" }), safe = observe({ work: "wait", checkpoint: "saved" });
ok(/Respect the wait/u.test(held) && /gap/iu.test(held) && /Respect the wait/u.test(safe) && !/gap/iu.test(safe),
  "a confirmed result during a real wait leaves only an actual checkpoint gap visible");
const gap = observe({ checkpoint: "gaps", local: ["unavailable"], independent: ["result"] });
ok(/Continue verified/u.test(gap) && /gap/iu.test(gap) && /revision/iu.test(gap) && /paths/iu.test(gap),
  "productive work cannot hide what the next reader still needs");
for (const proof of ["missing", "unavailable"]) {
  const other = proof === "missing" ? "unavailable" : "missing";
  for (const checkpoint of [undefined, "gaps"]) {
    const advice = observe({ proof, checkpoint });
    ok(advice.includes(proof) && !advice.includes(other) && /Continue verified/u.test(advice) &&
      /Hold only dependent steps/u.test(advice) && /Verify current authority at source for any fresh execution/u.test(advice) &&
      /original/iu.test(advice) && !/Try|Use the lease/u.test(advice),
      `proof ${proof} with checkpoint ${checkpoint ?? "omitted"} preserves execution and limits recovery to current authority`);
  }
}
const repair = prepare(partial.missing);
push();
const second = receive(fresh("second"), repair);
assert.deepEqual(receive(first, repair), second);
assert.deepEqual(second.readings, [2, 9, 4]);
assert.equal(Math.max(...second.readings), second.peak);
assert.equal(instrument.length, 0);
const saved = observe({ checkpoint: "saved" });
ok(/Continue verified/u.test(saved) && !/gap/iu.test(saved), "verified retrieval leaves no stale gap");
for (const work of ["stop", "uncertain"])
  ok(observe({ work, proof: "transient" }) === observe({ work }), "preservation never overrides " + work);
for (const proof of [["missing"], "<private>", "../private", null, ""]) {
  fs.writeFileSync(file, JSON.stringify({ ...due, proof }));
  const { problem } = run(args, { now: 0 });
  ok(problem && mended("FAIL: " + problem) && !problem.includes("private"), "refuse invalid proof observations without echo");
}
done("recovering a one-use measurement");
