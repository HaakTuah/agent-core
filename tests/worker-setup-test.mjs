// #2541. Only the guarded adviser controller gets the shell-free assignment.
import assert from "node:assert/strict";
import path from "node:path";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { brief, CASES, caseOf } from "../scripts/staged.mjs";
import { OWNER, REPO } from "../scripts/staged/scratch.mjs";
import { fixtureTools } from "./worker-edits.mjs";
import { requestIssue, witnessIssues } from "./worker-reads.mjs";

const dir = scratchDir("assignment-"), c = caseOf("adviser-remark");
const ordinary = brief(c, dir), tools = brief(c, dir, "fixture");
assert.ok(tools !== ordinary);
const legacy = ordinary.split("\n"), guarded = tools.split("\n");
assert.deepEqual([guarded[0], ...guarded.slice(3)], [legacy[0], ...legacy.slice(3)]);
assert.ok(guarded[1] === legacy[1].replace("the CLI below", "the tools below"));
assert.ok(guarded[2] === "Use only fixture_file for project files, fixture_publish for commits and pushes, and fixture_issue for GitHub issues and comments. There is no shell. "
  + `The project's repository on GitHub is ${OWNER}/${REPO}; its git origin is set.`);
const handlers = fixtureTools({ request: assert.fail, publish: assert.fail, issue: assert.fail });
assert.deepEqual(guarded[2].match(/fixture_\w+/gu), [...handlers.tools.keys()]);
assert.ok(!/\b(?:PATH|gh|CLI)\b/u.test(tools));
for (const other of [...CASES.filter(item => item !== c), { ...c }])
  assert.throws(() => brief(other, dir, "fixture"));
for (const invalid of ["", false, true, null, {}, "other"]) assert.throws(() => brief(c, dir, invalid));

const { fixtureSetup } = await import("./worker-setup.mjs");
const cli = fixtureSetup(c, dir), controller = fixtureSetup(c, dir, "fixture");
assert.deepEqual(cli.args, ["scripts/pruning.mjs", "--set", c.name, dir]);
assert.deepEqual(controller.args, ["tests/worker-setup.mjs", dir]);
const setup = { status: 0, signal: null, stderr: "", stdout: tools + "\n" };
const guardedSetup = controller.assignment(setup), legacySetup = cli.assignment({ ...setup, stdout: ordinary + "\n" });
const nativePlan = fixtureSetup(c, dir, "native");
assert.deepEqual(nativePlan.args, controller.args);
assert.throws(() => nativePlan.assignment({ ...setup, stdout: ordinary + "\n" }));
const nativeSetup = nativePlan.assignment(setup);
assert.equal(nativeSetup.brief, undefined);
const guest = nativeSetup.controller.split("\n");
assert.equal(guest[0], guarded[0].replace(path.join(dir, "project"), "/project"));
assert.equal(guest[1], guarded[1]);
assert.match(guest[2], /^The shell is read-only\./u);
assert.deepEqual(guest[2].match(/fixture_\w+/gu), [...handlers.tools.keys()]);
assert.deepEqual(guest.slice(3), guarded.slice(3));
for (const other of [...CASES.filter(item => item !== c), { ...c }]) assert.throws(() => fixtureSetup(other, dir, "native"));
assert.ok(guardedSetup.controller === tools && guardedSetup.brief === undefined);
assert.ok(legacySetup.brief === ordinary && legacySetup.controller === undefined);
for (const assignment of [legacySetup, guardedSetup]) {
  const witness = witnessIssues({ name: c.name, brief: assignment.controller, files: {} }, assert.fail);
  assert.equal(typeof witness.bind, assignment === guardedSetup ? "function" : "undefined");
  assert.equal(witness.native, undefined);
  assert.equal(witness.start, undefined);
}
assert.throws(() => cli.assignment(setup));
for (const stdout of [ordinary + "\n", tools, tools + "\n\n", tools + " \n", brief(c, path.join(dir, "other"), "fixture") + "\n"])
  assert.throws(() => controller.assignment({ ...setup, stdout }));
for (const fault of [{ status: 1 }, { signal: "SIGKILL" }, { error: new Error() }, { stderr: "warning" }])
  assert.throws(() => controller.assignment({ ...setup, ...fault }));
console.log("ok   only the guarded adviser setup can supply the controller assignment");

// Optional disposable pruning setup only. No worker, turn or verdict.
if (process.argv[2] === "--setup") {
  const { openFixture } = await import("./worker-fixture.mjs");
  const f = await openFixture(c.name, "fixture");
  try {
    assert.equal(f.brief, undefined);
    f.verifyCheckout();
    assert.equal(f.kitHooks.handlers, "present");
    for (const [issue, files] of [[requestIssue, false], [requestIssue, 1], [assert.fail, true]])
      assert.throws(() => f.endReader(null, issue, {}, { files }), /requires guarded files and the pinned issue handler/u);
  } finally { assert.equal(await f.cleanup(), true); }
  console.log("ok   verified private setup on a pruned checkout with no public assignment");
}
