// Tests of the measure of the core's part of a project builder's start (scripts/project-start.mjs; #2265, point 1;
// #1909) and of size.mjs's mark on it: the files the templates import, the skills' list, the start hook's line as the
// hook prints, a core it cannot count, and a change that grows the start past its mark. Git and Node's own modules.
//
//   node tests/project-start-test.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { coreFiles, onNeed } from "../scripts/kit-skills.mjs";
import { ownText } from "../scripts/own-read.mjs";
import { HOOK, TEMPLATES, hookLine, projectStart } from "../scripts/project-start.mjs";
import { PROJECT, capsAt, judged, projectAt, sizesAt } from "../scripts/size.mjs";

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

// the hook's line (that the hook prints just this on a clean branch: tests/work-saved-test.mjs, which starts it)
ok(got.hook > 0 && got.hook === Buffer.byteLength(hookLine(core.read(HOOK))) && /^Before your first change, run the quick check \(the \*quick check\*[^\n]*\n$/u.test(hookLine(core.read(HOOK))),
  "the hook's line is its echo of the quick check, the slot's default in place of a manifest's command", hookLine(core.read(HOOK)));
ok(hookLine("echo nothing\n") === "" && hookLine(null) === "", "a hook with no such line counts nothing");

// a core it cannot count
const without = f => (f === TEMPLATES[1] ? null : core.read(f));
const importsGone = f => (f === "roles/builder.md" ? null : core.read(f));
ok(projectStart(without, core.list) === null && projectStart(importsGone, core.list) === null, "a template, or a file it imports, not there: nothing is counted, so the caller fails");

// the mark, in size.mjs
const at = (total, cap = PROJECT.mark) => [{ what: PROJECT.what, total, cap, kind: "project", said: PROJECT.what }];
const grown = judged(at(PROJECT.mark + 10), { [PROJECT.what]: PROJECT.mark }, {}).fail[0] ?? "";
ok(mended(`FAIL: ${grown}`) && /over its mark\. Mend: say the rules of the files a project's start imports in fewer words/u.test(grown), "a change that grows it past its mark fails, saying the mend", grown);
const lowered = judged(at(PROJECT.mark, PROJECT.mark - 1024), { [PROJECT.what]: PROJECT.mark }, { [PROJECT.what]: PROJECT.mark }).fail[0] ?? "";
ok(/over its mark, which this change lowers/u.test(lowered), "a mark lowered below what stands fails, as the queue's does", lowered);
ok(judged(at(PROJECT.mark + 10), null).task.length === 1, "past it on the default branch, it is a task, never a red");
const base = await sizesAt("HEAD");
ok(base !== null && base[PROJECT.what] > 0 && (capsAt("HEAD")[PROJECT.what] ?? PROJECT.mark) % 1024 === 0, "a revision's start and mark are read from git, as a base's are", JSON.stringify({ start: base?.[PROJECT.what], mark: capsAt("HEAD")[PROJECT.what] }));

// a base counted by its own code (the revision's reviewer's finding on cf64198): a base whose count says 7 reads 7,
// whatever this file's code would count of it, and a base with no count of its own is read by this one
const stub = "import { n } from \"./stub-n.mjs\";\nexport const projectStart = () => ({ total: n });\n";
const atBase = files => f => (f in files ? Buffer.from(files[f]) : f.endsWith(".mjs") ? null : (t => t === null ? null : Buffer.from(t))(core.read(f)));
ok(await projectAt(atBase({ "scripts/project-start.mjs": stub, "scripts/stub-n.mjs": "export const n = 7;\n" }), core.list) === 7,
  "a base is counted by its own project-start.mjs and the scripts it imports, so a change to the count's code is measured against the base's count");
ok(await projectAt(atBase({}), core.list) === got.total, "a base with no count of its own is counted by this one");

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on the measure of a project builder's start`);
process.exitCode = failed ? 1 : 0;
