// Hostile tests of one input the core names under floor rule 5 (floor/topics/input.md): what a pull request changes,
// as reading.mjs's reader of a changed path and of the checkout's rule files (#848, #1382, #673), on a checkout made
// here.
// Each case is tried with what a branch could hold, as its shape allows: too long, the wrong type, markup, a file path,
// a number out of range, and nothing at all; each refuses, taking nothing of it as a pass. Test data is made up. Run by
// the core's tests workflow (.github/workflows/tests.yml); split from one file by the reader each case tests (#852). Git
// and Node's own modules.
//
//   node tests/hostile-pr-changes-reading-test.mjs
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { library, regular, shown } from "../scripts/reading.mjs";
import { rules } from "../scripts/rules.mjs";
import { spawnSync } from "../scripts/check-runs.mjs";
import { root } from "../scripts/scratch-core.mjs";
import { raw, prProject } from "../scripts/hostile.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };

const { tmp, env, lines, branch, link, outside } = prProject("reading");

// ---- reading.mjs: a changed path printed through shown(), which a fork's branch names (#1382) ----
// (a bidirectional formatting character would show the printed text reordered, so each is written out as \uXXXX, as a
// control character is; a path holding none is printed as it is spelled)
{
  const bidi = ["\u202a", "\u202b", "\u202c", "\u202d", "\u202e", "\u2066", "\u2067", "\u2068", "\u2069"];
  const odd = `tasks/a${bidi.join("x")}\u0085\u2028\u001b.md`, out = shown(odd);
  ok(!/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(out) && bidi.every(c => out.includes(`\\u${c.charCodeAt(0).toString(16)}`)) && JSON.parse(out) === odd,
    "reading.mjs: a path holding a bidirectional formatting character is printed in quotes with each written out as \\uXXXX, read back as spelled", out);
  ok(shown("tasks/a\u200fb \u00e9.md") === "tasks/a\u200fb \u00e9.md" && shown("tasks/ab.md") === "tasks/ab.md", "reading.mjs: a path with no such character is printed as it is spelled");
}

// ---- reading.mjs: the rule files of a checkout, which a fork's branch may make links (#848) ----
// (a link to a pipe never answers, one to a file outside the checkout is not the checkout's: both read as no file, so the
// check ends at once with a failure naming the file whose "when" it cannot read, never waiting on it)
if (process.platform !== "win32") {
  const rd = path.join(tmp, "reading"), outside = path.join(tmp, "outside-reading");
  for (const d of ["roles", "floor/topics", "tasks"]) fs.mkdirSync(path.join(rd, d), { recursive: true });
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(rd, "floor/security.md"), "# The floor\n");
  fs.writeFileSync(path.join(rd, "roles/builder.md"), "# The builder\n\nRead at the start of every task by the role `builder`.\n");
  fs.writeFileSync(path.join(outside, "x.md"), "# Read when a task calls for it.\n");
  const made = spawnSync("mkfifo", [path.join(outside, "pipe")]).status === 0;
  if (made) {
    fs.symlinkSync(path.join(outside, "pipe"), path.join(rd, "tasks/zero.md"));
    fs.symlinkSync(path.join(outside, "x.md"), path.join(rd, "tasks/out.md"));
    fs.symlinkSync(path.join(outside, "pipe"), path.join(rd, "roles/builder-link.md"));
    fs.symlinkSync(path.join(outside, "pipe"), path.join(rd, "core-manifest.md"));
    const started = Date.now(), r = spawnSync(process.execPath, [path.join(root, "scripts", "reading.mjs"), "--check"], { cwd: rd, env, encoding: "utf8", timeout: 5000 });
    const out = `${r.stdout}${r.stderr}`;
    ok(r.error === undefined && r.status !== null && Date.now() - started < 5000, `reading.mjs --check: a rule file that is a link to a pipe, and the manifest too, is read as no file and never waited on, in ${Date.now() - started} ms`);
    ok(!raw(out) && !out.includes("The floor") && /tasks\/zero\.md/u.test(out) && /tasks\/out\.md/u.test(out) && mended(out), "reading.mjs --check: each link is named as a file that says no when it is read, with its mend, and none is read as the file it leads to");
  } else console.log("not run: reading.mjs: a rule file that is a link to a pipe: no pipe can be made here");
} else console.log("not run: reading.mjs: a rule file that is a link to a pipe: no pipe can be made here (Windows)");

// ---- reading.mjs and rules.mjs: a rule folder that is a link, and a folder and a file link in a rule folder (#848) ----
// (each is refused by name with its mend, a name that holds a line's end shown on one line, and nothing it leads to is
// read, by the reading script's library or the rules' reader; a backslash in a name is a letter here, as the system
// reads it, so the path checked is the path opened)
if (process.platform !== "win32") {
  const rf = path.join(tmp, "reading-folders"), away = path.join(tmp, "away-folders");
  for (const d of ["roles", "floor", "tasks"]) fs.mkdirSync(path.join(rf, d), { recursive: true });
  fs.mkdirSync(away);
  fs.writeFileSync(path.join(rf, "floor/security.md"), "# The floor\n");
  fs.writeFileSync(path.join(rf, "roles/builder.md"), "# The builder\n\nRead at the start of every task by the role `builder`.\n");
  fs.writeFileSync(path.join(away, "x.md"), "# Elsewhere\n\nRead when a task calls for it.\n\n**1. A rule from elsewhere.** Its text.\n");
  fs.symlinkSync(away, path.join(rf, "floor/topics"));
  fs.symlinkSync(away, path.join(rf, "tasks/more"));
  fs.symlinkSync(path.join(away, "x.md"), path.join(rf, "tasks/link.md"));
  fs.symlinkSync(path.join(away, "x.md"), path.join(rf, "floor/more.md"));
  fs.symlinkSync(path.join(away, "x.md"), path.join(rf, "AGENTS.md"));
  fs.symlinkSync(path.join(away, "x.md"), path.join(rf, "tasks/two\nFAIL::##[ lines.md"));
  fs.mkdirSync(path.join(rf, "inbox"));
  fs.writeFileSync(path.join(rf, "inbox/item.md"), "# An item\n");
  fs.symlinkSync(path.join(away, "x.md"), path.join(rf, "inbox\\item.md"));
  const r = spawnSync(process.execPath, [path.join(root, "scripts", "reading.mjs"), "--check"], { cwd: rf, env, encoding: "utf8", timeout: 5000 });
  const out = `${r.stdout}${r.stderr}`;
  const lib = library(rf, ""), fails = out.split("\n").filter(l => l.startsWith("FAIL"));
  ok(r.status === 1 && !raw(out) && ["AGENTS.md", "floor/more.md", "floor/topics", "tasks/more", "tasks/link.md", "tasks/two\\nFAIL: :# #[ lines.md"].every(l => out.includes(`FAIL: ${l.includes("\\") ? `"${l}"` : l} is a symbolic link`)) && fails.length === 6 && mended(out), "reading.mjs --check: a rule folder that is a link, a folder and a file link in a rule folder, one in the floor's folder and the core's AGENTS.md are each refused once with its mend, a name with a line's end on one line", out);
  ok(Object.keys(lib.modules).every(f => !/^floor\/topics\/|^tasks\/(?:more|link|two)/u.test(f)) && lib.links.length === 6, "reading.mjs: the library reads no module through a link, and lists each link it met");
  ok(regular(rf, "inbox/item.md") === "# An item\n" && regular(rf, "inbox\\item.md") === (path.sep === "\\" ? "# An item\n" : null), "reading.mjs: a name with a backslash, a link, is the path checked and the path opened");
  const got = rules(rf, { agents: true });
  ok(!got.some(x => /elsewhere/u.test(`${x.key} ${x.text}`)), "rules.mjs: no rule is read through a folder or a file link in the rule folders");
  // (in a project, the core under core/, a link is named by its path from the project's root, the core's folder once)
  const pj = path.join(tmp, "reading-project");
  for (const d of ["core/roles", "core/floor"]) fs.mkdirSync(path.join(pj, d), { recursive: true });
  fs.writeFileSync(path.join(pj, "core-manifest.md"), "# The core's manifest\n");
  fs.writeFileSync(path.join(pj, "core/floor/security.md"), "# The floor\n");
  fs.writeFileSync(path.join(pj, "core/roles/builder.md"), "# The builder\n\nRead at the start of every task by the role `builder`.\n");
  fs.symlinkSync(path.join(away, "x.md"), path.join(pj, "core/floor/more.md"));
  fs.symlinkSync(path.join(away, "x.md"), path.join(pj, "core/AGENTS.md"));
  const rp = spawnSync(process.execPath, [path.join(root, "scripts", "reading.mjs"), "--check"], { cwd: pj, env, encoding: "utf8", timeout: 5000 });
  const outp = `${rp.stdout}${rp.stderr}`;
  ok(rp.status === 1 && outp.includes("FAIL: core/floor/more.md is a symbolic link") && outp.includes("FAIL: core/AGENTS.md is a symbolic link") && !outp.includes("core/core/") && mended(outp), "reading.mjs --check in a project: each link is named by its path from the project's root, with its mend", outp);
} else console.log("not run: reading.mjs and rules.mjs: a link in a rule folder: links are not made here (Windows)");
// ---- reading.mjs: path patterns a fork's branch writes, tried on its changed paths (#673) ----
// (a module of patterns that pass the one-pass check on a long changed path and fail its walk: the reading stops at its
// budget within 5 s, each module a pattern names called, saying why, so the paths call for more reading, never less)
{
  const rp = path.join(tmp, "reading-steps"), put = (f, text) => { fs.mkdirSync(path.dirname(path.join(rp, f)), { recursive: true }); fs.writeFileSync(path.join(rp, f), text); };
  put("floor/security.md", "# The floor\n");
  put("roles/builder.md", "# The builder\n\nRead at the start by the role `builder`.\n\n**Reads at its start:** `tasks/start.md`.\n");
  put("tasks/start.md", "# Start\n\nRead at the start of every task.\n");
  put("tasks/plain.md", "# Plain\n\nRead when the readme changes: the path `README.md`.\n");
  put("tasks/walked.md", `# Walked\n\nRead when: the paths ${Array.from({ length: 50 }, () => `\`x/${"*a".repeat(240)}q\``).join(", ")}.\n`);
  const started = Date.now(), r = spawnSync(process.execPath, [path.join(root, "scripts", "reading.mjs"), "builder", "--path", `x/${"a/".repeat(1000)}aq`, "--path", "README.md"], { cwd: rp, env, encoding: "utf8", timeout: 5000 });
  const out = `${r.stdout}${r.stderr}`;
  ok(r.status === 0 && Date.now() - started < 5000 && /tasks\/walked\.md +the changed paths, past the steps a reading tries them for/u.test(out) && /tasks\/plain\.md/u.test(out),
    `reading.mjs: path patterns past a reading's budget are read in ${Date.now() - started} ms, within 5 s, each module they name called, saying why`);
}

process.exit(failed ? 1 : 0);
