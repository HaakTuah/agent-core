// Checks scripts/revision.mjs: a revision's name is taken only in a form no option, path or space can have, git runs
// with core.fsmonitor off, and no other script of the core writes the form's text or that setting out again. Run by the
// core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/revision-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { REVISION, SAFE } from "../scripts/revision.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 600)}`}`); } };

const names = ["origin/main", "main", "HEAD", "HEAD^1", "HEAD~2", "v1.2.3", "_x", "feature/a-b_c", "0123456789abcdef0123456789abcdef01234567"];
ok(names.every(n => REVISION.test(n)), "a branch, a tag, a commit and a parent or ancestor of HEAD are revisions' names", names.filter(n => !REVISION.test(n)));
const not = ["", "-x", "--output=x", "--upload-pack=x", ".hidden", "/main", "~1", "^main", "HEAD:scripts/a.mjs", "a b", "a\nb", "main\n", "a\tb", "a@{1}", "a*", "a?", "a[1]", "a\\b", "a;b", "a$b", "a`b`", "ä"];
ok(!not.some(n => REVISION.test(n)), "an option, a path given after a colon, a leading dot, slash, ~ or ^, a space, a line break, a reflog or a glob is none", not.filter(n => REVISION.test(n)));

ok(JSON.stringify(SAFE) === JSON.stringify(["-c", "core.fsmonitor=false"]), "git runs with core.fsmonitor off", SAFE);
ok(Object.isFrozen(SAFE), "the settings cannot be changed by a script that takes them");

const scripts = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "scripts");
const form = String.raw`/^\w[\w./^~-]*$/`, own = [];
for (const name of fs.readdirSync(scripts).filter(f => f.endsWith(".mjs") && f !== "revision.mjs")) if (fs.readFileSync(path.join(scripts, name), "utf8").includes(form)) own.push(name);
ok(own.length === 0, "no other script of the core writes the form's text as scripts/revision.mjs writes it: each takes it from there", own.join(", "));

// (the setting, too, is written once: a script that runs git takes SAFE and adds its own after it; reading.mjs and
// tool-hooks.mjs alone write SAFE's text out, since a hook hands each to node as plain text, with nothing beside it to
// import, #1696, #1115)
const ALONE = ["reading.mjs", "tool-hooks.mjs"], setting = /["'`]core\.fsmonitor\b/iu, writes = [];
for (const name of fs.readdirSync(scripts).filter(f => f.endsWith(".mjs") && f !== "revision.mjs" && !ALONE.includes(f))) if (setting.test(fs.readFileSync(path.join(scripts, name), "utf8"))) writes.push(name);
ok(writes.length === 0, "no other script at the top of scripts/ writes git's fsmonitor setting out, in its arguments or its environment: each takes SAFE from scripts/revision.mjs", writes.join(", "));
// (read in its lines of code alone, never a comment, as the arguments its call of git opens with)
const opens = `["--no-optional-locks", ${SAFE.map(a => JSON.stringify(a)).join(", ")}, `;
for (const alone of ALONE) {
  const code = fs.readFileSync(path.join(scripts, alone), "utf8").split("\n").filter(l => !/^\s*(\/\/|\*|\/\*)/u.test(l));
  ok(code.some(l => l.includes(opens)), `${alone}, which stands alone, runs git with SAFE's settings as scripts/revision.mjs writes them, in its call of git itself`, opens);
}

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
