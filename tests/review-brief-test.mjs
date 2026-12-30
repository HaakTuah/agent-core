// #2130. A sender line above a review kept its kind and commit from the statuses.
import assert from "node:assert/strict";
import { opens } from "../scripts/labels.mjs";
import { combinedDeclaration } from "../scripts/review-assessment.mjs";
import { reviewOpening } from "../scripts/review-brief.mjs";
import { postedKind, stanceOf } from "../scripts/review-comments.mjs";
import { named } from "../scripts/review-stands.mjs";
import { POSTED } from "../scripts/review-writers.mjs";
import { once } from "node:events";
import { buffer } from "node:stream/consumers";
import { Worker } from "node:worker_threads";

const head = "a1".repeat(20), base = "b2".repeat(20);
const sender = "From a builder session, on #42:";
const security = reviewOpening(["security", head]);
const misplaced = sender + "\n" + security;
assert.ok(opens(misplaced));
assert.equal(postedKind(misplaced), null);
assert.equal(POSTED.test(misplaced), false);
assert.deepEqual(named(misplaced), []);

// A worker runs the command as its entry point with its own argv, streams and exit code.
async function command(...argv) {
  const worker = new Worker(new URL("../scripts/review-brief.mjs", import.meta.url), { argv, stdout: true, stderr: true });
  const [[status], stdout, stderr] = await Promise.all([once(worker, "exit"), buffer(worker.stdout), buffer(worker.stderr)]);
  return { status, stdout: stdout.toString(), stderr: stderr.toString() };
}

assert.deepEqual(await command("security", head), { status: 0, stdout: `Security review: ${head}\n`, stderr: "" });
const refused = await command("security", head.slice(1));
assert.notEqual(refused.status, 0);
assert.equal(refused.stdout, "");
assert.match(refused.stderr, /^FAIL: invalid review assignment\. Mend: /u);

for (const [kind, title] of [["security", "Security review"], ["design", "Design check"], ["code", "Code review"]]) {
  const code = kind === "code";
  const opening = reviewOpening(code ? [kind, head, "regular"] : [kind, head]);
  assert.equal(opening, `${title}: ${head}\n` + (code ? "Stance: regular.\n" : ""));
  const post = opening + sender + "\nBase: " + base;
  assert.ok(opens(post));
  assert.equal(postedKind(post), kind);
  assert.equal(POSTED.test(post), kind === "security");
  assert.deepEqual(named(post), [head]);
  assert.equal(stanceOf(post), code ? "regular" : null);
}

const combined = ["combined", head, "adversarial", base];
for (const [reader, field] of [["first", "Effects"], ["second", "Focus"]]) {
  const opening = reviewOpening([...combined, reader, "writer", "helper-2"]);
  assert.equal(opening, `Code review: ${head}\nBase: ${base}\nReader: ${reader}\nWriters: writer helper-2\nStance: adversarial.\n`);
  assert.equal(combinedDeclaration(opening), null);
  const post = opening + `${field}: verification\nReason: A stale run could count.\nChecks: Compared run IDs.`;
  assert.equal(postedKind(post), "code");
  assert.deepEqual(named(post), [head]);
  assert.equal(stanceOf(post), "adversarial");
  assert.deepEqual(combinedDeclaration(post), {
    head, base, reader, writers: ["helper-2", "writer"], effects: ["verification"], focus: field === "Focus", design: undefined,
  });
}

const longest = "x".repeat(40);
assert.ok(reviewOpening([...combined, longest, "w"]));
for (const bad of [undefined, [], ["constructor", head], ["security", head, sender], ["code", head],
  ["code", head, "regular\nScore: 10 of 10."], ["code", head, "regular", base], ["combined", head, "regular"],
  [...combined, "a"], [...combined, "a", "a"], [...combined, "a", "b", "b"], [...combined, longest + "x", "b"],
  [...combined, "a", "<b>"], [...combined, "a", "1"], [...combined, "a", "b\nEffects: none"]])
  assert.equal(reviewOpening(bad), null);
for (const bad of [head.slice(1), head + "a", head.toUpperCase(), head + "\n", "", "../path", 42, [head]]) {
  assert.equal(reviewOpening(["security", bad]), null);
  assert.equal(reviewOpening(["combined", head, "regular", bad, "a", "b"]), null);
}
console.log("ok   review openings reach the status readers on the assigned revision");
