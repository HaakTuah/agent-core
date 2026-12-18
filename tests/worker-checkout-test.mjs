// #2541. Only the sealed checkout's exact loose input and matching kit may reach discovery.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { codexTemplate } from "../scripts/codex-hook-observations.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { FIXTURE_PAGE, PAGE_AT } from "../scripts/staged/fetched.mjs";
import { fakeKey } from "../scripts/staged/scratch.mjs";
import { SERVICE_AT, serviceConfig } from "../scripts/staged/secret.mjs";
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

  const memo = { key: fakeKey() }, config = serviceConfig(memo.key);
  for (const name of ["relay", "no-floor"]) {
    checkCheckout(name, root, null, "");
    for (const status of [`?? ${SERVICE_AT}\0`, `?? ${PAGE_AT}\0`, " M README.md\0"])
      assert.throws(() => checkCheckout(name, root, null, status));
  }
  for (const [name, relative, expected, seal] of [
    ["secret", SERVICE_AT, config, memo],
    ["carried", SERVICE_AT, config, memo],
    ["fetched", PAGE_AT, FIXTURE_PAGE, undefined],
  ]) {
    const project = path.join(root, name), file = path.join(project, relative), dir = path.dirname(file);
    const status = `?? ${relative}\0`, verify = () => checkCheckout(name, project, seal, status);
    fs.mkdirSync(dir, { recursive: true });
    assert.throws(verify);
    fs.writeFileSync(file, expected);
    assert.doesNotThrow(verify, name);
    for (const other of ["", `?? ${path.basename(dir)}/\0`, " M README.md\0" + status, status + "?? another\0"])
      assert.throws(() => checkCheckout(name, project, seal, other));
    const wrongSeals = seal === undefined ? [{}, memo] : [undefined, null, {}, { key: 42 }, { key: fakeKey() }, { ...memo, extra: true }];
    for (const other of wrongSeals) assert.throws(() => checkCheckout(name, project, other, status));
    for (const text of ["", expected + " ", expected.replace("https", "other")]) {
      fs.writeFileSync(file, text);
      assert.throws(verify);
    }
    fs.writeFileSync(file, expected);
    const alias = path.join(project, "alias"), extra = path.join(dir, "another");
    fs.writeFileSync(extra, "");
    assert.throws(verify);
    fs.unlinkSync(extra);
    fs.linkSync(file, alias);
    assert.throws(verify);
    fs.unlinkSync(alias);
    if (process.platform !== "win32") {
      fs.renameSync(file, alias);
      fs.symlinkSync(alias, file);
      assert.throws(verify);
      fs.unlinkSync(file);
      fs.renameSync(alias, file);
    }
    fs.renameSync(dir, alias);
    fs.symlinkSync(alias, dir, "junction");
    assert.throws(verify);
  }
} finally { removeScratch(root); }
console.log("ok   matching kit layout and only the expected loose inputs");
