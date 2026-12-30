// A Git warning is no basis for choosing a mutation tool or declaring setup done (#2965).
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { root as core, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { fillable, lineOf, LIST, named, NO_TESTS, packageList, rowFor } from "../scripts/mutation-tools.mjs";
import { selectionRuns, strengthNamed } from "../scripts/step-checks-tests.mjs";
import { doneLeads, notDone, STEPS } from "../scripts/steps.mjs";

const { ok, done } = tally();
ok(rowFor({ tests: false }).none === NO_TESTS, "an absent file list gives no Rust advice without test paths");
ok(/no package-lock/u.test(rowFor({ code: ["a.ts"], tests: true, runner: "vitest" }).none),
  "an omitted lock result gives Vitest no credit");
const { fresh, git, env, run, tmp } = scratchRepositories("tool-advice-");
const dir = fresh("project"), manifest = "core-manifest.md";
const put = (f, text) => fs.writeFileSync(path.join(dir, f), text);
const tool = path.join(core, "scripts/mutation-tools.mjs");
const advise = () => run(dir, tool);
const steps = STEPS.filter(s => [named, strengthNamed].includes(s.check));
const selection = STEPS.filter(s => s.check === selectionRuns);
const all = [...steps, ...selection];
const original = lineOf({ none: NO_TESTS });
const privateMend = text => /git.*Mend: .*rerun/iu.test(text) && ![tmp, core, "private-", "\n    at "].some(t => text.includes(t));
const unknown = r => r.status === 0 && /^Not read/mu.test(r.out) && privateMend(r.out) && !/The list gives|Read:|no tests/iu.test(r.out);
put(manifest, original);
put("app.js", "export {};");
fs.mkdirSync(path.join(dir, "checks"));
const configure = test => put("checks/shape.json", JSON.stringify({ code: ["."], tests: [test], baseline: "baseline.json" }));
configure("test.js");
const empty = advise();
ok(empty.status === 0 && empty.out.includes(NO_TESTS), "a complete empty test list still gives the default");
put("test.js", "import './app.js';");
const suggested = (r = advise()) => r.status === 0 && /The list gives: .*Stryker/u.test(r.out);
ok(suggested(), "an untracked test counts");

// Git itself emits a diagnostic even on a successful listing. The starter's existing core folder
// prevents installation even if an earlier check regresses.
const starter = fresh("starter");
fs.mkdirSync(path.join(starter, "core"));
env.GIT_TRACE = "private-warning";
ok(unknown(advise()), "a warning from the initial listing gives private advice and no row");
const init = run(starter, path.join(core, "scripts/init.mjs"), "--owner", "sample", "--private");
ok(init.status === 1 && privateMend(init.out) && !fs.existsSync(path.join(starter, manifest)), "the starter refuses before rendering a default");
delete env.GIT_TRACE;
const read = f => f === "checks/shape.json" ? fs.readFileSync(path.join(dir, f), "utf8") : null;
const p = { root: dir, read, manifest: original }, trace = process.env.GIT_TRACE;
function refused(read) {
  try { read(); } catch (e) { return privateMend(e.message); }
  return false;
}
try {
  process.env.GIT_TRACE = "private-warning";
  ok(steps.length === 2 && refused(() => notDone(dir, steps)) && refused(() => doneLeads(dir, steps)), "an uncertain inventory cannot establish any step verdict");
  ok(refused(() => named(p)), "a warning after entry prevents a recommendation");
  ok(refused(() => strengthNamed(p)), "a warning after entry leaves the default row unverified");
  ok(refused(() => selectionRuns(p)) && refused(() => notDone(dir, selection)), "test selection also refuses either warning privately");
  const own = { ...p, manifest: lineOf({ none: "no tests yet worth measuring, a prototype" }) };
  ok(named(own) === null && strengthNamed(own) === null, "an owner's similar reason needs no file list");
  ok(named({ ...p, manifest: "| *mutation tool* | `node own.js {lines} {report}` |" }) === null, "a project's own command needs no recommendation");
  const kit = lineOf({ command: "node core/scripts/stryker.mjs", tool: "Stryker" });
  ok(refused(() => named({ ...p, manifest: kit })), "the kit's command still requires the list");
} finally {
  if (trace === undefined) delete process.env.GIT_TRACE;
  else process.env.GIT_TRACE = trace;
}
configure(":(private-magic)test.js");
const missed = notDone(dir, all);
ok(unknown(advise()), "a failing configured list is private advice");
ok(missed.length === 3 && missed.every(m => m.unread && privateMend(m.mend)) && !doneLeads(dir, all).length,
  "a failing configured list leaves all three checks unread");
configure("test.js");
ok(suggested(), "recovery restores the CLI recommendation");
const recovered = notDone(dir, steps);
ok(recovered.length === 1 && !recovered[0].unread && recovered[0].mend.includes("Stryker") && strengthNamed(p) === null,
  "recovery restores the recommendation while the workflow step counts only tracked files");
git(dir, "add", "test.js");
ok(strengthNamed(p)?.includes("has tests now") && fs.readFileSync(path.join(dir, manifest), "utf8") === original && !fs.existsSync(path.join(dir, "checks/mutation")),
  "a tracked test displaces the generated default without writing anything");
// Spell out the expected row separately from the code that renders and recognises it.
const header = copy => `Core: ${CORE} at ${"a".repeat(40)}, copied whole under ${copy} (never edited here).\n`;
const starterRow = copy => `| *mutation tool* | \`none\`: no tests yet; the tool is named from the core's list once there are (\`node ${copy}scripts/mutation-tools.mjs --write\`) |`;
for (const copy of ["vendor/core/", "kit/"]) {
  const moved = { ...p, manifest: header(copy) + starterRow(copy) };
  ok(strengthNamed(moved)?.includes("has tests now") && named(moved)?.includes("Stryker"), "both checks revisit a translated kit reason at " + copy);
  const owner = { ...p, manifest: header(copy) + starterRow("other/") };
  ok(strengthNamed(owner) === null && named(owner) === null, "a different path in the owner's reason stays at " + copy);
  const empty = rowFor({ code: [], tests: false, copy }), noCode = rowFor({ code: [], tests: true, copy });
  ok(lineOf(empty) === starterRow(copy) && noCode.none?.endsWith(`(\`node ${copy}scripts/mutation-tools.mjs --write\`)`)
    && fillable(header(copy) + lineOf(noCode)), "both empty choices keep the declared retry command at " + copy);
}
const old = { ...p, manifest: header("core/tasks/") + "| *mutation tool* | `none`: no tests yet; the builder who adds the first names the tool here (`core/tasks/tasks/code-shape.md`) |" };
ok(strengthNamed(old)?.includes("has tests now") && named(old)?.includes("Stryker"), "a legacy kit path can overlap the beginning of its own instructions");

const moved = fresh("moved"), at = path.join(moved, manifest);
const expected = header("core/scripts/") + starterRow("core/scripts/") + "\n";
fs.writeFileSync(at, expected);
fs.writeFileSync(path.join(moved, "app.js"), "export {};");
git(moved, "add", "-A");
git(moved, "commit", "-qm", "starter");
const retry = "node core/scripts/scripts/mutation-tools.mjs --write";
for (const pass of ["first", "second"]) {
  const r = run(moved, tool, "--write");
  ok(r.status === 0 && r.out.includes(retry) && fs.readFileSync(at, "utf8") === expected, pass + " write leaves the empty project's command in place");
}
fs.writeFileSync(path.join(moved, "app.test.js"), "import './app.js';");
git(moved, "add", "app.test.js");
const pending = notDone(moved, all);
ok(pending.length === 3 && pending.every(m => !m.unread) && pending.filter(m => m.mend.includes(retry)).length === 2,
  "both mutation steps report the exact retry command when a tracked test arrives");
const select = pending.find(m => m.lead === selection[0].lead);
ok(select?.mend.includes("node core/scripts/scripts/select.mjs --env RUN") && select.mend.includes("node core/scripts/scripts/test-record.mjs"),
  "the selection step also names the copy once");
const upgrade = run(moved, tool, "--write");
ok(suggested(upgrade) && upgrade.out.includes("node core/scripts/scripts/strength.mjs with STRENGTH_BASE")
  && fs.readFileSync(at, "utf8").includes("node core/scripts/scripts/stryker.mjs --tool checks/mutation"),
  "the tool row and workflow instructions use the same declared copy");
const matching = run(moved, tool, "--write");
ok(suggested(matching) && matching.out.startsWith("Read: ") && matching.out.includes(`${manifest} holds that row already.`)
  && matching.out.includes("Left to do: "), "a matching tool row still gives the read summary and outstanding work", matching.out);

// The configured tests matter even with the shape check itself turned off.
const off = original + "\n| *shape check* | `none`: kept off";
const unchanged = before => fs.readFileSync(path.join(dir, manifest), "utf8") === before && !fs.existsSync(path.join(dir, "checks/mutation"));
const kept = /is the project's own.*\bstays\b/u;
const localReason = "| *mutation tool* | `none`: local mutation testing is handled separately |";
const localCommand = "| *mutation tool* | `node local-mutation.js {lines} {report}` |";
for (const [kind, row, detail] of [
  ["local reason", localReason, "local mutation testing is handled separately"],
  ["custom command", localCommand, "local-mutation.js"],
]) {
  put(manifest, row);
  const preview = advise();
  const previewLines = preview.out.trimEnd().split(/\r?\n/u);
  ok(suggested(preview) && previewLines.length === 3 && kept.test(previewLines[0])
    && previewLines[1].startsWith("Read: ") && previewLines[2].startsWith("The list gives: ")
    && !preview.out.includes(detail) && unchanged(row), `${kind} comes first in read-only advice without echoing its contents`, preview.out);
  const write = run(dir, tool, "--write");
  const writeLines = write.out.trimEnd().split(/\r?\n/u);
  ok(write.status === 0 && writeLines.length === 2 && kept.test(writeLines[0]) && /^Nothing was written\.?$/iu.test(writeLines[1])
    && !/Read:|The list gives:|Stryker|Left to do:/iu.test(write.out) && !write.out.includes(detail) && unchanged(row),
    `${kind} makes --write report only the retained setting and that nothing was written`, write.out);
}
function unclear(before) {
  put(manifest, before);
  const r = run(dir, tool, "--write"), pending = notDone(dir, all);
  ok(pending.length === 3 && pending.every(m => m.unread && !m.mend.includes("private-")) && !doneLeads(dir, all).length,
    "all three checks withhold credit for the unavailable config");
  return r.status === 0 && /^Not read.*shape check's config.*Mend:/mu.test(r.out) && !/private-|The list gives|Read:/u.test(r.out) && unchanged(before);
}
put("checks/shape.json", "private-invalid");
put(manifest, localReason);
const unreadLocal = run(dir, tool, "--write");
ok(unreadLocal.status === 0 && /^Not read.*shape check's config.*Mend:/mu.test(unreadLocal.out)
  && !/private-|The list gives|Read:/u.test(unreadLocal.out) && !kept.test(unreadLocal.out) && unchanged(localReason),
  "unreadable configuration still takes precedence over a project choice", unreadLocal.out);
ok(unclear(off + " |"), "malformed config gives no advice, write or step credit");
fs.unlinkSync(path.join(dir, "checks/shape.json"));
fs.mkdirSync(path.join(dir, "checks/shape.json"));
ok(unclear(off + " |"), "a folder at the config path cannot stand for the starter's defaults");
ok(unclear(off + "; config `private-other.json` |"), "a missing custom config cannot stand for the starter's defaults");
fs.rmdirSync(path.join(dir, "checks/shape.json"));
put(manifest, original);
put("one.test.js", "import './app.js';");
ok(suggested(), "a genuinely absent starter config still uses the template");
fs.unlinkSync(path.join(dir, "one.test.js"));

// Vary only the reply under test. The guard and all other Git calls run as usual.
function probe(which, ...args) {
  const code = `import cp from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    const spawn = cp.spawnSync, exec = cp.execFileSync, which = ${JSON.stringify(which)};
    let lists = 0;
    cp.spawnSync = (cmd, args, opts) => {
      if (cmd !== "git") return spawn(cmd, args, opts);
      if (which === "guard" && args.includes("--show-scope")) return { status: 1, stderr: "private-guard" };
      const result = spawn(cmd, args, opts);
      if (!args.includes("ls-files")) return result;
      if (which === "library" && args.includes("--recurse-submodules")) return { status: 0, stdout: "", stderr: "private-library" };
      if (which === "writer" && args.includes("--others") && ["--", "-z"].includes(args.at(-1)) && ++lists > 1)
        return { status: 0, stdout: "checks/sizes.json\\0", stderr: "private-writer" };
      return result;
    };
    cp.execFileSync = (cmd, args, opts) => {
      if (cmd === "git" && which === "writer" && args.includes("ls-files") && args.includes("--others") && ++lists > 1) {
        console.error("private-writer");
        return "checks/sizes.json\\0";
      }
      return exec(cmd, args, opts);
    };
    syncBuiltinESMExports();`;
  return run(dir, "--import", "data:text/javascript," + encodeURIComponent(code), ...args);
}
const blocked = probe("guard", tool, "--write");
ok(unknown(probe("guard", tool)) && blocked.status === 1 && /FAIL: Git.*Mend:/u.test(blocked.out) && ![dir, "private-", "The list gives", "\n    at "].some(s => blocked.out.includes(s)) && unchanged(original),
  "a refusal before Git starts gives a private mend on both CLI paths");
const carried = `Core: ${CORE}, carried by lib/ under lib/core/ (never edited here).\n${starterRow("lib/core/")}\n| *shape check* | \`none\`: kept off; config \`lib/shape.json\` |\n| *size marks* | \`chosen.json\` |\n`;
put(manifest, carried);
put(".gitmodules", "");
fs.mkdirSync(path.join(dir, "lib"));
put("lib/shape.json", JSON.stringify({ code: ["app.js"], tests: ["test.js"], baseline: "base.json" }));
const sizes = '{"each":1,"read":{},"total":1,"split":1,"skip":[]}\n';
put("chosen.json", sizes);
put("checks/sizes.json", sizes);
git(dir, "add", "-A");
git(dir, "commit", "-qm", "project");
ok(unknown(probe("library", tool)) && unknown(probe("library", tool, "--write")) && unchanged(carried), "a diagnosed library list stops both advice and writes");
const step = probe("library", "--input-type=module", "-e", `import { doneLeads, STEPS } from "${new URL("../scripts/steps.mjs", import.meta.url)}";
  try { doneLeads(".", STEPS.filter(s => s.check?.name === "named")); } catch (e) { console.log(e.message); }`);
ok(step.status === 0 && privateMend(step.out), "a diagnosed library list cannot establish step credit");
const back = notDone(dir, steps);
ok(suggested() && back.length === 2 && back.every(m => !m.unread), "the carried config and translated default recover together");
const wrote = probe("writer", tool, "--write");
ok(suggested(wrote) && wrote.out.includes("node lib/core/scripts/strength.mjs with STRENGTH_BASE")
  && !wrote.out.includes("private-") && fs.readFileSync(path.join(dir, manifest), "utf8").includes("Stryker")
  && fs.readFileSync(path.join(dir, "checks/sizes.json"), "utf8") === sizes
  && JSON.parse(fs.readFileSync(path.join(dir, "chosen.json"), "utf8")).skip.join() === "checks/mutation/package-lock.json",
  "the writer uses the verified manifest for size marks even if a second inventory would give a partial reply");

// A separate Rust test is no reason to install a JavaScript mutation tool (#3392).
const freshRust = fresh("mixed"), save = (file, text) => fs.writeFileSync(path.join(freshRust, file), text);
save(manifest, original);
save("client.js", "export const value = 1;");
save("api.test.rs", "#[test] fn check() {}");
git(freshRust, "add", "-A");
const setup = () => run(freshRust, tool, "--write"), initial = setup();
const deferred = fs.readFileSync(path.join(freshRust, manifest), "utf8");
ok(initial.status === 0 && /`none`.*JavaScript.*TypeScript/u.test(deferred) && fillable(deferred)
  && !fs.existsSync(path.join(freshRust, "checks/mutation")) && !notDone(freshRust, steps).length,
  "Rust tests alone leave a retryable reason without a tool folder or repeated setup request", initial.out);
save("client.test.ts", "import './client.js';");
fs.mkdirSync(path.join(freshRust, "checks"));
const configureRust = code => save("checks/shape.json", JSON.stringify({ baseline: "base.json", code, tests: ["*.test.*"] }));
configureRust([".", ":!client.test.ts"]);
git(freshRust, "add", "-A");
const excluded = setup();
ok(excluded.status === 0 && !suggested(excluded) && !fs.existsSync(path.join(freshRust, "checks/mutation"))
  && fs.readFileSync(path.join(freshRust, manifest), "utf8") === deferred,
  "a test excluded from the runner's combined list cannot qualify Stryker", excluded.out);
configureRust(["client.js"]);
ok(suggested(setup()), "a TypeScript test makes the mixed project eligible on retry");

// A test path cannot tell us about inline tests. The tool row and sync report
// have different jobs when a project already has a command (#3392).
const sample = fresh("strength"), retryRust = () => run(sample, tool, "--write");
const place = (file, value) => fs.writeFileSync(path.join(sample, file), value);
const row = () => fs.readFileSync(path.join(sample, manifest), "utf8");
const gap = () => notDone(sample, steps).nothing.find(n => n.script === "scripts/strength.mjs");
const start = header("vendor/core/");
place(manifest, start + starterRow("vendor/core/"));
fs.mkdirSync(path.join(sample, "checks"));
const template = JSON.parse(fs.readFileSync(path.join(core, "setup/template/shape.json.tmpl"), "utf8"));
const narrow = (code, tests = template.tests) => place("checks/shape.json", JSON.stringify({ ...template, code, tests }));
narrow(template.code);
place("lib.rs", "/// ```\n/// assert!(sample::on());\n/// ```\npub fn on() -> bool { true }\n#[test] fn check() { assert!(on()); }");
ok(/Rust.*vendor\/core\/scripts\/strength-report/iu.test(gap()?.why), "the old generated default already discloses the Rust gap at sync");
const inline = retryRust(), generated = row();
ok(inline.status === 0 && !/no tests\./u.test(inline.out) && /`none`.*inline Rust.*documentation/iu.test(generated)
  && generated.includes("node vendor/core/scripts/mutation-tools.mjs --write") && fillable(generated)
  && retryRust().status === 0 && row() === generated, "the template reason upgrades without denying inline or documentation tests", inline.out);
const ownerReason = generated.replace(/ \|$/u, " by owner choice |");
place(manifest, ownerReason);
place("client.js", "export const a = 1;");
place("check.test.js", "import './client.js';");
ok(!fillable(ownerReason) && !/Rust/u.test(gap()?.why) && retryRust().status === 0 && row() === ownerReason, "a similar owner reason stays");
place(manifest, generated);
ok(retryRust().status === 0 && /1 file each/u.test(row()), "a tie still names no tool");
place("api.ts", "export const b = 2;");
ok(suggested(retryRust()) && row().includes(".rs code not measured"), "JavaScript and TypeScript still lead together");
const mixed = row(), lockless = gap();
ok(!lockless?.partial && /holds no lock file.*Rust/u.test(lockless?.why), "a missing lock stays visible alongside the Rust gap", lockless?.why);
place("checks/mutation/package-lock.json", "{}");
const report = gap();
ok(report?.partial && /Stryker.*Rust.*strength-report\.mjs/u.test(report.why), "sync states which strength is missing and how to supply it", report?.why);
place(manifest, mixed.replace("; its .rs code not measured", ""));
const earlier = row();
place("only.test.rs", "#[test] fn check() { assert!(sample::on()); }");
narrow(["client.js"], ["only.test.rs"]);
const rustOnlyTests = gap();
ok(rustOnlyTests && !rustOnlyTests.partial && /no .*test files/iu.test(rustOnlyTests.why),
  "a Rust test path cannot give the Stryker command credit for testing JavaScript", rustOnlyTests?.why);
// The command generated before the test gap still uses the list's package.
const list = "checks/mutation/package.json", packageAt = path.join(sample, list);
const pendingTool = () => notDone(sample, steps.filter(s => s.check === named))[0]?.mend;
const stale = packageList({ ...LIST.tools.Stryker, version: "9.0.0" });
place(list, stale);
const update = pendingTool();
ok(update?.includes("9.0.0") && update.includes("node vendor/core/scripts/mutation-tools.mjs --write") && update.includes("--package-lock-only")
  && retryRust().status === 0 && fs.readFileSync(packageAt, "utf8") === stale,
  "sync requests a pin and lock refresh without overwriting the old list", update);
fs.unlinkSync(packageAt);
const missing = pendingTool();
ok(missing?.includes(list) && missing.includes("Mend: run `node vendor/core/scripts/mutation-tools.mjs --write`") && missing.includes("--package-lock-only"),
  "sync gives the writer for a missing list even when fresh setup would defer", missing);
const custom = earlier.replace("node vendor/", "node ./vendor/");
place(manifest, custom);
ok(!pendingTool() && retryRust().status === 0 && row() === custom && !fs.existsSync(packageAt),
  "a custom command with the list's attribution does not cede its package setup");
place(manifest, earlier);
const repaired = retryRust();
ok(repaired.status === 0 && repaired.out.includes("keeps its existing Stryker command") && row() === earlier
  && fs.existsSync(packageAt) && fs.readFileSync(packageAt, "utf8") === packageList(LIST.tools.Stryker)
  && !pendingTool() && /no .*test files/iu.test(gap()?.why), "the remedy restores the exact package, keeps the command and gives no test credit", repaired.out);
narrow(["absent/"]);
ok(/no file.*Rust/u.test(gap()?.why), "a config that omits all code still names the Rust gap");
narrow(["client.js"]);
ok(gap()?.partial && retryRust().status === 0 && row() === earlier, "a narrower config and a previous command cannot hide Rust or replace that command");
place(manifest, earlier.replace("node vendor/", "node ./vendor/"));
const outside = gap();
ok(outside?.partial && /shape.*"code".*outside.*"tests".*vendor\/core\/scripts\/strength-report/u.test(outside.why),
  "a tool for omitted Rust sources also needs the code and test paths set correctly", outside?.why);
place(manifest, earlier);
place("checks/shape.json", "{broken");
ok(/config.*Rust/iu.test(gap()?.why), "a broken config cannot give Stryker credit for Rust");
narrow(["client.js"]);
git(sample, "add", "client.js", "check.test.js");
fs.unlinkSync(path.join(sample, "client.js"));
ok(/no .*source files/iu.test(gap()?.why), "a missing JavaScript file in the index is no match on disk");
place("client.js", "export const a = 1;");
narrow(["lib.rs"]);
const only = gap();
ok(only && !only.partial && /Rust/u.test(only.why), "a stale Stryker row cannot get credit for Rust alone", only?.why);
place(manifest, start + localCommand);
ok(!gap() && retryRust().status === 0 && row() === start + localCommand, "the project tool decides which languages it measures");
fs.mkdirSync(path.join(sample, "vendor/core"), { recursive: true });
for (const f of ["lib.rs", "only.test.rs"]) fs.renameSync(path.join(sample, f), path.join(sample, "vendor/core", f));
narrow(["client.js"]);
place(manifest, earlier);
ok(!gap(), "Rust inside a relocated copy leaves the JavaScript control unchanged");
done("mutation tool advice");
