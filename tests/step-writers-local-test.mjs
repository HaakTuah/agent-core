// Step writers need a definite answer from Git before touching local work (#2965).
import fs from "node:fs";
import path from "node:path";
import { root as core, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { firstTypes } from "../scripts/kit-types.mjs";
import { setAside } from "../scripts/steps.mjs";
import { Busy, put as writeFile, MANIFEST, Unwritten, held, marksWritten, writable } from "../scripts/step-writers.mjs";

const { fresh, git, tmp, env, run } = scratchRepositories("local-work-"), root = fresh("project");
const { ok, done } = tally();
const put = (f, text) => fs.writeFileSync(path.join(root, f), text);
const marks = "sizes.json", read = () => fs.readFileSync(path.join(root, marks), "utf8");
const write = busy => marksWritten({ root, read }, { marks, json: {} }, j => { j.total = 2; }, busy);
function refused(run, check) {
  try { run(); } catch (e) { return e instanceof Unwritten && check(e); }
  return false;
}
put(marks, "{}\n");
put(".gitignore", "ignored\n");
const pinned = c => `Core: ${CORE} at ${c.repeat(40)}, copied whole under core/\n`;
put(MANIFEST, pinned("a"));
git(root, "add", "-A");
git(root, "commit", "-qm", "start");
const clean = held(root);
ok(!clean.size && write(clean)[0] === marks && JSON.parse(read()).total === 2, "a clean file can be written");
put(MANIFEST, pinned("b"));
put("draft", "local");
const busy = held(root);
ok(!busy.has(MANIFEST) && busy.has("draft") && refused(() => write(busy), e => e instanceof Busy), "only the pin change is allowed");
ok(refused(() => writable({ root }, "ignored", busy), e => /git ignores/u.test(e.message)), "ignored files stay protected");

const unknown = e => /git.*check.*again/iu.test(e.message) && !e.message.includes("fixture-detail") && !e.message.includes(tmp);
const bare = path.join(tmp, "bare");
git(tmp, "init", "--bare", "-q", bare);
ok(refused(() => held(bare), unknown), "an unavailable listing gives safe guidance");
ok(refused(() => writable({ root: bare }, marks, clean), unknown), "an unavailable ignore check gives safe guidance");
// Ask Git for a diagnostic without depending on file permissions or the wording of a warning.
const trace = process.env.GIT_TRACE, before = read();
try {
  process.env.GIT_TRACE = "fixture-detail";
  ok(refused(() => held(root), unknown), "an uncertain listing stops the writers");
  ok(refused(() => write(clean), unknown) && read() === before, "an uncertain ignore check leaves the file untouched");
} finally {
  if (trace === undefined) delete process.env.GIT_TRACE;
  else process.env.GIT_TRACE = trace;
}
const saved = "local work\n", change = () => put(marks, saved);
const pin = () => fs.readFileSync(path.join(root, MANIFEST), "utf8");
const p = { root };
put(MANIFEST, pinned("c"));
ok(refused(() => writable(p, MANIFEST, busy), () => true) && pin() === pinned("c"), "even an allowed pin must still be the one verified");
git(root, "add", "--", MANIFEST);
put(MANIFEST, pinned("d"));
const pins = held(root);
writable(p, MANIFEST, pins);
writeFile(p, MANIFEST, pin() + "changed by a step\n");
ok(!setAside(root, [MANIFEST], () => { throw new Error(); }, pins) && pin() === pinned("d") && git(root, "show", ":" + MANIFEST) === pinned("c").trim(),
  "recovery keeps the staged and working pins distinct");
git(root, "checkout", "-q", "HEAD", "--", MANIFEST);
const late = "later.json";
writable(p, late, held(root));
put(".gitignore", "ignored\nlater.json\n");
ok(refused(() => writeFile(p, late, "{}"), () => true) && !fs.existsSync(path.join(root, late)), "a newly ignored destination stays absent");
const absent = "new.json";
writable(p, absent, held(root));
put(absent, saved);
ok(refused(() => writeFile(p, absent, "{}"), () => true) && fs.readFileSync(path.join(root, absent), "utf8") === saved, "a save at a formerly vacant destination survives");
const reset = () => git(root, "checkout", "-q", "HEAD", "--", marks);
for (const flag of ["assume-unchanged", "skip-worktree"]) {
  reset();
  git(root, "update-index", "--" + flag, marks);
  change();
  ok(refused(() => write(held(root)), () => true) && read() === saved, "local work survives a nonstandard index entry");
  git(root, "update-index", "--no-" + flag, marks);
}
reset();
const initial = held(root);
change();
ok(refused(() => write(initial), () => true) && read() === saved, "a save after the first listing survives");
reset();
ok(refused(() => marksWritten({ root, read }, { marks, json: {} }, change, held(root)), () => true) && read() === saved, "a save during preparation survives");
reset();
const ignored = path.join(root, "ignored");
fs.linkSync(path.join(root, marks), ignored);
ok(refused(() => write(held(root)), () => true) && fs.readFileSync(ignored, "utf8") === "{}\n", "a second name stays untouched");
fs.unlinkSync(ignored);
reset();
const permit = held(root);
write(permit);
ok(write(permit)[0] === marks, "a second step may update the first one's work");
const stepText = read();
change();
let pushed = false;
ok(refused(() => setAside(root, [marks], () => { pushed = true; }, permit), () => true) && !pushed && read() === saved, "a later save stops the stash itself");
put(marks, stepText);
ok(refused(() => setAside(root, [marks], () => { change(); git(root, "add", "--", marks); put(marks, stepText); throw new Error(); }, permit), () => true)
  && read() === stepText && git(root, "show", ":" + marks) === saved.trim(), "recovery leaves a later staged change intact even with the original output on disk");
git(root, "reset", "-q", "--", marks);
ok(refused(() => setAside(root, [marks], () => { change(); git(root, "add", "--", marks); throw new Error(); }, permit), () => true)
  && read() === saved && git(root, "show", ":" + marks) === saved.trim(), "recovery leaves later saves and staging intact");

// The starter already has staged files. Leave them staged and the type setup visibly pending.
fs.mkdirSync(path.join(root, "core/scripts"), { recursive: true });
put("core/scripts/kit-types.mjs", "");
put("src.js", "");
put("tests.js", "");
fs.mkdirSync(path.join(root, ".github"));
put(".github/shape.json", JSON.stringify({ code: ["src.js"], tests: ["tests.js"], baseline: "baseline.json" }));
const prior = git(root, "write-tree"), messages = [], log = console.log;
try {
  process.env.GIT_TRACE = "fixture-detail";
  console.log = line => messages.push(line);
  let result;
  try { result = firstTypes(root, ["src.js"]); } catch { /* must report instead */ }
  console.log = log;
  ok(result?.pending && /git.*again/iu.test(messages.join("")) && !messages.join("").includes("fixture-detail"), "type setup reports a private, retryable refusal");
} finally {
  console.log = log;
  if (trace === undefined) delete process.env.GIT_TRACE;
  else process.env.GIT_TRACE = trace;
}
env.GIT_TRACE = "fixture-detail";
const mutation = run(root, path.join(core, "scripts/mutation-tools.mjs"), "--write");
delete env.GIT_TRACE;
ok(mutation.status === 1 && /git.*again/iu.test(mutation.out) && ![tmp, core, "fixture-detail", "at "].some(t => mutation.out.includes(t))
  && !fs.existsSync(path.join(root, "checks/mutation")) && git(root, "write-tree") === prior, "the mutation command refuses before changing anything and gives safe guidance");
done("protecting local work");
