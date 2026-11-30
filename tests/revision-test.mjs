// Checks scripts/revision.mjs: a revision's name is taken only in a form no option, path or space can have, git runs
// with core.fsmonitor off, given through git's environment after the caller's own settings, and no other script of the
// core writes the form's text or that setting out again. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/revision-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { REVISION, SAFE, elsewhere, guardedEnv } from "../scripts/revision.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 600)}`}`); } };

const names = ["origin/main", "main", "HEAD", "HEAD^1", "HEAD~2", "v1.2.3", "_x", "feature/a-b_c", "0123456789abcdef0123456789abcdef01234567"];
ok(names.every(n => REVISION.test(n)), "a branch, a tag, a commit and a parent or ancestor of HEAD are revisions' names", names.filter(n => !REVISION.test(n)));
const not = ["", "-x", "--output=x", "--upload-pack=x", ".hidden", "/main", "~1", "^main", "HEAD:scripts/a.mjs", "a b", "a\nb", "main\n", "a\tb", "a@{1}", "a*", "a?", "a[1]", "a\\b", "a;b", "a$b", "a`b`", "ä"];
ok(!not.some(n => REVISION.test(n)), "an option, a path given after a colon, a leading dot, slash, ~ or ^, a space, a line break, a reflog or a glob is none", not.filter(n => REVISION.test(n)));

ok(JSON.stringify(SAFE) === JSON.stringify(["-c", "core.fsmonitor=false"]), "git runs with core.fsmonitor off", SAFE);
ok(Object.isFrozen(SAFE), "the settings cannot be changed by a script that takes them");

// the settings given through git's environment, after the caller's own, which still hold
const plain = guardedEnv({ HOME: "h" });
ok(plain.HOME === "h" && plain.GIT_CONFIG_PARAMETERS === "'core.fsmonitor=false'" && !("GIT_CONFIG_COUNT" in plain), "with no setting of the caller's, the settings stand alone, in the form every git reads");
const caller = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "url.https://example.invalid/.insteadOf", GIT_CONFIG_VALUE_0: "https://github.com/" };
const added = guardedEnv(caller, [...SAFE, "-c", "core.hooksPath=/dev/null"]);
ok(added.GIT_CONFIG_COUNT === "1" && added.GIT_CONFIG_KEY_0 === caller.GIT_CONFIG_KEY_0 && added.GIT_CONFIG_VALUE_0 === caller.GIT_CONFIG_VALUE_0 && added.GIT_CONFIG_PARAMETERS === "'core.fsmonitor=false' 'core.hooksPath=/dev/null'" && !("GIT_CONFIG_PARAMETERS" in caller), "the caller's own settings are kept, the settings added once after them, and the caller's environment is left as it was");
ok(!("GIT_CONFIG_KEY_0" in guardedEnv({ GIT_CONFIG_COUNT: "x", GIT_CONFIG_KEY_0: "a.b" })) && !("GIT_CONFIG_COUNT" in guardedEnv({ GIT_CONFIG_COUNT: "-1" })), "a count out of its form, which git would refuse, is left out with its keys");
const handed = guardedEnv({ GIT_CONFIG_PARAMETERS: "'core.fsmonitor=x'" }, ["-c", "a.b=it's"]);
ok(handed.GIT_CONFIG_PARAMETERS === "'core.fsmonitor=x' 'a.b=it'\\''s'" && guardedEnv(guardedEnv({})).GIT_CONFIG_PARAMETERS === "'core.fsmonitor=false'", "where the caller hands git settings as `git -c` does, which git reads last, the settings are added at their end, quoted as git reads them, and not again where they stand there alone");
const refuses = settings => { try { guardedEnv({}, settings); return false; } catch { return true; } };
ok(refuses(["--no-optional-locks"]) && refuses(["-c"]) && refuses(["-c", "novalue"]) && refuses(["-x", "a.b=c"]) && !refuses(["-c", "a.b="]), "only \"-c key=value\" pairs are taken");
// (and git itself: a repository whose own settings name a command for git to run runs none of it, and the caller's
// setting still holds)
const tmp = scratchDir("revision-test-"), repo = path.join(tmp, "repo"), ran = path.join(tmp, "ran");
const git = (env, ...args) => spawnSync("git", args, { cwd: repo, env, encoding: "utf8" });
fs.mkdirSync(repo);
fs.writeFileSync(path.join(repo, "a"), "a\n");
const base = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
for (const name of Object.keys(base)) if (/^GIT_CONFIG_(COUNT|KEY_|VALUE_|PARAMETERS)/u.test(name)) delete base[name];
git(base, "init", "-q");
git(base, "add", "a");
git(base, "commit", "-q", "-m", "a");
git(base, "config", "core.fsmonitor", `${JSON.stringify(process.execPath)} -e "require('fs').appendFileSync(process.argv[1], '')" ${JSON.stringify(ran)}`);
git(base, "ls-files");
const runs = fs.existsSync(ran);
fs.rmSync(ran, { force: true });
const env = guardedEnv({ ...base, ...caller });
const listed = git(env, "ls-files");
ok(runs && listed.status === 0 && listed.stdout === "a\n" && !fs.existsSync(ran), "git run with them in a repository whose own settings name a command runs none of it, where git run without them runs it", `ran without them: ${runs}; exit code with them: ${listed.status}`);
ok(git(guardedEnv({ ...base, GIT_CONFIG_PARAMETERS: "'core.fsmonitor=true'" }), "config", "--get", "core.fsmonitor").stdout.trim() === "false", "the settings stand over the same key handed on as `git -c` hands it");
ok(git(env, "config", "--get", caller.GIT_CONFIG_KEY_0).stdout.trim() === caller.GIT_CONFIG_VALUE_0, "and an address rewrite the caller set still holds");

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
  // reading.mjs alone drops them: tool-hooks.mjs reads the repository the session's own git commands take, git's
  // variables that point elsewhere included, so that a commit it checks is the one the session makes (#1115).
  if (alone !== "reading.mjs") continue;
  const drops = `/${elsewhere.source}/${elsewhere.flags}`;
  ok(code.some(l => l.includes(drops)), `${alone} drops git's variables that point it elsewhere as scripts/revision.mjs's \`elsewhere\` names them`, drops);
}

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
