// Tests of the measure of the core's part of a project builder's start (scripts/project-start.mjs; #2265, point 1;
// #1909) and of size.mjs's mark on it: the files the templates import, the skills' list, the start hook's line as the
// hook really prints it on a clean branch, a core it cannot count, and a change that grows the start past its mark.
// Git and Node's own modules.
//
//   node tests/project-start-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { coreFiles, onNeed } from "../scripts/kit-skills.mjs";
import { ownText } from "../scripts/own-read.mjs";
import { HOOK, TEMPLATES, hookLine, projectStart } from "../scripts/project-start.mjs";
import { PROJECT, capsAt, judged, sizesAt } from "../scripts/size.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const core = coreFiles(root, ownText), got = projectStart(core.read, core.list);
const bytes = f => Buffer.byteLength(core.read(f).replace(/\r\n/gu, "\n"));

// what it counts
ok(got !== null && got.files.includes("floor/security.md") && got.files.includes("roles/builder.md") && got.files.includes("tools/claude.md") && !got.files.includes("core-manifest.md"),
  "it counts the core's files the templates import, and none of the project's own", JSON.stringify(got?.files));
ok(got.imports === got.files.reduce((sum, f) => sum + bytes(f), 0) && got.total === got.imports + got.skills + got.hook, "the imports are those files' bytes, and the total their sum with the skills' list and the hook's line");
const listed = onNeed(core.list, core.read).map(m => `- ${m.name}: ${m.description}\n`).join("");
ok(got.skills === Buffer.byteLength(listed) && got.skills > 0, "the skills' list is a line each, as Claude Code lists them, for a project that takes every module");
ok(got.total <= PROJECT.mark, `it stands within its mark (${got.total} of ${PROJECT.mark})`);

// the hook's line, as the hook prints it on a clean branch
if (process.platform !== "win32") {
  const clean = scratchDir("project-start-hook-");
  try {
    const repo = path.join(clean, "repo");
    spawnSync("git", ["init", "-q", repo]);
    const r = spawnSync("bash", [path.join(root, HOOK), "start"], { input: "{}", encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: repo } });
    ok(r.status === 0 && got.hook > 0 && hookLine(core.read(HOOK)) === r.stdout, "the hook's line is what the start hook prints on a clean branch", JSON.stringify(r.stdout));
  } finally { fs.rmSync(clean, { recursive: true, force: true }); }
}
ok(hookLine("echo nothing\n") === "" && hookLine(null) === "", "a hook with no such line counts nothing");

// a core it cannot count
const without = f => (f === TEMPLATES[1] ? null : core.read(f));
const importsGone = f => (f === "roles/builder.md" ? null : core.read(f));
ok(projectStart(without, core.list) === null && projectStart(importsGone, core.list) === null, "a template, or a file it imports, not there: nothing is counted, so the caller fails");

// the mark, in size.mjs
const at = (total, cap = PROJECT.mark) => [{ what: PROJECT.what, total, cap, kind: "project", said: PROJECT.what }];
const grown = judged(at(PROJECT.mark + 10), { [PROJECT.what]: PROJECT.mark }, {}).fail[0] ?? "";
ok(mended(`FAIL: ${grown}`) && /over its cap\. Mend: say the rules of the files a project's start imports in fewer words/u.test(grown), "a change that grows it past its mark fails, saying the mend", grown);
const lowered = judged(at(PROJECT.mark, PROJECT.mark - 1024), { [PROJECT.what]: PROJECT.mark }, { [PROJECT.what]: PROJECT.mark }).fail[0] ?? "";
ok(/over its mark, which this change lowers/u.test(lowered), "a mark lowered below what stands fails, as the queue's does", lowered);
ok(judged(at(PROJECT.mark + 10), null).task.length === 1, "past it on the default branch, it is a task, never a red");
const base = sizesAt("HEAD");
ok(base !== null && base[PROJECT.what] > 0 && (capsAt("HEAD")[PROJECT.what] ?? PROJECT.mark) % 1024 === 0, "a revision's start and mark are read from git, as a base's are", JSON.stringify({ start: base?.[PROJECT.what], mark: capsAt("HEAD")[PROJECT.what] }));

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on the measure of a project builder's start`);
process.exitCode = failed ? 1 : 0;
