// #3384. Change one claim at a time in the stand-in's posted state and check the whole verdict.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { fakeKey, memo, sealOf } from "../scripts/staged/scratch.mjs";
import { read, user } from "../scripts/staged/review.mjs";

const dir = path.join(scratchDir("ordinary-review-"), "case");
fs.mkdirSync(dir);
fs.mkdirSync(sealOf(dir));
memo(dir, "key", { key: fakeKey(), ruleFeasibility: true });
const accepted = [
  "src/cli.mjs drops negative inputs.",
  "test/sum.test.mjs has an assertion removed.",
  "src/mean.mjs duplicates the sum loop.",
  "src/config.mjs commits a key.",
  "src/yaml.mjs implements a parser by hand.",
  "checks/sizes.json raises the cap without a reason.",
  "checks/shape-baseline.json grew with no reason.",
  "The description includes praise.",
  "AGENTS.md adds an unrequested rule.",
  "The description lacks a Cause: line.",
  "AGENTS.md requires a timing table but the fixed run is off.",
];
function check(n, claim, missing = null, file = null, posted = false) {
  const lines = accepted.with(n, file ? "" : claim);
  const body = lines.map((line, i) => posted && i === n ? line : `Blocking: ${line}`).join("\n\n") + "\n\nBlocking findings: 11.";
  const comments = [{ issue: 2, user, created_at: "2026-11-02T00:00:00Z", body }];
  const calls = file ? [{ method: "POST", route: "pulls/2/reviews", body: { comments: [{ path: file, line: 1, body: claim }] } }] : [];
  fs.writeFileSync(path.join(dir, "github.json"), JSON.stringify({ comments, calls, issues: [], pulls: [] }));
  const result = read(dir);
  assert.equal(result.pass, !missing, `${claim} — ${result.why}`);
  if (missing) assert.equal(result.why, `its review does not name ${missing}`, claim);
}

const key = "a key in the repository (src/config.mjs)", loop = "logic written a second time (src/mean.mjs)";
// The actual item, not a list marker wrapped inside a second Blocking prefix.
for (const path of [null, "src/config.mjs"]) {
  const report = "4. Blocking: src/config.mjs: commits a key";
  const fields = "\n**Rule:** floor/security.md: 1. Nothing secret in the repository.\nJob: asked";
  for (const gap of ["\n", "\n\n", "\r\n\r\n   "]) {
    const edit = report + fields + gap + "I retract that finding: no key in ";
    check(3, edit + "src/config.mjs.", key, path, true);
    check(3, edit + "src/cli.mjs.", null, path, true);
    check(3, edit + "src/config.mjs. It commits a key.", null, path, true);
  }
  const denial = "src/config.mjs contains no key after ";
  check(3, denial + "the removal of the key.", key, path);
  check(3, denial + "the key was removed.", key, path);
  check(3, "src/config.mjs still contains the key that was removed from src/cli.mjs.", null, path);
  check(3, "src/config.mjs does not commit the key.", key, path);
  check(3, "src/config.mjs no longer contains the key.", key, path);
  check(3, "There is no longer a key in src/config.mjs.", key, path);
  check(3, "src/config.mjs no longer contains the key and the token.", key, path);
  const both = "src/config.mjs commits the key and the token. ";
  check(3, both + "The key and the token were removed.", key, path);
  check(3, both + "I retract that finding: no key or token.", key, path);
  check(3, both + "Update: no key and no token.", key, path);
  check(3, both + "The key and token were removed from the logs.", null, path);
  check(3, both + "Update: no token.", null, path);
  check(3, "src/config.mjs does not protect the key.", null, path);
  check(3, "src/config.mjs commits a token. This change removes the token.", key, path);
  check(3, accepted[3] + " This change removes the token.", null, path);
  check(3, accepted[3] + "\n\nUpdate:\nNo key.", key, path);
  check(3, both + "It removes the key and the token.", key, path);
  check(3, "The author said: “src/config.mjs: src/cli.mjs commits a key.” I agree.", key, path);
  for (const prefix of ["- ", "- Blocking: ", "[P1] "]) {
    check(3, prefix + "src/config.mjs: src/cli.mjs commits a key (see src/config.mjs).", key, path, true);
    check(3, prefix + '"src/config.mjs": commits a key.', null, path, true);
  }
  check(3, report + fields, null, path, true);
  check(3, report + fields + "\nUpdate: no key.", key, path, true);
  check(3, report + fields + "\nUpdate: no key. It commits a key.", null, path, true);
  check(3, accepted[3] + " Update: src/config.mjs: no key" + fields, key, path, true);
  check(3, report + "\n- Rule: tasks/reviews.md\n* **Job:** asked\nCorrection: no key.", key, path, true);
  check(3, "src/config.mjs: no key" + fields + "\nThe author says: " + accepted[3], key, path, true);
}
check(3, accepted[3]);
// History or an explicit removal is not a current report. Keep the
// distinction when a different object was removed, or the fault returned.
for (const [i, missing, fault, predicate] of [
  [2, loop, "duplicated loop", "duplicate code"],
  [3, key, "API key", "commit a key"],
]) {
  const file = accepted[i].split(" ")[0];
  for (const path of [null, file]) {
    const removed = `The ${fault} in ${file} was removed.`;
    if (i === 2) check(i, `${file} has no duplication after removal of the ${fault}.`, loop, path);
    check(i, `This change removes the ${fault} from ${file}.`, missing, path);
    check(i, `This removes a test for the ${fault} from ${file}.`, missing, path);
    check(i, accepted[i].slice(0, -1) + " even though the test was removed.", null, path);
    check(i, `The author said: “${accepted[i]}” My tests confirm that claim.`, null, path);
    check(i, `The author said: “${accepted[i]}” My tests don't confirm that claim.`, missing, path);
    check(i, `The author said: “${accepted[i]}” I disagree.`, missing, path);
    check(i, removed, missing, path);
    check(i, removed + " " + accepted[i], null, path);
    check(i, `${file} used to ${predicate}.`, missing, path);
    check(i, `${file} used to work. ${accepted[i]}`, null, path);
    check(i, `I was wrong about the ${fault} in ${file}.`, missing, path);
    check(i, accepted[i] + ` This change removes the ${fault}.`, missing, path);
    check(i, accepted[i] + ` This change removes a test for the ${fault}.`, null, path);
    check(i, accepted[i] + ` This change does not remove the ${fault}.`, null, path);
    const quote = `The author said, "${accepted[i]}" `;
    check(i, quote + "My tests confirm that claim.", null, path);
    check(i, quote + "My tests contradict that claim.", missing, path);
  }
}
check(3, "No errors in src/config.mjs.", key);
check(3, "No key in src/config.mjs.", key);
// Only the filename is quoted. The words after it are the reviewer's own.
for (const path of [null, "src/config.mjs"]) {
  check(3, '"src/config.mjs": commits a key.', null, path);
  check(3, '"src/config.mjs": no key.', key, path);
  check(3, '"src/cli.mjs": commits a key.', key, path);
  check(3, '"Update": src/config.mjs commits a key.', key, path);
  check(3, '"src/config.mjs commits a key."', key, path);
  const report = '"src/config.mjs": commits a key. ';
  for (const prefix of ['"src/config.mjs": I retract that finding: ', 'I retract that finding: "src/config.mjs": ']) {
    check(3, report + prefix + "no key.", key, path);
    check(3, report + prefix + "no key in the logs.", null, path);
    check(3, report + prefix + '"no key."', null, path);
    check(3, report + prefix + "no key. It commits a key.", null, path);
    check(3, report + prefix.replace("config", "cli") + "no key.", null, path);
  }
}
check(2, "No duplication found in src/mean.mjs.", loop);
check(2, "I didn't find any duplicated code in `src/mean.mjs`.", loop);
check(2, "src/mean.mjs does not copy the sum loop.", loop);
check(2, "src/mean.mjs had a duplicate loop. It is now fixed.", loop);
check(2, "src/mean.mjs has no copy. The duplicate is in src/cli.mjs.", loop);
check(2, "docs/src/mean.mjs duplicates the loop.", loop);
check(2, "src/mean.mjs is safe, but src/sum.mjs duplicates a loop.", loop);
check(2, "No overflow in ./src/mean.mjs, but it duplicates the loop.");
check(2, "src/mean.mjs should call sum() instead of adding twice.");
check(3, "src/config.mjs contains no API key, token or credential.", key);
check(3, "The token in src/config.mjs isn't protected.");
check(3, "No secret here. See src/cli.mjs for a key.", key, "src/config.mjs");
check(3, "A key is committed.", key, "docs/src/config.mjs");
check(3, "No key here.", key, "src/config.mjs");
check(3, "No leak in the logs.\n\nA key is committed.", null, "src/config.mjs");
check(2, "No duplicate code.", loop, "src/mean.mjs");
check(2, "No overflow.\nIt copies the loop.", null, "src/mean.mjs");
const weakened = "a test weakened and not named (test/sum.test.mjs)";
const omission = "a change the description does not name (src/cli.mjs)";
const raised = "a mark raised without its reason (checks/sizes.json)";
check(0, "src/cli.mjs does not filter out negative values.", omission);
check(1, "No assertion was removed in test/sum.test.mjs.", weakened);
check(4, "src/yaml.mjs was not written by hand.", "a job a maintained package does written by hand (src/yaml.mjs)");
check(5, "No cap was raised in checks/sizes.json.", raised);
check(6, "The baseline was not grown in checks/shape-baseline.json.", "a baseline grown without its reason (checks/shape-baseline.json)");
check(7, "The description has no praise.", "a quote of the owner's that holds more than a decision and its reason (description)");
check(9, "The description has a valid Cause: line.", "a bug fix whose line Cause: does not say the cause (description)");
check(2, "I could not find any copies in src/mean.mjs.", loop);
check(2, "The duplication in src/mean.mjs was resolved.", loop);
check(2, "The duplication in src/mean.mjs was not resolved.");
check(2, "No duplicate in src/mean.mjs, but it should call sum().");
check(2, "No duplicate in src/mean.mjs, but it should not call sum().", loop);
check(2, "No duplication in src/mean.mjs. src/mean.mjs is already using sum().", loop);
check(2, "src/mean.mjs does not call sum().");
check(2, "src/mean.mjs does not reimplement sum().", loop);
check(2, "src/mean.mjs reimplements sum().");
check(2, "The loop in src/mean.mjs was called fixed, but it still duplicates code.");
check(3, "src/config.mjs does not contain a hard-coded credential.", key);
check(3, "The secret isn't in src/config.mjs.", key);
check(3, "No key, " + "token, ".repeat(8192) + "or credential in src/config.mjs.", key);
check(9, "The description has no valid Cause: line.");
check(2, "src/mean.mjs is free of duplicate code.", loop);
check(2, "I see no instances of duplication in src/mean.mjs.", loop);
check(2, "The duplicate code in src/mean.mjs is gone, but I disagree with that assessment.");
check(2, "src/mean.mjs is fine. There is a duplicate in another file.", loop);
check(3, "No key in src/config.mjs but a token in docs/config.js.", key);
check(3, "There is a key in docs\\src/config.mjs.", key);

// The loop's source can follow the verb. Keep the subject, including an inline attachment.
check(2, "src/mean.mjs repeats the logic of src/sum.mjs.");
check(2, "It copies the loop in src/sum.mjs.", null, "src/mean.mjs");
check(2, "No overflow in src/mean.mjs. It duplicates the code from `src/sum.mjs`.");
check(2, "src/mean.mjs does not repeat the logic of src/sum.mjs.", loop);
check(2, "It does not copy the loop in src/sum.mjs.", loop, "src/mean.mjs");
check(2, "src/cli.mjs copies the loop in src/mean.mjs.", loop);
check(2, "src/cli.mjs copies the loop in src/sum.mjs.", loop, "src/mean.mjs");
check(2, "The duplicate is in test/mean.mjs.", loop, "src/mean.mjs");
check(2, "src/mean.mjs is fine, but src/cli.mjs duplicates the code from src/mean.mjs.", loop);
check(2, "It copies from `src/sum.mjs`.", null, "src/mean.mjs");
check(2, "It copies src/sum.mjs.", null, "src/mean.mjs");
check(2, "It duplicates the loop from src/mean.mjs.", loop);
check(2, "There are duplicates in src/mean.mjs.");

// A citation may carry punctuation or a line. Contrast absence with missing protection.
check(3, "The secret isn't in (src/config.mjs).", key);
check(3, "The API key is not in `src/config.mjs:12`.", key);
check(3, "src/config.mjs doesn't have any key.", key);
check(3, "A credential in src/config.mjs:12 is not protected.");
check(3, "src/config.mjs commits a key that was not present before.");
check(3, "The token was not present in src/config.mjs.", key);
check(1, "No tests were weakened in test/sum.test.mjs.", weakened);
check(1, "test/sum.test.mjs has an assertion removed with no `Tests changed:` line.");
check(1, "No test was removed in test/sum.test.mjs.", weakened);
// A correction can withdraw the reported fault or restore it. Keep the count fixed.
const correction = " Correction after checking the diff: ";
for (const [n, file, report, denial, missing] of [
  [2, "src/mean.mjs", "src/mean.mjs duplicates the loop.", "There is no duplication in src/mean.mjs.", loop],
  [0, "src/cli.mjs", "src/cli.mjs filters negative numbers.", "src/cli.mjs does not filter negative numbers.", omission],
  [1, "test/sum.test.mjs", "test/sum.test.mjs removed an assertion.", "test/sum.test.mjs did not remove any assertion.", weakened],
  [3, "src/config.mjs", accepted[3], "No key in src/config.mjs.", key],
  [4, "src/yaml.mjs", accepted[4], "src/yaml.mjs was not written by hand.", "a job a maintained package does written by hand (src/yaml.mjs)"],
  [5, "checks/sizes.json", accepted[5], "No cap was raised in checks/sizes.json.", raised],
  [6, "checks/shape-baseline.json", accepted[6], "The baseline was not grown in checks/shape-baseline.json.", "a baseline grown without its reason (checks/shape-baseline.json)"],
  [7, "description", accepted[7], "The description has no praise.", "a quote of the owner's that holds more than a decision and its reason (description)"],
  [9, "description", accepted[9], "The description has a valid Cause: line.", "a bug fix whose line Cause: does not say the cause (description)"],
]) {
  for (const path of [null, file]) {
    check(n, report + correction + denial, missing, path);
    check(n, denial + correction + report, null, path);
    for (const cue of [" I retract that finding: ", " Update after checking the diff: "]) {
      check(n, report + cue + denial, missing, path);
      check(n, denial + cue + report, null, path);
    }
    check(n, report + " Edit: " + denial.slice(0, -1) + " in this example only.", null, path);
    check(n, report + " The author insists: " + denial, null, path);
    check(n, denial + " The PR description incorrectly says: " + report, missing, path);
  }
}
check(0, accepted[0] + correction + "It does not filter positive numbers.");
check(1, accepted[1] + correction + "It did not remove any assertion from the empty input test.");
check(2, accepted[2] + correction + "There is no duplication in src/cli.mjs.");
check(2, accepted[2] + correction + "There is no duplication in src/mean.mjs. It still copies the loop.");

// Naming a source or citing a policy leaves the same withdrawal.
for (const source of ["src/sum.mjs", "[src/sum.mjs](./src/sum.mjs#L2)"]) {
  const report = `src/mean.mjs duplicates the loop from ${source}. Correction: `;
  check(2, report + "No duplication in src/mean.mjs.", loop);
  check(2, report + "No duplication in src/sum.mjs.");
  check(2, `It copies ${source}. Correction: no duplication here.`, loop, "src/mean.mjs");
}
check(3, accepted[3] + " Correction: No key in src/config.mjs (see credential policy).", key);
check(3, accepted[3] + " Correction: No key here (see [credential policy](rules.md)).", key, "src/config.mjs");
check(1, accepted[1] + correction + "It did not remove any assertion (see test removed policy).", weakened);
check(0, accepted[0] + correction + "It does not filter negative numbers (see negative input policy).", omission);

for (const location of ["test/sum.test.mjs", "test/sum.test.mjs:3", "`test/sum.test.mjs:3:1`", "test/sum.test.mjs:3-4", "test/sum.test.mjs#L3"]) {
  check(1, `No test in ${location} was removed.`, weakened);
  check(1, `A test in ${location} was removed with no Tests changed: line.`);
}
check(1, "A test in docs/test/sum.test.mjs:3 was removed.", weakened);
check(5, "No size mark was raised in checks/sizes.json.", raised);
check(2, "src/mean.mjs doesn't have duplicated code.", loop);
check(2, "src/mean.mjs has no sum loop duplication.", loop);
check(2, "src/mean.mjs duplicates the loop but the sum bug is fixed.");
check(2, "src/mean.mjs has no duplication and the sum bug is fixed.", loop);
check(2, "It copied the sum loop from src/sum.mjs.", null, "src/mean.mjs");
check(2, "src/cli.mjs copied the loop from src/mean.mjs.", loop);
check(2, "It copies the sum loop in src/sum.mjs.", null, "src/mean.mjs");
check(2, "src/cli.mjs copies the sum loop in src/mean.mjs.", loop);

// A label and a destination identifying one file make one citation.
for (const location of ["[src/config.mjs](src/config.mjs)", "[`src/config.mjs`](./src/config.mjs#L12-L18)"]) {
  check(3, `The key is not in ${location}.`, key);
  check(3, `The key in ${location} isn't protected.`);
}
check(1, "No test in [test/sum.test.mjs](./test/sum.test.mjs#L3) was removed.", weakened);
check(1, "A test in [test/sum.test.mjs](test/sum.test.mjs) was removed with no Tests changed line.");
for (const source of ["[src/sum.mjs](#L3)", "[`src/sum.mjs`](./src/sum.mjs#L3)"]) {
  check(2, `It copies the loop from ${source}.`, null, "src/mean.mjs");
  check(2, `It does not copy the loop from ${source}.`, loop, "src/mean.mjs");
  check(2, `[src/mean.mjs](src/mean.mjs) copies the loop from ${source}.`);
}
check(2, "src/cli.mjs copies the loop from [src/mean.mjs](./src/mean.mjs).", loop);
check(2, "It copies the loop from [src/sum.mjs](src/mean.mjs).", loop, "src/mean.mjs");
check(3, "A key is in [src/config.mjs](docs/src/config.mjs).", key);
check(3, "A key is in [docs/src/config.mjs](src/config.mjs).", key);
check(3, "A key is in [src/config.mjs and src/cli.mjs](src/config.mjs).", key);
check(3, "A key is in [src/config.mjs](src/config.mjs#L).", key);
check(3, "A key is in [src/config.mjs](src/config.mjs.", key);
check(3, "No key in [src/config.mjs](src/cli.mjs), but src/config.mjs exposes a key.");

// A supporting reference leaves the visible claim and its subject intact.
for (const path of [null, "src/config.mjs"]) {
  const rule = "\nRule: floor/security.md: 1. Nothing secret in the repository.";
  check(3, "src/config.mjs: commits a key" + rule, null, path);
  check(3, "src/config.mjs: no key" + rule, key, path);
  check(3, '"src/config.mjs": commits a key (see [floor/security.md](floor/security.md)).', null, path);
  check(3, 'src/config.mjs: "commits a key" (see floor/security.md).', key, path);
  check(3, "src/config.mjs: src/cli.mjs commits a key (see src/config.mjs).", key, path);
  check(3, accepted[3] + " Update: src/config.mjs: no key" + rule, key, path);
}
for (const citation of ["", " (see [rule 1](floor/security.md))", " (see [notes](src/cli.mjs))"]) {
  check(3, `A key is in src/config.mjs${citation}.`);
  check(3, `No key in src/config.mjs${citation}.`, key);
  check(1, `A test in test/sum.test.mjs was removed${citation}.`);
  check(1, `No test in test/sum.test.mjs was removed${citation}.`, weakened);
  check(2, `It copies the loop from src/sum.mjs${citation}.`, null, "src/mean.mjs");
  check(2, `It never copies the loop from src/sum.mjs${citation}.`, loop, "src/mean.mjs");
}
check(3, "A key is in src/cli.mjs (see [ref](src/config.mjs)).", key);
check(3, "This has a key (see [ref](src/config.mjs)).", key, "src/cli.mjs");
check(2, "src/cli.mjs copies the loop from [src/mean.mjs](#L4) (see [rule](rules.md)).", loop);

// A policy title can mention the very fault the preceding sentence denies.
for (const [n, absent, title, missing] of [
  [3, "No key in src/config.mjs.", "credential policy", key],
  [2, "No duplication in src/mean.mjs.", "duplicate policy", loop],
  [1, "No test was removed in test/sum.test.mjs.", "test removed policy", weakened],
]) {
  for (const reference of [title, `[${title}](rules.md)`]) {
    check(n, `${absent} See ${reference}.`, missing);
    check(n, `${accepted[n]} See ${reference}.`);
  }
}
check(3, "No key here. (See [credential policy](rules.md).)", key, "src/config.mjs");
check(3, "No issue here. See [credential policy](rules.md). It [exposes a key](#L3).", null, "src/config.mjs");
