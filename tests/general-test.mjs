// Checks the words check (scripts/general.mjs) on a scratch repository: a word that fits only some projects
// fails in the floor or a module; under the dated records' folders a gendered pronoun fails only in a line a change
// adds, read against the base, and not in a line quoting the owner, nor in an older line, nor without a base. A phrase
// a rule may not use fails in a line a change adds to a rule file and is only reported where it stood before, moved
// word for word, quoted, in code marks or read without a base; so does one in a Markdown template of a folder the list
// names, among them a title or a stake a brief may not give (#282). On Linux and on Windows. Git and Node's own modules.
//
//   node tests/general-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MARK } from "../scripts/guards.mjs";
import { mended } from "../scripts/mend.mjs";
import { ruleOf } from "../scripts/printer.mjs";
import { root, scratch, scratchDir } from "../scripts/scratch-core.mjs";
import { foregroundMaintenance } from "../scripts/scratch-git.mjs";
import { processFailure } from "./scratch-core-test.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 600).replace(/\n/g, "\n     ")}`}`); } };
const script = fileURLToPath(new URL("../scripts/general.mjs", import.meta.url));
const tmp = scratchDir("general-test-");
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
Object.assign(env, { GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" });
const git = (dir, ...args) => execFileSync("git", [...foregroundMaintenance, ...args], { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const config = { paths: ["floor", "tasks"], exempt: [], words: [
  { pattern: "\\bgames?\\b", say: "the project" },
  { pattern: "\\b(he|him|his|himself|she|her|hers|herself)\\b", say: "the owner", added: ["archive", "reports"] }],
  phrases: { paths: ["floor", "tasks", "AGENTS.md"], list: [{ pattern: "\\bshould consider\\b", say: "name who does what" }] } };

// Each case checks its own exit and output. A failed process supplies neither (#3460).
const output = r => `${r.stdout}${r.stderr}`;
function wordsResult(result) {
  if (result.error || result.signal) {
    return { status: null, out: `scripts/general.mjs: ${processFailure(result, null, output)}` };
  }
  return { status: result.status, out: output(result) };
}
for (const status of [0, 1]) {
  const denied = wordsResult({ status, error: { code: "EPERM" }, stdout: "", stderr: "" });
  ok(denied.status === null && denied.out === "scripts/general.mjs: process error EPERM", `a process error invalidates exit ${status}`);
  const stopped = wordsResult({ status, signal: "SIGTERM", stdout: "partial", stderr: "output" });
  ok(stopped.status === null && stopped.out === "scripts/general.mjs: terminated by signal", `a signal invalidates exit ${status} and partial output`);
}

let n = 0;
// A repository whose first commit holds `start` and whose second adds `change`; the check's exit and words.
function words(start, change, base = true, json = config) {
  const dir = path.join(tmp, `repo-${++n}`);
  const put = files => { for (const [f, text] of Object.entries(files)) { if (text === null) { fs.rmSync(path.join(dir, f)); continue; } fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); } };
  fs.mkdirSync(dir);
  git(dir, "init", "-q", "-b", "main");
  put({ "floor/a.md": "# The floor\n", "tasks/b.md": "# A module\n", "AGENTS.md": "# Here\n", "general.json": JSON.stringify(json), ...start });
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  put(change);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "--allow-empty", "-m", "a change");
  const r = spawnSync(process.execPath, [script, "general.json", ...(base ? ["--base", "HEAD^1"] : [])], { cwd: dir, env, encoding: "utf8" });
  return wordsResult(r);
}
const OLD = "1. **1 November** (a game). The owner said, and he meant it:\n\n   > Fine.\n";

let r = words({}, { "tasks/b.md": "# A module\n\nFor every game.\n" });
ok(r.status === 1 && r.out.includes("tasks/b.md:3") && /fits only some projects\. Mend: say /.test(r.out) && mended(r.out), "a word that fits only some projects fails in a module, by file and line", r.out);
r = words({ "archive/items.md": OLD }, { "archive/items.md": `${OLD}\n2. **2 November**. Asked, he said yes.\n` });
ok(r.status === 1 && r.out.includes("archive/items.md:5:") && !r.out.includes("archive/items.md:1:") && mended(r.out), "a pronoun for the owner in a line a change adds to the archive fails, by its line; the older line in the same file does not", r.out);
r = words({}, { "reports/2026-11-13-x.md": "# A report\n\nThe owner read it, and his answer was yes.\n" });
ok(r.status === 1 && r.out.includes("reports/2026-11-13-x.md:3"), "so does one in a new report", r.out);
// #2994: binary evidence adds no prose and excuses no moved lines.
const prose = "Asked, he said yes.\n";
const prefix = Buffer.from([0, 255, 10]);
const media = Buffer.concat([prefix, Buffer.from(prose)]);
const clip = Buffer.concat([prefix, Buffer.alloc(4, 10)]); // Header beyond three lines of context.
r = words({ "reports/clip": clip, "archive/note": prose }, {
  ".gitattributes": "reports/* diff\n", "reports/new": media, "reports/clip": Buffer.concat([clip, Buffer.from(prose)]),
  "archive/note": media, "reports/moved": prose, "archive/empty": "",
  "reports/edge": Buffer.concat([Buffer.alloc(7999, 120), media])
});
ok(r.status === 0 && r.out.includes("0 lines added under archive, reports"),
  "new binary evidence, an edit below an unchanged binary header and a binary replacement contribute no lines, and the displaced text can move once", r.out);
r = words({ "reports/clip": media, "archive/old": media }, {
  "reports/clip": prose, "archive/old": null, "reports/copy": prose
});
ok(r.status === 1 && ["reports/clip:1:", "reports/copy:1:"].every(f => r.out.includes(`FAIL ${f}`)) && mended(r.out),
  "text replacing binary evidence is all new, even a matching line, and deleting binary evidence excuses no copy", r.out);
r = words({ "reports/é a.webm": `One.\0\n${prose}Old.\n` }, {
  ".gitattributes": "*.webm binary\n", "reports/é a.webm": `One.\0\n${prose}New.\nThen she did.`,
  "archive/plain": Buffer.concat([Buffer.from([255, 10]), Buffer.from(prose)]),
  "archive/past": Buffer.concat([Buffer.alloc(8000, 120), media])
});
ok(r.status === 1 && r.out.includes("FAIL reports/é a.webm:4:") && !r.out.includes("reports/é a.webm:2:")
  && r.out.includes("FAIL archive/plain:2:") && r.out.includes("FAIL archive/past:2:"),
  "an attribute, media suffix and NUL in UTF-8 leave new prose checked by line, as do invalid bytes without a NUL in the first 8000 bytes", r.out);
// Keep gitCall's elapsed time at zero. A partial diff can look useful even with status zero.
const cwd = path.join(tmp, `repo-${n}`);
fs.writeFileSync(path.join(cwd, "cut.mjs"), `
  import child from "node:child_process";
  import { syncBuiltinESMExports } from "node:module";
  Date.now = () => 0;
  const run = child.spawnSync;
  child.spawnSync = (cmd, args, opts) => {
    if (cmd !== "git" || !args.includes("diff")) return run(cmd, args, opts);
    if (opts.maxBuffer !== 256 * 1024 * 1024 || opts.timeout !== 5000) throw Error("wrong Git limits");
    return { status: 0, error: { code: process.env.CUT }, stdout: "+++ b/reports/cut\\n@@ -0,0 +1 @@\\n+Then she did.\\n" };
  };
  syncBuiltinESMExports();
`);
for (const CUT of ["ENOBUFS", "ETIMEDOUT"]) {
  const cut = spawnSync(process.execPath, ["--import", "./cut.mjs", script, "general.json", "--base", "HEAD^1"],
    { cwd, env: { ...env, CUT }, encoding: "utf8" });
  ok(cut.status === 1 && cut.stdout.includes("Git could not give the changes")
    && !/reports\/cut|lines added under/u.test(cut.stdout) && mended(cut.stdout), `${CUT} refuses partial output at the declared Git limits`, cut.stdout + cut.stderr);
}
r = words({}, {}, true, { ...config, words: [{ ...config.words[1], added: [":(invalid)"] }] });
ok(r.status === 1 && r.out.includes("Git could not give the changes") && mended(r.out),
  "a failed Git diff refuses the change with a mend", r.out);
// (a file's name the change chooses is printed as text alone, no workflow command read in it; #1348; Windows holds no
// ":" in a name)
if (process.platform !== "win32") {
  r = words({}, { "archive/x::notice::y##[group]z.md": "Asked, he said yes.\n" });
  ok(r.status === 1 && r.out.includes("archive/x: :notice: :y# #[group]z.md:1:") && !/::|##\[/u.test(r.out), "a failing line names a file whose name holds \"::\" and \"##[\" with each pair broken", r.out);
}
r = words({ "archive/items.md": OLD }, { "archive/items.md": `${OLD}\n2. **2 November**. Asked, the owner said:\n\n   > She can have it, he said.\n` });
ok(r.status === 0, "a line quoting the owner's own words is not read: they are kept as said", r.out);
r = words({ "archive/items.md": OLD }, { "floor/a.md": "# The floor\n\nNothing here.\n" });
ok(r.status === 0, "an older record left as it was passes, whatever it holds", r.out);
r = words({}, { "archive/items.md": "Asked, he said yes.\n" }, false);
ok(r.status === 0 && r.out.includes("no --base given"), "without a base the records are not read, and it says so", r.out);
r = words({}, { "archive/items.md": "One.\n++ Asked, he said yes.\nThen she did.\n" });
ok(r.status === 1 && r.out.includes("archive/items.md:2:") && r.out.includes("archive/items.md:3:"), "an added line that starts as a diff's file header does is read as the line it is, and the lines after it keep their numbers", r.out);
r = words({ "archive/old.md": `${OLD}\n2. **2 November**. Then he asked again.\n` }, { "archive/old.md": null, "archive/moved.md": `${OLD}\n2. **2 November**. Then he asked again.\n` });
ok(r.status === 0, "a record moved to another file, its lines taken away and added word for word, is not new text", r.out);
r = words({ "archive/old.md": `${OLD}\n2. **2 November**. Then he asked again.\n` }, { "archive/old.md": null, "archive/moved.md": `${OLD}\n2. **2 November**. Then he asked again.\n`, "reports/new.md": "Then he asked again.\n2. **2 November**. Then he asked again.\n" });
ok(r.status === 1 && /reports\/new\.md:2: "he"/.test(r.out), "a moved line added a second time is new text: each line taken away excuses one", r.out);
// (a model's name, in its own case, outside the tools' parts alone: #467)
const models = { ...config, paths: ["floor", "tasks", "tools"], words: [...config.words, { pattern: "\\b(?:Opus|Fable)\\b", case: true, outside: ["tools"], say: "the tier" }] };
r = words({}, { "tasks/b.md": "# A module\n\nThe builder runs on Opus.\n", "tools/c.md": "# A part\n\nStrongest: Opus. A fable here.\n" }, true, models);
ok(r.status === 1 && r.out.includes("tasks/b.md:3") && !r.out.includes("tools/c.md") && mended(r.out), "a model's name fails in a module and passes in a tool's part (#467)", r.out);
r = words({}, { "tasks/b.md": "# A module\n\nA fable, and an opus.\n", "tools/c.md": "# A part\n" }, true, models);
ok(r.status === 0, "a word matched in its own case passes in another case", r.out);
// (a model's version or id, in a tool's part too: tools/claude.md, "Name models by family alone"; the core's own entry)
const family = JSON.parse(fs.readFileSync(path.join(path.dirname(script), "general.json"), "utf8")).words.find(w => w.say.includes("Name models by family alone"));
const versions = { ...config, paths: ["floor", "tasks", "tools"], words: [...config.words, family] };
const breaches = ["Strongest: Opus 5.5.", "Middle: Sonnet-4.", "Light: Haiku4.", "Scarce top: Fable 5.2.", "An id: claude-opus-5-5.", "An id run together: claude-sonnet5.", "An old id: claude-3-5-sonnet.", "An old name: Claude 3.5 Sonnet.", "Another: Claude 3 Opus.", "A third: Claude 3 Fable.", "A light id: claude-haiku-4-5.", "A scarce id: claude-fable-5-2."];
r = words({}, { "tools/c.md": `# A part\n\n${breaches.join("\n")}\n`, "tasks/b.md": "# A module\n\nOn Fable 5.2.\n" }, true, versions);
ok(Boolean(family) && r.status === 1 && breaches.every((_, k) => r.out.includes(`FAIL tools/c.md:${k + 3}:`)) && r.out.includes("FAIL tasks/b.md:3:") && r.out.includes("\"Opus 5\" names a model's version or id. Mend: say the model's family alone") && mended(r.out), "each form of a model's version or id fails on its own line, in a tool's part and in a module, with its own reason", r.out);
r = words({}, { "tools/c.md": "# A part\n\nStrongest: Opus, at high; middle, Sonnet; light, Haiku; scarce top, Fable.\nThe claude-code CLI, an opus 5, Haiku, 3 of them.\nA MagnumOpus5, a preclaude-3 and a NotClaude 3 Opus.\nA list run together: Haiku,3.\nClaude Opus, and Claude 3 builders.\n" }, true, versions);
ok(Boolean(family) && r.status === 0, "a family's name alone, a word in another case, a number after a comma (with or without a space), a name inside a word and a number with no family after it pass", r.out);
const bad = spawnSync(process.execPath, [script, "general.json", "--base", "--ext-diff"], { cwd: path.join(tmp, "repo-1"), env, encoding: "utf8" });
const none = spawnSync(process.execPath, [script, "general.json", "--base", "no-such-commit"], { cwd: path.join(tmp, "repo-1"), env, encoding: "utf8" });
ok(bad.status === 1 && none.status === 1 && /--base needs a commit/.test(bad.stdout + none.stdout) && mended(bad.stdout) && mended(none.stdout), "a --base that is an option, or no commit, is refused", `${bad.stdout}${bad.stderr}${none.stdout}`);
const printer = path.join(root, "scripts/printer.mjs");
for (const [args, mend] of [[["scripts/general.json", "--base", "no-such-commit"], /fetch the base/u], [["missing-general.json"], /name the config's own file/u]]) {
  const printed = spawnSync(process.execPath, [printer, process.execPath, script, ...args], { cwd: root, env, encoding: "utf8" });
  ok(printed.status === 1 && mended(printed.stdout) && mend.test(printed.stdout) && !printed.stderr.includes("The check scripts/general.mjs"),
    `the printer gives the mend for ${args.join(" ")} without rule text`, `${printed.stdout}${printed.stderr}`);
}
r = words({}, { "tasks/b.md": "# A module\n\nAsked, he said yes.\n" });
ok(r.status === 1, "in the floor and the modules the pronoun fails wherever it stands, as before", r.out);

// the phrases a rule may not use
const RULE = "- The builder should consider a test.\n";
r = words({}, { "tasks/b.md": `# A module\n\n${RULE}` });
ok(r.status === 1 && r.out.includes("tasks/b.md:3:") && r.out.includes("in a rule or brief this change writes. Mend: name who does what") && mended(r.out), "a phrase a rule may not use fails in a line a change adds to a module, by file and line", r.out);
r = words({}, { "AGENTS.md": `# Here\n\n${RULE}` });
ok(r.status === 1 && r.out.includes("AGENTS.md:3:"), "and in a line a change adds to a rule file the list names", r.out);
r = words({ "tasks/b.md": `# A module\n\n${RULE}` }, { "floor/a.md": "# The floor\n\nNothing here.\n" });
ok(r.status === 0 && /tasks\/b\.md:3: "should consider" reported/.test(r.out), "one that stood before the change is reported, and passes", r.out);
r = words({ "tasks/b.md": `# A module\n\n${RULE}` }, { "tasks/b.md": "# A module\n", "floor/a.md": `# The floor\n\n${RULE}` });
ok(r.status === 0 && r.out.includes("floor/a.md:3:") && r.out.includes("reported"), "one moved word for word to another rule file is reported, not failed", r.out);
r = words({}, { "tasks/b.md": "# A module\n\n> The owner: we should consider it.\n\n- A phrase is named in code marks: `should consider`.\n" });
ok(r.status === 0 && !r.out.includes("tasks/b.md:"), "one in a line quoting the owner, or in code marks, is not read", r.out);
r = words({}, { "tasks/b.md": `# A module\n\n${RULE}` }, false);
ok(r.status === 0 && r.out.includes("only reported") && r.out.includes("tasks/b.md:3:"), "without a base each is only reported, and it says so", r.out);
r = words({}, { "floor/a.md": "# The floor\n\nNothing here.\n" }, true, { ...config, phrases: { paths: ["floor"], list: [] } });
ok(r.status === 1 && r.out.includes("list of phrases a rule may not use is empty") && mended(r.out), "an empty list of phrases fails: it would pass anything", r.out);
r = words({}, { "floor/a.md": "# The floor\n\nNothing here.\n" }, true, { ...config, phrases: { paths: ["rules"], list: config.phrases.list } });
ok(r.status === 1 && r.out.includes("not there: rules") && mended(r.out), "a file or folder of the list that is not there fails", r.out);
const missingPhrases = path.join(tmp, `repo-${n}`), mark = "ab".repeat(16);
for (const violation of [false, true]) {
  if (violation) fs.writeFileSync(path.join(missingPhrases, "tasks/b.md"), "For every game.\n");
  const shown = spawnSync(process.execPath, [script, "general.json"], { cwd: missingPhrases, env: { ...env, [MARK]: mark }, encoding: "utf8" });
  ok(shown.status === 1 && shown.stdout.includes("not there: rules") && shown.stdout.includes("fits only some projects") === violation
    && shown.stderr.includes(`${mark}::rules::[]`) === !violation,
    `missing phrase inputs leave ${violation ? "the word violation's rules available" : "no rule firing"}`, `${shown.stdout}${shown.stderr}`);
}

// a brief is written as a rule is (tasks/helpers.md; #282): the list reads the starter kit's templates too, and holds
// a title and a stake that are not real
const kit = { ...config, phrases: { ...config.phrases, paths: [...config.phrases.paths, "setup/template"] } };
r = words({}, { "setup/template/AGENTS.md.tmpl": `# {{project}}\n\n${RULE}`, "setup/template/workflows/a.yml.tmpl": "# should consider\n" }, true, kit);
ok(r.status === 1 && r.out.includes("setup/template/AGENTS.md.tmpl:3:") && !r.out.includes("a.yml.tmpl") && mended(r.out), "one in a line a change adds to a Markdown template of a folder the list names fails; a workflow's template is not read", r.out);
r = words({}, { "tasks/a b.md": `# A module\n\n${RULE}`, "tasks/\u00e9.md": `# A module\n\n${RULE}`, "tasks/more/c.md": `# A module\n\n${RULE}`, "setup/template/x y.md.tmpl": `# {{project}}\n\n${RULE}`, "tasks/z.yml.tmpl": "# should consider\n" }, true, kit);
ok(r.status === 1 && ["tasks/a b.md:3:", "tasks/\u00e9.md:3:", "tasks/more/c.md:3:", "setup/template/x y.md.tmpl:3:", "tasks/z.yml.tmpl:1:"].every(f => r.out.includes(`FAIL ${f}`)), "one added to a file whose name git quotes (a space, a letter beyond ASCII) or that stands in a subfolder fails too, and so does a template of another kind outside a folder of templates", r.out);
const real = JSON.parse(fs.readFileSync(path.join(path.dirname(script), "general.json"), "utf8"));
const primed = { ...kit, phrases: { ...kit.phrases, list: real.phrases.list } };
r = words({}, { "setup/template/AGENTS.md.tmpl": "# {{project}}\n\nYou are a world-class expert in this stack.\nThe fate of the world rests on it, and I will tip you.\n" }, true, primed);
ok(r.status === 1 && r.out.includes("AGENTS.md.tmpl:3:") && r.out.includes("AGENTS.md.tmpl:4:") && /by what it does/.test(r.out) && /real reason/.test(r.out) && mended(r.out), "the core's list fails a brief that calls its reader an expert or gives it stakes that are not real", r.out);
r = words({ "setup/template/AGENTS.md.tmpl": "# {{project}}\n" }, { "tasks/b.md": "# A module\n\n- You built none of this; find what is wrong with it, as a demanding expert would. Its lower stakes stay low.\n" }, true, primed);
ok(r.status === 0, "a role named by what it does, an expert named as a standard and stakes as a measure pass", r.out);

// (only real files of the checkout's own are read: a tracked link is refused, with its mend, and nothing it leads to is
// read; a folder of a file's name is no file)
if (process.platform !== "win32") {
  const dir = path.join(tmp, "links"), outside = path.join(tmp, "outside.md");
  fs.mkdirSync(path.join(dir, "tasks", "d.md"), { recursive: true }); fs.mkdirSync(path.join(dir, "floor"));
  fs.writeFileSync(outside, "For every game.\n"); fs.writeFileSync(path.join(dir, "floor", "a.md"), "# The floor\n"); fs.writeFileSync(path.join(dir, "AGENTS.md"), "# Here\n");
  fs.writeFileSync(path.join(dir, "general.json"), JSON.stringify(config));
  fs.symlinkSync(outside, path.join(dir, "tasks", "c.md")); fs.symlinkSync("/dev/null", path.join(dir, "tasks", "e.md"));
  git(dir, "init", "-q", "-b", "main"); git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", "links");
  const got = spawnSync(process.execPath, [script, "general.json"], { cwd: dir, env, encoding: "utf8", timeout: 60000 }), out = `${got.stdout}${got.stderr}`;
  ok(got.status === 1 && /tasks\/c\.md is a symbolic link/u.test(out) && /tasks\/e\.md is a symbolic link/u.test(out) && !/tasks\/c\.md:1/u.test(out) && !/EISDIR/u.test(out) && mended(out),
    "a tracked link where the rules stand is refused, with its mend, and nothing it leads to is read; a folder of a file's name is none", out);
}

// The printer needs the core's own rules, holder entries and a real change to a dated record.
const fixture = scratch("general-rules-");
const write = (file, text) => fs.writeFileSync(path.join(fixture.core, file), text);
const printed = (file = "scripts/general.json") => fixture.run(fixture.core, "scripts/printer.mjs", process.execPath, "scripts/general.mjs", file, "--base", fixture.pin);
write("reports/fixture.md", prose);
fixture.git(fixture.core, "add", "reports/fixture.md");
fixture.git(fixture.core, "commit", "-qm", "add a record");
const key = "core-changes/rules.md: Rules are written for any project";
const focused = await ruleOf(process.execPath, [script], root, JSON.stringify([key]));
const all = await ruleOf(process.execPath, [script], root);
r = printed();
ok(r.status === 1 && r.out.includes('FAIL reports/fixture.md:1: "he"') && mended(r.out)
  && focused.includes("What the session") && focused.includes("**Rules are written for any project") && focused !== all && r.out.includes(focused),
  "an added pronoun gives its mend, its whole rule alone and what the session does", r.out);
const direct = fixture.run(fixture.core, "scripts/general.mjs", "scripts/general.json", "--base", fixture.pin);
const pattern = real.words.find(w => w.added).pattern;
ok([direct, r].every(result => result.status === 1 && result.out.includes(`1 lines added under archive, reports since ${fixture.pin}`)
  && !result.out.includes(pattern)), "the command and printer give the count and scope without the search pattern", r.out);
function fallback(json, diagnostic, file = "scripts/general.json") {
  write(file, JSON.stringify(json));
  const result = printed(file);
  ok(result.status === 1 && result.out.includes("FAIL reports/fixture.md:1:") && result.out.includes(diagnostic) && all && result.out.includes(all),
    `the full set stays for ${file} with ${diagnostic}`, result.out);
}
fallback(real, '"he" in a line', "custom.json");
fallback({ ...real, words: [{ ...config.words[1], pattern: "Asked" }] }, '"Asked" in a line');
fallback({ ...real, words: [{ ...config.words[1], added: ["reports"] }] }, "lines added under reports");
fallback({ ...real, phrases: { ...real.phrases, paths: ["missing"] } }, "not there: missing");
write("tasks/fixture.md", "For every game.\n");
fallback(real, "fits only some projects");

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on the words check`);
process.exitCode = failed ? 1 : 0;
