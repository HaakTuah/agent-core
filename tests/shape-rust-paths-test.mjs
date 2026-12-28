// #3392. Keep Git's Rust candidates distinct from the files that can trigger a baseline migration.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { rustGap, rustPath, rustPaths } from "../scripts/rust-source.mjs";
import { scratchRepositories } from "../scripts/scratch-core.mjs";
import { parseBaseline, survey } from "../scripts/shape.mjs";
import { codeListed, standing } from "../scripts/shape-files.mjs";
import { cfg, config, stale } from "../scripts/shape-scratch.mjs";
import { read, readJson, write } from "../scripts/stage-helpers.mjs";
import { notDone, project, report } from "../scripts/steps.mjs";
import { STAGES, hidden } from "../scripts/steps-stage.mjs";
import initial from "../scripts/steps/370-how-code-is-put-together.mjs";

const { fresh, git, tmp } = scratchRepositories("rust-paths-");
const dir = fresh("project"), baseline = "checks/shape-baseline.json";
const linked = "src/link/lib.rS", missing = "src/missing.RS", excluded = "native/private.Rs";
write(dir, "checks/shape.json", config());
write(dir, baseline, stale);
write(dir, excluded, "fn broken(");
write(dir, "native/CaRgO.ToMl", "");
write(dir, "CARGO.LOCK", "");
for (const file of [linked, missing]) write(dir, file, "fn work() {}");
git(dir, "add", linked, missing);
fs.unlinkSync(path.join(dir, missing));
const folder = path.join(dir, "src/link"), away = path.join(tmp, "away");
fs.renameSync(folder, away);
fs.symlinkSync(away, folder, "junction");

const gap = rustGap(dir);
assert.deepEqual(gap.sources, new Set([linked, missing, excluded]));
assert.match(gap.why, /3 for \.rs and 2 for Cargo.*boundaries are unchecked/);
assert.doesNotMatch(gap.why, /(?:private|missing|lib)\.rs/i);
assert.equal(rustPath("native/OtherCargo.toml"), false);
const shape = cfg(), files = standing(shape, dir);
assert.deepEqual(codeListed(shape, dir), []);
assert.deepEqual(files.texts, { [linked]: null, [missing]: null });
assert.equal(files.missing, missing);

const { default: step } = await import("../scripts/steps/940-rust-source-functions.mjs");
assert.equal(step.check(project(dir)), null);
write(dir, missing, "fn back() {}");
assert.match(step.check(project(dir)), /Rust.*--write/);
const old = JSON.parse(stale), adopted = JSON.stringify({ ...old, reads: [...old.reads, "rust-tree"] });
write(dir, baseline, adopted);
assert.equal(step.check(project(dir)), null);

const { default: { stage } } = await import("../scripts/stages/940-rust-source-functions.mjs");
const upgrade = fresh("upgrade");
write(upgrade, "checks/shape.json", config());
write(upgrade, baseline, adopted);
stage(upgrade);
assert.deepEqual(readJson(upgrade, baseline), old);
assert.match(step.check(project(upgrade)), /Rust.*--write/);
assert.match(report(notDone(upgrade, [step])), /^- [^:\n]+: .*Rust.*--write/m);
// Only the source path fits the Git probe's byte budget here.
assert.equal(rustPaths(upgrade, undefined, 32).size, 1);
assert.equal(survey(standing(shape, upgrade).texts, shape).read.rust.functions, 1);
fs.unlinkSync(path.join(upgrade, baseline));
stage(upgrade);
assert.equal(fs.existsSync(path.join(upgrade, baseline)), false);
assert.equal(step.check(project(upgrade)), null);

// The oldest baselines omit the reader list. Their entries must remain readable.
write(upgrade, baseline, JSON.stringify({ listed: old.listed }));
stage(upgrade);
assert.deepEqual(parseBaseline(read(upgrade, baseline), baseline, "").listed, new Map(Object.entries(old.listed)));

// A project missing the shape config needs the initial setup alone.
STAGES[initial.lead].stage(upgrade);
const setup = project(upgrade);
assert.ok(initial.check(setup));
assert.equal(step.check(setup), null);
assert.ok(hidden(step.lead, [initial.lead]));
console.log("ok   Rust discovery, unread paths and conditional baseline migration");
