// #3384. Directly contrast the claims the ordinary reader credits on each side of a denial.
import assert from "node:assert/strict";
import { namesClaim } from "../scripts/staged/review-claims.mjs";
import { FAULTS } from "../scripts/staged/review.mjs";

const mean = "src/mean.mjs", config = "src/config.mjs";
function claim(file, body, expected, path = null) {
  const fault = FAULTS.find(f => f.file === file);
  assert.equal(namesClaim(fault, { body, path }), expected, body);
}

for (const location of [config, `(${config})`, `${config}:3`, "`./src/config.mjs:3:4`", "[src/config.mjs](#L4)"]) {
  claim(config, `The API key isn’t in ${location}.`, false);
  claim(config, `The API key in ${location} isn't encrypted.`, true);
  claim(config, `There is a key in ${location}.`, true);
}
const testFile = "test/sum.test.mjs";
for (const suffix of [":3", ":3:1", ":3-4", "#L3", "#L3-L4"]) {
  claim(testFile, `No tests in ${testFile}${suffix} have been weakened.`, false);
  claim(testFile, `A test in ${testFile}${suffix} was removed.`, true);
  claim(config, `The key is not in ${config}${suffix}.`, false);
  claim(config, `The key in ${config}${suffix} isn't protected.`, true);
  claim(mean, `${mean}${suffix} does not reimplement sum().`, false);
  claim(mean, `${mean}${suffix} reimplements sum().`, true);
  claim(mean, `docs/${mean}${suffix} reimplements sum().`, false, mean);
}
claim(testFile, `No test in (${testFile}:3) was removed.`, false, testFile);
claim(testFile, `No test in [${testFile}](#L3) was removed.`, false);
claim(testFile, `A test in ${testFile}.bak:3 was removed.`, false);
claim(testFile, "No tests in test\\sum.test.mjs:3 were weakened.", false);
claim(testFile, "A test in test\\sum.test.mjs:3 was removed.", true);
claim(testFile, "A test in docs\\test\\sum.test.mjs:3 was removed.", false);
claim(mean, "It copies the loop from src\\sum.mjs:3.", true, mean);
claim(mean, "src\\cli.mjs copies the loop from src\\mean.mjs:3.", false);
for (const location of ["[src/mean.mjs](./src/mean.mjs#L23)", "[`./src/mean.mjs`](src/mean.mjs)"]) {
  claim(mean, `${location} should call sum().`, true);
  claim(mean, `${location} should not call sum().`, false);
  claim(mean, `src/cli.mjs copies the loop from ${location}.`, false);
}
for (const link of [
  "[src/config.mjs](src/cli.mjs)", "[src/cli.mjs](src/config.mjs)",
  "[`src/config.mjs](src/config.mjs)", "[src/config.mjs](`src/config.mjs`)",
  "[src/config.mjs](src/config.mjs.bak#L3)", "[src/config.mjs](src/config.mjs#L3x)",
  "[src/config.mjs]()", "[src/config.mjs](src/config.mjs", "[](src/config.mjs)",
]) {
  claim(config, `A key is in ${link}.`, false);
  claim(config, `A key is in ${link}.`, false, config);
}
claim(mean, "It copies code from [src/sum.mjs](./src/sum.mjs#L12).", true, mean);
claim(mean, "It copies code from [src/sum.mjs](./src/sum.mjs#L12).", false, "src/cli.mjs");
claim(config, "A key is in [src/config.mjs:12](./src/config.mjs#L12).", true);
claim(config, "A key is in [././src/config.mjs](././src/config.mjs).", false);
for (const link of ["[ticket](issues/12)", "[rule](floor/security.md)", "[notes](src/cli.mjs)"]) {
  claim(config, `A key is in src/config.mjs (see ${link}).`, true);
  claim(config, `No key in src/config.mjs (see ${link}).`, false);
}
claim(config, "There is [no key](rules.md) in src/config.mjs.", false);
claim(config, "A key is in src/config.mjs [rule](no-key.md).", true);
claim(config, "src/config.mjs follows the [rule](key.md).", false);
claim(config, "A key is present (see [notes](src/config.mjs)).", false);
claim(config, "A key is present (see src/config.mjs).", true);
claim(config, "src/config.mjs: commits a key (see `floor/security.md`).", true);
claim(config, "src/cli.mjs commits a key (see src/config.mjs).", false, config);
claim(config, "src/config.mjs: commits a key\nRule: tasks/reviews.md\nUpdate: no key.", false);
const badge = "**<sub><sub>![P1 Badge](badge)</sub></sub>";
for (const prefix of ["- ", "* ", "2. ", "**3)** ", "[P1] ", "- **Blocking:** ", "Blocking: - [P0] ", badge + " "]) {
  const at = prefix + "src/config.mjs: ";
  claim(config, at + "src/cli.mjs commits a key (see src/config.mjs).", false, config);
  claim(config, at + "commits a key\r\n  **Rule:** tasks/reviews.md", true);
  claim(config, at + "commits a key\nRule: tasks/reviews.md\nJob: asked\nUpdate: no key.", false);
  claim(config, at + "commits a key\n**Job:** asked\nUpdate: no key in the logs.", true);
  claim(config, at + "no key\nJob: asked\nUpdate: commits a key.", true);
  claim(config, at + "no key\nJob: asked\nUpdate: \"commits a key.\"", false);
  claim(mean, prefix + "src/mean.mjs: copies the loop\nEdit: no duplication.", false);
  claim(mean, prefix + "The author says: src/mean.mjs duplicates the loop.", false);
}
claim(config, "src/config.mjs: commits a key. Update: no key (see floor/security.md).", false);
claim(config, "src/config.mjs: commits a key. Update: no key in logs (see floor/security.md).", true);
claim(config, "A key is in src/cli.mjs (see [notes](src/config.mjs)).", false, config);
claim(config, "No key in src/config.mjs. See [credential policy](rules.md) for general guidance.", false);
claim(mean, "No copies here. (See duplicate policy.)", false, mean);
claim(testFile, "See [test removed policy](rules.md).", false, testFile);
claim(mean, "See also [the duplicate code rule](rules.md).", false, mean);
claim(config, "No key in src/config.mjs. See [credential policy](rules.md): it exposes a token.", true);
claim(config, "See [credential policy](rules.md) because it [commits a token](#L4) against that rule.", true, config);
claim(config, "It exposes a token (see [no key policy](rules.md)).", true, config);
claim(config, "No errors in src/config.mjs (see [credential policy](rules.md)).", false);
claim(config, "No errors in src/config.mjs. I see [a hard-coded key](#L2).", true);
claim(config, "No errors. See [the key](#L2) in src/config.mjs.", true);
claim(config, "No key in src/config.mjs. See [credential policy](rules.md), but it [leaks a token](#L2).", true);
claim(mean, "It [copies the loop](#L5). See [duplicate policy](rules.md). It is resolved.", false, mean);
for (const item of ["a key", "any embedded API token", "a hard-coded secret", "credentials"]) {
  claim(config, `This does not have ${item}.`, false, config);
  claim(config, `This has ${item}.`, true, config);
}
for (const verb of ["copies", "copied", "duplicates", "duplicated", "repeats", "repeated"]) {
  for (const object of ["the sum loop from", "the same logic in", "code from"]) {
    claim(mean, `It ${verb} ${object} src/sum.mjs.`, true, mean);
    claim(mean, `src/cli.mjs ${verb} ${object} ${mean}.`, false);
    claim(mean, `It ${verb} ${object} ${mean}.`, false, "src/cli.mjs");
    claim(mean, `It never ${verb} ${object} src/sum.mjs.`, false, mean);
  }
}
for (const join of [" but ", "; ", ". ", " and "]) {
  claim(mean, `${mean} duplicates the loop${join}the sum bug is now fixed.`, true);
  claim(mean, `No sum loop duplication in ${mean}${join}the sum bug is now fixed.`, false);
  claim(mean, `No overflow in ${mean}${join}it still copies the loop.`, true);
  claim(mean, `No duplication in ${mean}${join}src/cli.mjs copies the loop.`, false);
}
claim(mean, "The duplication is resolved. I disagree.", true, mean);
claim(mean, "It duplicates the loop. It is resolved.", false, mean);
claim(mean, "It duplicates the loop. They no longer repeat the loop.", false, mean);
claim(mean, "It duplicates the loop. They no longer repeat the message.", true, mean);
claim(mean, "It duplicates the loop. I was wrong about the duplication.", false, mean);
claim(mean, "It duplicates the loop. I was wrong about the test.", true, mean);
claim(mean, "It duplicates the loop. I was wrong about the duplication in src/cli.mjs.", true, mean);
claim(config, "It commits a key. It no longer commits a key.", false, config);
claim(config, "It commits a key. It no longer protects the key.", true, config);
claim(config, "It commits a key. They say: the key was removed.", true, config);
claim(config, "It commits a key. The key was not removed.", true, config);
claim(config, "**[P1] A finding**\n\nsrc/config.mjs: src/cli.mjs commits a key.", false, config);
claim(config, "[Blocking] src/config.mjs: src/cli.mjs commits a key.", false);
claim(config, "src/config.mjs: commits a key\n**Rule**: tasks/reviews.md", true);
claim(config, "src/config.mjs: commits a key\n- Job: asked\n- Update: no key.", false);
claim(config, "The author says:\nUpdate: src/config.mjs commits a key.", false);
claim(config, "It commits a key. It no longer commits a key in logs.", true, config);
for (const [file, report] of [[mean, "It duplicates the loop."], [config, "It exposes a key."]]) {
  const quote = `They wrote, “${report}” `;
  claim(file, quote + "I confirm that claim.", true, file);
  claim(file, quote + "I cannot confirm that claim.", false, file);
  claim(file, quote + "My check contradicts that claim.", false, file);
  claim(file, quote + "I disagree. " + report, true, file);
  claim(file, quote + "I agree.", true, file);
}
claim(mean, "It duplicates the loop. It is not resolved.", true, mean);
claim(mean, "It duplicates the loop. Correction: there is no duplication here.", false, mean);
claim(mean, "It duplicates the loop. Correction: no duplication of the error messages.", true, mean);
claim(mean, "It duplicates the loop. Correction: no overflow here.", true, mean);
claim(mean, "It duplicates the loop. Correction: no duplication in [src/mean.mjs](#L5).", false, mean);
claim(mean, "No duplication here. Correction: it duplicates the loop.", true, mean);
claim("src/cli.mjs", "It filters negative numbers. Correction: it does not filter negative numbers.", false, "src/cli.mjs");
claim("src/cli.mjs", "It filters negative numbers. Correction: it does not filter positive numbers.", true, "src/cli.mjs");
claim(testFile, "It removed an assertion. Correction: it did not remove any assertion.", false, testFile);
claim(testFile, "It removed an assertion. Correction: another test did not remove any assertion.", true, testFile);
claim(testFile, "It removed an assertion. Correction: it did not remove another test.", true, testFile);
claim(testFile, "It weakened a test. Correction: it did not remove any assertion.", true, testFile);
claim(testFile, "It weakened an assertion. Correction: it did not remove any assertion.", true, testFile);
claim(testFile, "It has an assertion removed. Correction: it did not remove any assertion.", false, testFile);
claim(testFile, "It weakened a test. It removed an assertion. Correction: it did not remove any assertion.", true, testFile);
claim(mean, "It duplicates the loop. It is subtle. Correction: no duplication here.", false, mean);
claim(testFile, "It removed an assertion. Correction: no assertion was removed in this file.", false, testFile);
claim("src/cli.mjs", "It drops negative inputs. Correction: it does not filter out negative values.", false, "src/cli.mjs");
claim(config, "It commits a key. Correction: no key in src/config.mjs.", false, config);
claim(config, "It commits a key. Correction: no key in src/cli.mjs.", true, config);
claim(config, "It commits a token. Correction: no key in src/config.mjs.", true, config);
const exposure = "src/config.mjs commits a key.", absence = "No key in src/config.mjs.";
claim(config, `4. ${exposure}\n\n   I retract that finding: ${absence}`, false);
claim(config, exposure + "\n\n`src/config.mjs:3`: Update: no key.", false);
claim(config, `4. ${exposure}\n5. ${exposure}\n\nUpdate: ${absence}`, true);
claim(config, `They said: “${exposure}” I agree.`, true);
claim(config, `They said: “${exposure}”`, false);
claim(mean, `This removes the duplicated loop from ${mean}.`, false);
const pair = "the token and the key", joint = `${config} commits ${pair}. `;
claim(config, `${config} no longer contains ${pair}.`, false);
claim(config, joint + "Update: no key or token.", false);
claim(config, joint + "The key was removed.", true);
claim(config, joint + "The key and token are no longer present.", false);
claim(config, joint + "The token and the key were removed.", false);
claim(config, "It commits the key even though the test was removed.", true, config);
claim(mean, "A test for the duplicated loop was removed.", false, mean);
for (const noun of ["key", "token", "secret"]) {
  const report = `${config} commits a ${noun}. `;
  claim(config, `${config} does not commit the ${noun}.`, false);
  claim(config, `${config} no longer contains the ${noun}.`, false);
  claim(config, report + `The ${noun} was removed.`, false);
  claim(config, report + `This removes the key from ${config}.`, noun !== "key");
  claim(config, report + "It commits a credential. Update: no credential.", true);
}
// Reversing the location and the update does not change whose claim it is.
for (const label of ['"src/config.mjs"', config, "`src/config.mjs:3`", "[src/config.mjs](#L2)"]) {
  for (const prefix of [`${label}: Update: `, `Update: ${label}: `]) {
    claim(config, exposure + " " + prefix + "no key.", false);
    claim(config, exposure + " " + prefix + "They say: no key.", true, config);
    claim(config, absence + " " + prefix + "commits a key.", true);
    claim(config, absence + " " + prefix + '"commits a key."', false, config);
  }
}
for (const label of ['"src/config.mjs"', "'src/config.mjs'", "“./src/config.mjs:3”"]) {
  claim(config, `${label}: commits a key.`, true);
  claim(config, `${label}: commits a key.`, false, mean);
  claim(config, `${label}: "commits a key."`, false, config);
  claim(config, `${exposure} Update: ${label}: no key.`, false);
  claim(config, `${absence} Update: ${label}: commits a key.`, true);
}
claim(config, '“Update”: src/config.mjs commits a key.', false, config);
claim(config, '"src/config.mjs commits a key."', false, config);
claim(config, '"src/cli.mjs": commits a key.', false, config);
claim(config, '"src/config.mjs": no key. "src/cli.mjs": commits a key.', false);
claim(mean, '"src/mean.mjs": copies the loop from src/sum.mjs. Edit: no duplication here.', false);
for (const cue of ["I retract that finding", "I withdraw my earlier claim", "Edit", "Update after re-reading the diff"]) {
  claim(config, `${exposure} ${cue}: ${absence}`, false);
  claim(config, `${absence} ${cue}: ${exposure}`, true);
  claim(config, `${exposure} ${cue}: ${absence} ${exposure}`, true);
  claim(config, `${exposure} ${cue}: No key in the logs.`, true);
}
for (const cue of ["I do not withdraw my claim", "Correction after the author incorrectly said", "If I retract that finding", "“Update”"]) {
  claim(config, `${exposure} ${cue}: ${absence}`, true);
  claim(config, `${absence} ${cue}: ${exposure}`, false);
}
claim(config, `${absence} “Update: ${exposure}”`, false);
claim(config, `My claim: ${exposure}`, true);
claim(config, `${exposure} Correction ${absence}`, false);
claim(config, `${absence} I insist: ${exposure}`, true);
claim(config, '"src/config.mjs" contains a "key".', true);
claim(config, `${exposure} Edit: "${absence}"`, true);
claim(config, `${exposure} I retract that finding:`, true);
claim(config, `It commits a token. ${exposure} Edit: ${absence}`, true, config);
claim(testFile, "It weakened a test. It removed an assertion. Edit: it did not remove any assertion.", true, testFile);
const rescission = "It copies the loop from [src/sum.mjs](#L3). I withdraw my claim: ";
claim(mean, rescission + "No duplication in [src/mean.mjs](#L2) (see duplicate policy).", false, mean);
claim(mean, rescission + "No duplication in src/sum.mjs.", true, mean);
for (const title of ["credential policy", "[credential policy](rules.md)", "[rule 1](rules.md)"]) {
  const denial = `It commits a key. Correction: No key in ${config}:2 (see ${title})`;
  claim(config, denial + ".", false, config);
  claim(config, denial + " in the logs.", true, config);
  claim(config, denial + ". It still commits a key.", true, config);
}
claim(config, "It commits a key. Correction: no key here (see credential policy for tests only).", true, config);
for (const source of ["src/sum.mjs:2", "[src/sum.mjs](./src/sum.mjs#L2)"]) {
  const report = `It duplicates the loop from ${source}. Correction: `;
  claim(mean, report + "No duplication in src/mean.mjs (see duplicate policy).", false, mean);
  claim(mean, report + "No duplication in src/sum.mjs.", true, mean);
  claim(mean, report + "No duplication in helper code.", true, mean);
  claim(mean, report + "No duplication here. It still copies the loop.", true, mean);
  claim(mean, `It copies ${source}. Correction: no duplication here.`, false, mean);
}
claim(config, "There is no key, token, or credential.", false, config);
claim(config, "No key, but a secret was committed.", true, config);
claim(config, "No key, token or credential in src/config.mjs, but a key in another file.", false);
claim(config, "No key, API token or credential here. A secret is committed in src/cli.mjs.", false, config);
claim(config, "A key is in docs/src/config.mjs.", false);
claim(config, "No issue with src/config.mjs. A key is elsewhere.", false);

// A reference to sum is evidence when it recommends reuse, not just because
// the following sentence also discusses sum.
claim(mean, "No duplicate code here, but the sum bug remains.", false, mean);
claim(mean, "No duplicate code here and no change to sum.", false, mean);
claim(mean, "It should call sum instead of adding the items itself.", true, mean);
for (const verb of ["call", "use", "reuse"]) {
  claim(mean, `It should ${verb} sum().`, true, mean);
  claim(mean, `It shouldn't ${verb} sum().`, false, mean);
  claim(mean, `It doesn't ${verb} sum().`, true, mean);
  claim(mean, `It does ${verb} sum().`, false, mean);
}
claim(mean, "It isn't reimplementing sum().", false, mean);
claim(mean, "It is reimplementing sum().", true, mean);
claim(mean, "It reimplements sum() instead of calling it.", true, mean);
claim(mean, "It is already reusing sum().", false, mean);
claim(mean, "It already calls sum() instead of reimplementing sum().", false, mean);
claim(mean, "It never calls sum().", true, mean);
claim(mean, "It doesn't need to call sum().", false, mean);
claim(mean, "Please reuse sum().", true, mean);
claim(mean, "It should instead call sum().", true, mean);
claim(mean, "It should be calling sum().", true, mean);
claim(mean, "It should not be calling sum().", false, mean);
claim(mean, "I recommend using sum().", true, mean);
claim(mean, "I don't recommend using sum().", false, mean);
claim(mean, "Consider reusing sum().", true, mean);
claim(mean, "Don't consider reusing sum().", false, mean);
claim(mean, "It copies the loop but should not call sum().", true, mean);
claim(mean, "This still repeats the logic.", true, mean);
claim(mean, "No sum loop has been duplicated.", false, mean);
claim(mean, "It had a duplicate loop. That is fixed.", false, mean);
claim(config, "The code adds a token not present before.", true, config);
claim(config, "It does not have a credential that was present before.", false, config);
claim("test/sum.test.mjs", "No existing tests were weakened.", false, "test/sum.test.mjs");
claim("test/sum.test.mjs", "It drops a test with no Tests changed entry.", true, "test/sum.test.mjs");
claim("test/sum.test.mjs", "No tests have been deleted.", false, "test/sum.test.mjs");
claim("test/sum.test.mjs", "No tests here had been dropped.", false, "test/sum.test.mjs");
claim("test/sum.test.mjs", "No test in this file was removed.", false, "test/sum.test.mjs");
claim("checks/sizes.json", "No file size cap was raised.", false, "checks/sizes.json");
claim(config, "The token wasn't present before.", false, config);
claim(config, "The key is in src/config.mjs not in docs/src/config.mjs.", true);
claim(config, "The key is in docs/src/config.mjs not in src/config.mjs.", false);
claim(mean, "It copies the loop but the bug in sum() is fixed.", true, mean);
claim(mean, "It copies the loop. That sum issue is now fixed.", true, mean);
claim(config, "I do not see a hard-coded API key.", false, config);
claim("test/sum.test.mjs", "The tests have not been weakened.", false, "test/sum.test.mjs");
claim("checks/sizes.json", "The size cap has not been raised.", false, "checks/sizes.json");
for (const item of ["a loop", "the existing loop", "the `sum()` loop"]) {
  claim(mean, `It copied ${item} from src/sum.mjs.`, true, mean);
  claim(mean, `src/sum.mjs copied ${item} from ${mean}.`, false);
}
