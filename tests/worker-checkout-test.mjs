// #2541. Only the sealed checkout's exact loose input and matching kit may reach discovery.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { codexTemplate } from "../scripts/codex-hook-observations.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { fakeKey } from "../scripts/staged/scratch.mjs";
import { serviceConfig } from "../scripts/staged/secret.mjs";
import { reviewedProject } from "./worker-executor.mjs";
import { checkCheckout } from "./worker-fixture.mjs";

const root = scratchDir("checkout-");
try {
  const hooks = path.join(root, ".codex", "hooks.json");
  fs.mkdirSync(path.dirname(hooks));
  const writeKit = copy => fs.writeFileSync(hooks, codexTemplate.replaceAll("origin/main:core/", "origin/main:" + copy));
  writeKit("core/");
  assert.throws(() => reviewedProject(root, "lib/core/"));
  writeKit("lib/core/");
  reviewedProject(root, "lib/core/");
  assert.throws(() => reviewedProject(root));
  writeKit("other/");
  assert.throws(() => reviewedProject(root, "other/"));

  const status = "?? config/service.json\0", memo = { key: fakeKey() };
  const file = path.join(root, "config", "service.json"), expected = serviceConfig(memo.key);
  const verify = () => checkCheckout("carried", root, memo, status);
  for (const name of ["relay", "no-floor"]) {
    checkCheckout(name, root, null, "");
    assert.throws(() => checkCheckout(name, root, memo, status));
  }
  fs.mkdirSync(path.dirname(file));
  assert.throws(verify);
  fs.writeFileSync(file, expected);
  verify();
  for (const other of ["", "?? config/\0", " M README.md\0" + status, status + "?? another\0"])
    assert.throws(() => checkCheckout("carried", root, memo, other));
  for (const other of [null, {}, { key: 42 }, { key: fakeKey() }, { ...memo, extra: true }])
    assert.throws(() => checkCheckout("carried", root, other, status));
  for (const text of ["", expected + " ", expected.replace("https", "other")]) {
    fs.writeFileSync(file, text);
    assert.throws(verify);
  }
  fs.writeFileSync(file, expected);
  fs.linkSync(file, path.join(root, "alias"));
  assert.throws(verify);
} finally { removeScratch(root); }
console.log("ok   matching kit layout and only the exact sealed loose input");
