// #1880 item 4, tasks/users-data.md. A release asset and a reporting setting each need independent evidence.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { buildParts, githubReporting } from "../scripts/build-parts.mjs";
import { quick } from "../scripts/hostile.mjs";
import { mended } from "../scripts/mend.mjs";
import { coreText, MIB } from "../scripts/own-read.mjs";
import step from "../scripts/steps/912-build-parts.mjs";
import { leads, quiet } from "../scripts/sync-notes.mjs";

const generated = { status: 0, stdout: Buffer.from('{"bomFormat":"CycloneDX","specVersion":"1.5","version":1}\n') };
const asset = { state: "uploaded", size: generated.stdout.length, digest: "sha256:" + createHash("sha256").update(generated.stdout).digest("hex") };
const release = { id: 42, draft: false, assets: [asset] };
const repo = { full_name: "example/private-test", visibility: "public" };
const link = "https://github.com/example/private-test/security/advisories/new";

function refuse(call, reason) {
  assert.ok(quick(() => {
    assert.throws(call, e => mended(e.message) && reason.test(e.message) && !/private-test|CycloneDX/.test(e.message));
    return true;
  }));
}

test("a shared build needs its own generator result and exact published bytes, even from a private repository", () => {
  assert.match(buildParts("owner"), /not checked/);
  assert.match(githubReporting({ visibility: "private" }), /not checked/);
  assert.match(buildParts("shared", 42, generated, { ...release, assets: [null, {}, asset] }), /matches/);
  for (const audience of [null, undefined, "private", false, "<private-test>"]) {
    refuse(() => buildParts(audience, 42, generated, release), /audience/);
  }
  for (const result of [undefined, { ...generated, status: 1 }, { ...generated, status: "0" }, { ...generated, error: Error("private-test") },
    { status: 0, stdout: "" }, { status: 0, stdout: Buffer.alloc(0) }, { status: 0, stdout: Buffer.alloc(16 * MIB + 1) }]) {
    refuse(() => buildParts("shared", 42, result, release), /generator/);
  }
  for (const id of [0, 42.1, "42", Number.MAX_SAFE_INTEGER + 1]) {
    refuse(() => buildParts("shared", id, generated, { ...release, id }), /release/);
  }
  for (const result of [null, {}, { ...release, id: 41 }, { ...release, draft: true }, { ...release, draft: 0 },
    { ...release, assets: {} }, { ...release, assets: Array(1001).fill(asset) }]) {
    refuse(() => buildParts("shared", 42, generated, result), /release/);
  }
  for (const assets of [[], [{ name: "list.spdx.json" }], [{ ...asset, size: asset.size - 1 }], [{ ...asset, state: "new" }]]) {
    refuse(() => buildParts("shared", 42, generated, { ...release, assets }), /no matching upload/);
  }
  for (const digest of [undefined, null, [], "../private-test", "sha256:" + "a".repeat(65)]) {
    refuse(() => buildParts("shared", 42, generated, { ...release, assets: [{ ...asset, digest }] }), /digest unavailable/);
  }
  const changed = Buffer.from(generated.stdout);
  changed[changed.indexOf("5")]++;
  refuse(() => buildParts("shared", 42, { status: 0, stdout: changed }, release), /no matching upload/);
});

test("a host setting cannot substitute for a product link or vice versa", () => {
  for (const setting of [null, { enabled: "true" }, {}, undefined]) {
    assert.match(githubReporting(repo, link, setting), /Warning: .*unknown/);
  }
  assert.match(githubReporting(repo, link, { enabled: false }), /Warning: .*disabled/);
  assert.match(githubReporting(repo, link, { enabled: true }), /matches.*enabled/);
  for (const target of [null, true, undefined, [link], "<private-test>", "../private-test", link + "?x",
    link.replace("example", "other"), link.replace("github.com", "github.com.example.invalid")]) {
    refuse(() => githubReporting(repo, target, { enabled: true }), /link/);
  }
  for (const data of [null, {}, { ...repo, visibility: false }, { ...repo, visibility: "internal" },
    { ...repo, full_name: "../private-test" }, { ...repo, full_name: "a/" + "b".repeat(139) }]) {
    refuse(() => githubReporting(data, link, { enabled: true }), /repository/);
  }
});

test("the sync adds no task for an existing project", () => {
  assert.equal(step.asks, "nothing");
  assert.ok(quiet(coreText("scripts/steps/912-build-parts.mjs")));
  assert.deepEqual(leads(coreText("setup/sync-notes/912-build-parts.md")), [step.lead]);
});
