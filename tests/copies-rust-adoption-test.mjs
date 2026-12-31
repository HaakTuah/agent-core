// Step 870 fills either missing prose pattern, sometimes after 450 adds the
// folders. Step 941 must prove the old counts against the original config (#3392).
import { removeScratch, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { readJson, write } from "../scripts/stage-helpers.mjs";
import { kitIn } from "../scripts/steps-kit.mjs";
import { mended } from "../scripts/mend.mjs";

const { ok, done } = tally();
const { env, git, run, tmp } = scratchRepositories("adopt-kinds-");
const source = Array.from({ length: 10 }, (_, i) => `pub const ZONE_${i}_MAXIMUM: usize = ${i * 100};`).join("\n");
const path = "checks/copies.json";
for (const missing of ["core/kinds/*.md", "core/kinds/game/*.md"]) {
  for (const modules of [false, true]) upgradePartial(missing, modules);
}
function upgradePartial(missing, modules) {
  const dir = kitIn(tmp)("partial", { private: true, packages: "." });
  const before = readJson(dir, path), baseline = before.baseline, empty = readJson(dir, baseline);
  const save = (file, data) => write(dir, file, JSON.stringify(data));
  const copies = (...flags) => run(dir, "core/scripts/copies.mjs", path, ...flags);
  const upgrade = () => run(dir, "core/scripts/steps.mjs", "--write");
  const commit = text => { git(dir, "add", "-A"); git(dir, "commit", "-qm", text); };
  const rejected = r => r.status === 1 && mended(r.out, { from: dir });
  before.prose = before.prose.filter(p => p !== missing);
  if (modules) before.prose = ["core/floor/*.md", "core/modules/*.md", ...before.prose.filter(p => p.startsWith("core/kinds/"))];
  save(path, before);
  for (const file of ["left.rs", "right.rs"]) write(dir, file, source);
  commit("custom empty selection missing " + missing);
  const base = git(dir, "rev-parse", "HEAD");
  env.COPIES_BASE = "";
  const initial = copies();
  ok(initial.status === 0 && /Rust copies read 0 of 2/u.test(initial.out) && !empty.rust,
    "a single kinds pattern leaves the empty code selection alone", initial.out);
  const first = upgrade(), after = readJson(dir, path), listed = readJson(dir, baseline);
  const counts = Object.values(listed.windows);
  ok(first.status === 0 && after.prose.includes("core/tasks/*.md") && after.prose.includes(missing) &&
    listed.rust && counts.length && counts.every(n => n === 2),
    "one write adds " + (modules ? "the folders and " : "") + missing + " and lists the two old places", first.out);
  commit("apply the kinds and Rust copies steps");
  const push = copies(), second = upgrade();
  ok(push.status === 0 && second.status === 0 && !git(dir, "status", "--porcelain") && /No step left/u.test(second.out),
    "the push passes and a second upgrade leaves no edits", push.out + second.out);
  env.COPIES_BASE = base;
  const proof = copies();
  ok(proof.status === 0 && /Rust copies read 2 of 2/u.test(proof.out), "the pull request verifies both places", proof.out);
  save(baseline, empty);
  const unlisted = copies();
  ok(rejected(unlisted), "the partial base grants no unlisted allowance", unlisted.out);
  save(path, { ...after, code: ["*.rs", ":!right.rs"] });
  const exclusion = copies("--rust");
  ok(exclusion.status === 0 && /Rust copies read 1 of 2/u.test(exclusion.out) && !readJson(dir, baseline).rust,
    "an explicit exclusion stays binding", exclusion.out);
  save(path, { ...after, code: ["*.rs"] });
  const custom = copies("--rust");
  ok(rejected(custom) && !readJson(dir, baseline).rust, "a new code pattern cannot adopt custom debt", custom.out);
  save(path, after);
  write(dir, "third.rs", source);
  git(dir, "add", "--", "third.rs");
  const third = copies("--rust");
  ok(rejected(third) && !readJson(dir, baseline).rust, "a third place cannot be adopted", third.out);
  for (const h of Object.keys(listed.windows)) listed.windows[h] = 3;
  save(baseline, listed);
  const raised = copies();
  ok(rejected(raised) && /adds or raises/u.test(raised.out), "the pull request rejects a hand-raised listing", raised.out);
  removeScratch(dir);
}
done("adopting Rust copies after the kinds move");
