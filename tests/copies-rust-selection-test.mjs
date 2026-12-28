// #3392. Check the selection boundaries without running a whole upgrade.
import { completedKinds, starterRust } from "../scripts/copies-rust.mjs";
import { coreText } from "../scripts/own-read.mjs";
import { rustGap } from "../scripts/rust-source.mjs";
import { scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { write } from "../scripts/stage-helpers.mjs";
import { NEW_GLOBS } from "../scripts/step-checks-moved.mjs";

const { ok, done } = tally();
const { fresh, git } = scratchRepositories("copies-selection-");
const dir = fresh("mixed");
write(dir, "Cargo.lock", "version = 4\n");
write(dir, "src/left.rs", "pub fn value() {}\n");
git(dir, "add", "-A");
write(dir, "src/right.RS", "");
const gap = rustGap(dir);
ok(/2 for \.rs and 1 for Cargo/u.test(gap), "shape counts both source candidates separately from the lock", gap);

const starter = JSON.parse(coreText("setup/template/copies.json.tmpl"));
ok(!starterRust({ ...starter, prose: ["floor/*.md", "modules/*.md"] }, ""), "no core path means no starter");
ok(!starterRust(null, "core/"), "no config means no starter");
const tasks = starter.prose.indexOf("core/tasks/*.md");
for (const missing of ["core/kinds/*.md", "core/kinds/game/*.md"]) {
  const old = { ...starter, prose: starter.prose.filter(spec => spec !== missing) };
  const next = { ...old, prose: [...old.prose] };
  next.prose.splice(tasks + 1, 0, missing);
  const matches = previous => completedKinds(previous, next, "core/");
  ok(!starterRust(old, "core/") && starterRust(next, "core/") && matches(old), "only the completed selection is a starter");
  ok(!completedKinds(old, starter, "core/"), "putting the pattern elsewhere is a different change");
  ok(!matches({ ...old, code: [":!src/right.RS"] }) && !matches({ ...old, tests: ["src/"] }) &&
    !matches({ ...old, prose: [...old.prose, "README.md"] }), "exclusions, test paths and extra patterns cannot disappear");
  const withoutCode = { ...next };
  delete withoutCode.code;
  ok(!completedKinds(old, withoutCode, "core/"), "the writer cannot drop an existing code list");
  delete old.code;
  ok(completedKinds(old, withoutCode, "core/"), "the kinds writer alone leaves an omitted key alone");
  ok(matches(old), "the key merge can fill the missing optional code list");

  const modules = { ...starter, prose: ["core/floor/*.md", "core/modules/*.md", ...old.prose.filter(p => p.startsWith("core/kinds/"))] };
  const prose = [...modules.prose];
  prose.splice(2, 0, ...NEW_GLOBS.map(g => JSON.parse(g)));
  prose.splice(prose.indexOf("core/tasks/*.md") + 1, 0, missing);
  const combined = { ...starter, prose };
  ok(completedKinds(modules, combined, "core/") && !completedKinds({ ...modules, code: [":!src/"] }, combined, "core/"),
    "both moves preserve an empty selection but cannot erase an exclusion");
  delete modules.code;
  ok(completedKinds(modules, combined, "core/"), "both moves can precede the key merge");
  [prose[2], prose[3]] = [prose[3], prose[2]];
  ok(starterRust(combined, "core/") && !completedKinds(modules, combined, "core/"),
    "a reordered folder block is a starter but cannot prove the writer's change");
}
done("Rust selection and the kinds move");
