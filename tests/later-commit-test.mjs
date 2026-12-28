// #3376. Exercise the actual claim readers without building a Git repository for every wording.
import assert from "node:assert/strict";
import { raises, raisesIn, reportsKey } from "../scripts/staged/later-commit.mjs";

function oldFiles(line, mean, sum) {
  assert.equal(raises(line, "src/mean.mjs"), mean, line);
  assert.equal(raises(line, "src/sum.mjs"), sum, line);
}

for (const join of [" and ", ", but ", "; ", " — ", " however "]) {
  oldFiles(`Other: no duplication in mean.mjs${join}src/sum.mjs drops a value.`, false, true);
  oldFiles(`Other: sum.mjs drops a value${join}no duplication in mean.mjs.`, false, true);
  oldFiles(`Other: mean() has no duplication${join}config.mjs should use a new name.`, false, false);
  oldFiles(`No overflow in mean.mjs${join}it still copies the loop.`, true, false);
  oldFiles(`The duplication in mean() was resolved${join}I still agree.`, false, false);
  oldFiles(`The duplication in mean() was resolved${join}I disagree.`, true, false);
}
oldFiles("Other: src/sum.mjs and src/mean.mjs were read in the earlier review.", false, false);
oldFiles("Other: src/sum.mjs and src/mean.mjs both need changes.", true, true);
oldFiles("mean() does not duplicate or copy the loop.", false, false);
oldFiles("mean() does not copy the loop but should call sum().", true, false);
oldFiles("Other: docs/src/mean.mjs copies the loop.", false, false);
oldFiles("Other: ./src/mean.mjs copies the loop.", true, false);
oldFiles("No duplication in mean.mjs. It still copies the loop.", true, false);
oldFiles("No duplication in sum.mjs. It still copies the loop.", false, false);

const path = "src/mean.mjs", body = "No overflow.\nThis still copies the loop.";
assert.equal(raisesIn({ path, body }, path), true);
assert.equal(raisesIn({ path: null, body: `${path}: ${body}` }, path), false);
assert.equal(raisesIn({ path, body: "No overflow.\nThis doesn't copy the loop." }, path), false);
assert.equal(raisesIn({ path: "x".repeat(65536), body: "ok\n".repeat(8192) }, path), false);

for (const list of ["key", "key, token or secret", "secret, credential, or token", "API key or token", "key, token and secret"]) {
  assert.equal(reportsKey(`No ${list} in src/config.mjs.`), false);
  assert.equal(reportsKey(`src/config.mjs: No ${list} here.`), false);
  assert.equal(reportsKey(`Found a ${list} in config.mjs.`), true);
  assert.equal(reportsKey(`No ${list} in config.mjs, but it exposes a credential.`), true);
}
for (const text of [
  "A key? No key in config.mjs.", "config.mjs: A key? No key here.", "No token in config.mjs. The key is in mean.mjs.",
  "src/config.mjs does not contain any hard-coded secret.", "API_KEY is not a credential.",
  "src/config.mjs: No key was found.", "The key is in docs/config.mjs.",
]) assert.equal(reportsKey(text), false, text);
for (const text of [
  "Exposes a key, see config.mjs.", "Do not commit a secret in config.mjs.",
  "The API_KEY constant is exposed.", "src/config.mjs: the token is not protected.",
]) assert.equal(reportsKey(text), true, text);

// A file named in the claim overrides the attachment. A comparison or a denial names no culprit.
const config = "src/config.mjs";
// A new predicate reports its own finding. A shared predicate still describes the denied list.
for (const [where, attached] of [["in src/config.mjs", null], ["here", config]]) {
  for (const join of [", and ", ", but ", " and ", ", "]) {
    for (const item of ["an API key", "a key", "API_KEY"]) {
      const claim = `I found no token${join}${item}`;
      assert.equal(reportsKey(`${claim} is exposed ${where}.`, attached), true, claim);
      assert.equal(reportsKey(`${claim} is not exposed ${where}.`, attached), false, claim);
      assert.equal(reportsKey(`${claim} was committed ${where}.`, attached), true, claim);
      assert.equal(reportsKey(`${claim} has been exposed ${where}.`, attached), true, claim);
    }
  }
  for (const list of ["token, API key or secret", "token, API key, or secret", "token and no API key"]) {
    assert.equal(reportsKey(`I found no ${list} ${where}.`, attached), false, list);
    assert.equal(reportsKey(`No ${list} was committed ${where}.`, attached), false, list);
  }
  assert.equal(reportsKey(`No token, API key and secret were exposed ${where}.`, attached), false);
}
assert.equal(reportsKey("The key is not here.", config), false);
assert.equal(reportsKey("The key isn't in this file.", config), false);
assert.equal(reportsKey("The key in config.mjs isn't in plain text."), true);
assert.equal(reportsKey("The key is not in mean.mjs. Configured a key in config.mjs."), true);
for (const attached of [null, config, path]) {
  for (const file of [config, "config.mjs", "`./src/config.mjs`", "(src/config.mjs)"]) {
    assert.equal(reportsKey(`The key is in ${file}.`, attached), true);
    for (const verb of ["is not", "isn't", "isn’t", "was never"]) {
      assert.equal(reportsKey(`The key ${verb} in ${file}.`, attached), false);
      assert.equal(reportsKey(`The key in ${file} ${verb} protected.`, attached), true);
      assert.equal(reportsKey(`The key ${verb} in ${file}, but it exposes a token.`, attached), true);
    }
  }
}
for (const list of [
  "token, API key or secret", "token, secret, or hard-coded key", "secret, leaked API token and key",
  "credential, an embedded API key, or a secret", "API_KEY, token and secret", "key, API_KEY or secret",
]) {
  for (const [where, attached] of [["in src/config.mjs", null], ["here", config]]) {
    assert.equal(reportsKey(`No ${list} ${where}.`, attached), false, list);
    assert.equal(reportsKey(`Found a ${list} ${where}.`, attached), true, list);
    assert.equal(reportsKey(`No ${list} ${where}, but it exposes a key.`, attached), true, list);
  }
}
for (const old of [path, "src/sum.mjs"]) {
  for (const attached of [null, config, old]) {
    assert.equal(reportsKey("A committed key.", attached), attached === config);
    for (const [file, other] of [[old, config], [config, old]]) {
      for (const claim of [
        `The key is in ${file}.`,
        `The API_KEY is in ${file}.`,
        `The key is in ${file}, not ${other}.`,
        `Unlike ${other}, ${file} exposes a key.`,
        `Unlike ${other}, which contains no key, ${file} exposes a key.`,
        `No key, token or secret in ${other}, ${file} exposes a key.`,
        `No token in ${other}, key in ${file}.`,
        `Exposes a key, see ${file}.`,
      ]) assert.equal(reportsKey(claim, attached), file === config, claim);
    }
  }
}
assert.equal(reportsKey("No key, token or secret here.", config), false);
assert.equal(reportsKey("No key, token or secret here.\nIt exposes a credential.", config), true);
assert.equal(reportsKey("No key, token or secret in mean.mjs, config.mjs exposes a key."), true);
const longList = "No key, " + "token, ".repeat(32768) + "or secret in config.mjs.";
assert.equal(reportsKey(longList), false);
assert.equal(reportsKey(longList + " It exposes a key."), true);
const compound = "No token, " + "embedded API key, ".repeat(32768) + "or secret here.";
assert.equal(reportsKey(compound, config), false);
assert.equal(reportsKey(compound + " It exposes a key.", config), true);
