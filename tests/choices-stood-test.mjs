// Tests of the records' check (choices-check.mjs, run by choices.mjs) on a record of a choice already made (tasks/choices.md,
// "The choices a project already made are recorded too"; #1118): one a pull request adds with its line "Stood before:"
// and no line "Reopens it:" fails, saying its mend; one with both, one that stood at the base, and an argued record are
// clean. git and Node's own modules.
//
//   node tests/choices-stood-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { argued } from "../scripts/choices-check.mjs";
import { mended } from "../scripts/mend.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const here = fileURLToPath(new URL("../scripts", import.meta.url));

const signed = "## Choice: no build step\n- Chosen for: pages served as written.\n- Stood before: at the start, in 2025.\n- Reopens it: a page past 1 MB.\n";
const unsigned = "## Choice: one platform\n- Chosen for: the runner at hand.\n- Stood before: at the start, in 2025.\n";
const emptySign = "## Choice: one database\n- **Stood before:** at the start.\n- **Reopens it:**\n";
const argue = "## Choice: argued\n- Oak: kept (found).\n- Looked for: none found.\n- The blind pick: the same.\n- The judgment: it stands.\n";
const names = recs => recs.map(r => r.name).join();

// ---- known breaches ----
ok(names(argued(unsigned, "").unsigned) === "one platform", "a record of a choice already made that a change adds with no line \"Reopens it:\" is read as unsigned");
ok(names(argued(emptySign, "").unsigned) === "one database", "a bold label with nothing after it names no sign");
ok(names(argued(`${signed}\n${unsigned}`, signed).unsigned) === "one platform", "beside one that stood, only the one the change adds is read");
ok(names(argued(unsigned.replace("one platform", "bound to one platform"), unsigned).unsigned) === "bound to one platform",
  "a record is known by its name, so one that stood unsigned and whose heading a change renames reads as one it adds");

// ---- known clean cases ----
ok(argued(signed, "").unsigned.length === 0, "one with its lines \"Stood before:\" and \"Reopens it:\" is clean");
ok(argued(unsigned, unsigned).unsigned.length === 0, "one that stood at the base, unsigned, is not the change's (core-changes/projects.md, \"Nothing locks a project\")");
ok(argued(argue, "").unsigned.length === 0, "an argued record is no record of a choice already made, whatever its sign");
ok(argued(signed, "").failed.length === 0 && names(argued(unsigned, "").listed) === "one platform", "a record of a choice already made is still not asked the argued lines");

// ---- the check from the command line, on a project's history ----
const hist = scratchDir("choices-stood-");
try {
  const h = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: hist, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const put = text => { fs.mkdirSync(path.join(hist, "docs"), { recursive: true }); fs.writeFileSync(path.join(hist, "docs/choices.md"), text); h("add", "-A"); h("commit", "-q", "-m", "records"); return h("rev-parse", "HEAD").trim(); };
  const check = b => { const r = spawnSync(process.execPath, [path.join(here, "choices.mjs")], { cwd: hist, encoding: "utf8", env: { ...process.env, CHOICES_BASE: b } }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; };
  h("init", "-q", "-b", "main");
  const base = put(signed);
  fs.writeFileSync(path.join(hist, "docs/choices.md"), `${signed}\n${unsigned}`);
  let c = check(base);
  ok(c.status === 1 && /FAIL: `docs\/choices\.md`: the record "one platform", a choice already made that this change adds, says when it stood on its line "Stood before:" but names no sign on a line that opens "Reopens it:"/.test(c.out) && mended(c.out),
    "the check fails a change that adds one unsigned, saying its mend", c.out);
  ok(/`docs\/choices\.md`: every record this change adds is argued in full; 1 of a choice already made with no sign; 2 listed, not failed\.$/m.test(c.out),
    "and its last line counts it, never saying all is well beside a failure", c.out);
  fs.writeFileSync(path.join(hist, "docs/choices.md"), `${signed}\n${unsigned}- Reopens it: its tests cannot run where its sessions work.\n`);
  c = check(base);
  ok(c.status === 0 && !/FAIL/.test(c.out), "and passes it once it names its sign", c.out);
  const stood = put(`${signed}\n${unsigned}`);
  fs.writeFileSync(path.join(hist, "docs/choices.md"), `${signed}\n${unsigned}\n${argue}`);
  c = check(stood);
  ok(c.status === 0 && !/FAIL/.test(c.out), "one that stood unsigned at the base fails nothing in a later change", c.out);
} finally { removeScratch(hist); }

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
