// #3392: a file list cannot prove Rust was measured or that Cargo ran a test.
// Exercise the project commands, their sync report and the selector's output to the runner.
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { ownFiles } from "../scripts/own-files.mjs";
import { readNothing, saidOf } from "../scripts/read-nothing.mjs";
import { selection } from "../scripts/select-reach.mjs";
import { parseConfig } from "../scripts/shape-config.mjs";
import { root, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { long, nested } from "../scripts/shape-scratch.mjs";
import { write } from "../scripts/stage-helpers.mjs";
import { mended } from "../scripts/mend.mjs";
import { lsFiles } from "../scripts/shape-files.mjs";
import { thrown } from "../scripts/hostile.mjs";

const { ok, done } = tally();
const { env, git, run, fresh, tmp } = scratchRepositories("rust-source-");
const dir = fresh("project"), manifest = `Core: ${CORE} at ${"a".repeat(40)}, copied whole under vendor/core/\n`;
const put = (file, text) => write(dir, file, text);
const commit = why => { git(dir, "add", "-A"); git(dir, "commit", "-qm", why); };
const shape = (...args) => run(dir, path.join(root, "scripts/shape.mjs"), ...args);
const sync = () => readNothing(dir, manifest, ownFiles(dir).read).find(row => row.script === "scripts/shape.mjs");
const config = "checks/shape.json", baseline = "checks/shape-baseline.json";
const starter = fs.readFileSync(path.join(root, "setup/template/shape.json.tmpl"), "utf8");
const source = "native/src/lib.rs", target = "native/tests/public.rs", cargo = "native/Cargo.toml";
const unit = `/// \`\`\`
/// assert_eq!(sample::value(), 1);
/// \`\`\`
pub fn value() -> usize { 1 }
#[test] fn inside() { assert_eq!(value(), 1); }
`;
Object.assign(env, { SHAPE_BASE: "", SELECT_BASE: "HEAD^", GITHUB_ENV: path.join(tmp, "env"), GITHUB_STEP_SUMMARY: path.join(tmp, "summary") });
function select() {
  fs.writeFileSync(env.GITHUB_ENV, "");
  fs.writeFileSync(env.GITHUB_STEP_SUMMARY, "");
  const result = run(dir, path.join(root, "scripts/select.mjs"), "--env", "RUN", "--first", "off");
  return { ...result, run: fs.readFileSync(env.GITHUB_ENV, "utf8"), report: fs.readFileSync(env.GITHUB_STEP_SUMMARY, "utf8") };
}
put("core-manifest.md", manifest);
put("vendor/core/Cargo.toml", "");
put("vendor/core/sample.rs", "");
put(config, starter);
put(source, unit);
commit("a library with no separate tests");
const first = shape(config, "--first"), empty = sync();
commit("the initial baseline");
ok(first.status === 0 && /::warning::.*Rust.*1 .*\.rs/u.test(first.out) && !/rust/iu.test(fs.readFileSync(path.join(dir, baseline), "utf8")),
  "the first baseline discloses unmeasured Rust and claims no Rust reader", first.out);
ok(empty && !empty.partial && /Rust/u.test(empty.why), "the sync names the gap even with no other language", empty?.why);
const check = shape();
ok(check.status === 0 && /::warning::.*Rust/u.test(check.out) && !/^ok .*nothing new/mu.test(check.out),
  "a Rust-only project gets no clean bill of health", check.out);
put(source, unit.replace("usize { 1", "usize { 2"));
commit("a change that breaks an inline test and a documentation example");
function whole(why) {
  const pick = select();
  ok(pick.status === 0 && pick.run === "RUN=all\n" && /Rust.*unit.*integration.*doc/u.test(pick.report) &&
    !/whole suite, 0 tests/u.test(pick.out), why, pick.out + pick.run);
}
whole("the runner gets all even with no separate tests");
put(cargo, '[package]\nname = "sample"\nversion = "0.1.0"\nedition = "2021"\n');
put(target, '#[test] fn outside() { assert_eq!(sample::value(), 1); }\n');
put("src/shared.mjs", "export const value = 1;");
put("tests/js.mjs", "export {};");
put("tests/shared.mjs", "import '../src/shared.mjs';");
commit("a mixed workspace with an integration test");
whole("a new manifest and integration test keep the whole run");
const mixed = sync(), repeat = shape(config, "--write");
ok(mixed?.partial && /Rust/u.test(saidOf([mixed], "vendor/core/").join("\n")) &&
  repeat.status === 0 && /::warning::.*Rust.*2 .*\.rs/u.test(repeat.out), "other code cannot hide the gap from sync or repeat writes", repeat.out);
put("src/shared.mjs", "export const value = 2;");
commit("only JavaScript changes");
whole("changing another language keeps Rust tests in scope");
put("src/shared.mjs", long("branching", 61) + nested("deep", 55, 5));
put("src/advice.mjs", `export function length(a) {\n${"  a++;\n".repeat(60)}}\n`);
const failed = shape();
ok(failed.status === 1 && mended(failed.out) && /::warning::.*Rust/u.test(failed.out) && failed.out.includes("#branching")
  && failed.out.includes("#deep") && /::warning::.*#length/u.test(failed.out),
  "the Rust warning keeps existing branch and nesting failures and length advice visible", failed.out);
put(config, JSON.stringify({ baseline, code: ["src/"], tests: ["tests/"], select: { none: ["native/"] } }));
put(source, unit + 'pub const SHARED: &str = include_str!("../../src/shared.mjs");\n');
commit("narrow paths leave out the native project");
put("src/shared.mjs", "export const value = 3;");
commit("change to a declared path only");
whole("the shape configuration cannot bound what Rust may use");
// The caller's pathspec mode applies to the configured paths. It must not
// reinterpret the core's own probes for files outside those paths.
function withModes(settings, checkModes) {
  const saved = Object.keys(settings).map(key => [key, process.env[key]]);
  Object.assign(env, settings);
  Object.assign(process.env, settings);
  try { checkModes(); } finally {
    for (const [key, value] of saved) {
      delete env[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}
for (const mode of ["LITERAL", "GLOB", "NOGLOB", "ICASE"]) withModes({ [`GIT_${mode}_PATHSPECS`]: "1" }, () => {
  const report = sync(), shown = shape(), pick = select();
  ok(pick.status === 0 && pick.run === "RUN=all\n", `${mode} keeps the Rust consumer of the changed JavaScript input in scope`, pick.out);
  ok(report?.partial && /2 for \.rs and 1 for Cargo/u.test(report.why), `${mode} preserves the sync warning`, report?.why);
  ok(shown.status === 0 && /::warning::.*2 for \.rs and 1 for Cargo/u.test(shown.out), `${mode} preserves the shape warning`, shown.out);
  const files = lsFiles(["src/*.mjs"], dir);
  ok(files.includes("src/shared.mjs") === (mode === "GLOB" || mode === "ICASE"), `${mode} still applies to project pathspecs`, files);
});
for (const modes of [{ GIT_LITERAL_PATHSPECS: "invalid" }, { GIT_GLOB_PATHSPECS: "1", GIT_NOGLOB_PATHSPECS: "1" }]) withModes(modes, () => {
  const shown = shape(config), pick = select(), failure = thrown(sync);
  ok(shown.status === 1 && /::warning::.*Rust/u.test(shown.out) && mended(shown.out) && mended(failure) &&
    pick.status === 1 && !pick.run, "bad matching settings still refuse the configured listing after the fixed probe", shown.out + pick.out + failure);
});
git(dir, "rm", "-q", source, target);
commit("remove the Rust files");
whole("deleted Rust paths override exclusions");
put("src/shared.mjs", "export const value = 4;");
commit("the only remaining Cargo signal is a nested manifest");
whole("a manifest outside the declared paths suffices");
git(dir, "rm", "-q", cargo);
commit("remove the last Cargo path");
whole("removing the last manifest still runs everything");
put("src/shared.mjs", "export const value = 5;");
commit("only the core copy now holds Rust");
const other = select();
ok(other.status === 0 && other.run === "RUN= tests/shared.mjs \n" && !sync() && !/Rust/u.test(shape().out),
  "a project without Rust keeps its selection and coverage even with Rust in a relocated copy", other.out);
put("hidden/private.RS", "fn broken( {");
const malformed = shape();
ok(malformed.status === 0 && /::warning::.*Rust/u.test(malformed.out) && !malformed.out.includes("private")
  && select().run === "RUN=all\n", "an untracked malformed source outside configured paths stays private and unmeasured", malformed.out);

// A later reader may supply texts, or only a test path. Neither proves reach.
const project = { changed: ["src/shared.mjs"], config: parseConfig(starter), texts: {}, tests: new Set() };
for (const data of [{ texts: { [source]: unit } }, { tests: new Set([target]) }, { changed: [source] }, { changed: ["Cargo.lock"] }]) {
  const pick = selection({ ...project, ...data });
  ok(pick.all && pick.incomplete, "a Rust source, test, deletion or lock change cannot prove a whole run for replay");
}
done("Rust coverage and selection");
