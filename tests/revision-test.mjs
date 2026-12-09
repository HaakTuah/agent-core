// Checks scripts/revision.mjs: a revision's name is taken only in a form no option, path or space can have, git runs
// with core.fsmonitor off and no hooks, given through git's environment after the caller's own settings, git's
// environment names no program for git and keeps only the settings allowed, a repository's own settings outside that
// list are refused, and no other script of the
// core writes the form's text or that setting out again. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/revision-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ALLOWED, REVISION, SAFE, TRANSPORTS, allowed, elsewhere, gitEnv, guardedEnv, parameters, refusedSettings, stopped } from "../scripts/revision.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { KEPT_KEYS } from "../scripts/tool-hooks.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 600)}`}`); } };

const names = ["origin/main", "main", "HEAD", "HEAD^1", "HEAD~2", "v1.2.3", "_x", "feature/a-b_c", "0123456789abcdef0123456789abcdef01234567"];
ok(names.every(n => REVISION.test(n)), "a branch, a tag, a commit and a parent or ancestor of HEAD are revisions' names", names.filter(n => !REVISION.test(n)));
const not = ["", "-x", "--output=x", "--upload-pack=x", ".hidden", "/main", "~1", "^main", "HEAD:scripts/a.mjs", "a b", "a\nb", "main\n", "a\tb", "a@{1}", "a*", "a?", "a[1]", "a\\b", "a;b", "a$b", "a`b`", "ä"];
ok(!not.some(n => REVISION.test(n)), "an option, a path given after a colon, a leading dot, slash, ~ or ^, a space, a line break, a reflog or a glob is none", not.filter(n => REVISION.test(n)));

ok(JSON.stringify(SAFE) === JSON.stringify(["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "submodule.recurse=false"]), "git runs with core.fsmonitor off, its hooks looked for where there are none and no command going on into a submodule", SAFE);
ok(Object.isFrozen(SAFE), "the settings cannot be changed by a script that takes them");

// the settings given through git's environment, after the caller's own, which still hold
const plain = guardedEnv({ HOME: "h" });
ok(plain.HOME === "h" && plain.GIT_CONFIG_PARAMETERS === "'core.fsmonitor=false' 'core.hooksPath=/dev/null' 'submodule.recurse=false'" && !("GIT_CONFIG_COUNT" in plain), "with no setting of the caller's, the settings stand alone, in the form every git reads");
const caller = { GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "url.https://example.invalid/.insteadOf", GIT_CONFIG_VALUE_0: "https://github.com/" };
const added = guardedEnv(caller);
ok(added.GIT_CONFIG_COUNT === "1" && added.GIT_CONFIG_KEY_0 === caller.GIT_CONFIG_KEY_0 && added.GIT_CONFIG_VALUE_0 === caller.GIT_CONFIG_VALUE_0 && added.GIT_CONFIG_PARAMETERS === "'core.fsmonitor=false' 'core.hooksPath=/dev/null' 'submodule.recurse=false'" && !("GIT_CONFIG_PARAMETERS" in caller), "the caller's own settings are kept, the settings added once after them, and the caller's environment is left as it was");
ok(!("GIT_CONFIG_KEY_0" in guardedEnv({ GIT_CONFIG_COUNT: "x", GIT_CONFIG_KEY_0: "a.b" })) && !("GIT_CONFIG_COUNT" in guardedEnv({ GIT_CONFIG_COUNT: "-1" })), "a count out of its form, which git would refuse, is left out with its keys");
const handed = guardedEnv({ GIT_CONFIG_PARAMETERS: "'core.fsmonitor=x'" }, ["-c", "a.b=it's"]);
ok(handed.GIT_CONFIG_PARAMETERS === "'core.fsmonitor=x' 'a.b=it'\\''s'" && guardedEnv(guardedEnv({})).GIT_CONFIG_PARAMETERS === "'core.fsmonitor=false' 'core.hooksPath=/dev/null' 'submodule.recurse=false'", "where the caller hands git settings as `git -c` does, which git reads last, the settings are added at their end, quoted as git reads them, and not again where they stand there alone");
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

// git's environment for a core script: no variable that names a program for git, the user's and the system's settings
// files off, the caller's settings kept where allowed, dropped where not, and the settings after them
const handedOn = { HOME: "h", GIT_SSH_COMMAND: "x", GIT_ASKPASS: "x", GIT_ASK_YESNO: "x", SSH_ASKPASS: "x", GIT_EXTERNAL_DIFF: "x", GIT_PAGER: "x", PAGER: "x", EDITOR: "x", VISUAL: "x", GIT_EXEC_PATH: "x", GIT_PROXY_COMMAND: "x", GIT_TEMPLATE_DIR: "x", GIT_CONFIG_GLOBAL: "x", GIT_CONFIG_SYSTEM: "x", GIT_DIR: "d",
  GIT_CONFIG_COUNT: "3", GIT_CONFIG_KEY_0: "core.sshCommand", GIT_CONFIG_VALUE_0: "x", GIT_CONFIG_KEY_1: "url.https://example.invalid/.insteadOf", GIT_CONFIG_VALUE_1: "https://github.com/", GIT_CONFIG_KEY_2: "Filter.a.clean", GIT_CONFIG_VALUE_2: "x",
  GIT_CONFIG_PARAMETERS: "'alias.st=!x' 'http.https://example.invalid/.extraheader=X-A: it'\\''s' 'diff.a'='x' 'safe.bareRepository'='explicit'" };
const given = gitEnv(handedOn);
ok(["GIT_SSH_COMMAND", "GIT_ASKPASS", "GIT_ASK_YESNO", "SSH_ASKPASS", "GIT_EXTERNAL_DIFF", "PAGER", "EDITOR", "VISUAL", "GIT_EXEC_PATH", "GIT_PROXY_COMMAND", "GIT_TEMPLATE_DIR", "GIT_CONFIG_SYSTEM"].every(n => !(n in given)) && given.HOME === "h" && given.GIT_DIR === "d"
  && given.GIT_CONFIG_NOSYSTEM === "1" && given.GIT_CONFIG_GLOBAL === "/dev/null" && given.GIT_EDITOR === ":" && given.GIT_PAGER === "cat" && given.GIT_TERMINAL_PROMPT === "0",
  "git's environment names no program for git and no settings file but the repository's own, and keeps the rest the caller gives", JSON.stringify(given));
ok(given.GIT_CONFIG_COUNT === "1" && given.GIT_CONFIG_KEY_0 === handedOn.GIT_CONFIG_KEY_1 && given.GIT_CONFIG_VALUE_0 === handedOn.GIT_CONFIG_VALUE_1 && !("GIT_CONFIG_KEY_1" in given)
  && given.GIT_CONFIG_PARAMETERS === `'http.https://example.invalid/.extraheader=X-A: it'\\''s' 'safe.bareRepository=explicit' ${[...SAFE, ...TRANSPORTS].filter((_, i) => i % 2).map(a => `'${a}'`).join(" ")}`,
  "the caller's settings are kept where allowed, in either form git reads, and dropped where they may name a program, the settings after them", JSON.stringify(given));
ok(JSON.stringify(parameters("'a.b=c' 'd.e'='f g' 'h.i'")) === JSON.stringify([["a.b", "c"], ["d.e", "f g"], ["h.i", null]]) && parameters("'a.b=c") === null && parameters("a.b=c") === null,
  "git's settings handed on as `git -c` does are read in both of git's forms, and text out of them is none");
const sorted = e => JSON.stringify(Object.entries(e).sort());
ok(sorted(gitEnv(gitEnv({}))) === sorted(gitEnv({})), "given twice, git's environment is the same");
const listing = ["local", "file:.git/config", "core.bare\nfalse", "local", "file:.git/config", "filter.a.smudge\nx", "worktree", "file:.git/config.worktree", "core.pager\nless", "local", "file:/x/inc", "includeIf.gitdir:/x/.path\n/x/inc", "command", "command line:", "alias.x\n!y", "local", "file:.git/config", "core.hooksPath\n.husky", "command", "file:/x/given", "filter.b.clean\ny", ""].join("\0");
ok(JSON.stringify(refusedSettings(listing)) === JSON.stringify([{ key: "filter.a.smudge", origin: ".git/config" }, { key: "core.pager", origin: ".git/config.worktree" }, { key: "filter.b.clean", origin: "/x/given" }]),
  "a repository's own settings outside the list are refused, and those of a file the caller's settings include, an include and the hooks setting allowed, and those of the command line itself not read", JSON.stringify(refusedSettings(listing)));
// (a listing that could not be read whole, its output past the buffer or cut by a signal, is no listing of nothing: it
// stops git; only git that could not be started at all is left to fail as it would)
const err = code => Object.assign(new Error(code), { code });
const [past, cut, unstarted] = [stopped({ error: err("ENOBUFS"), status: null, signal: "SIGTERM", stdout: "" }, "here"), stopped({ error: null, status: null, signal: "SIGKILL", stdout: "" }, "here"), stopped({ error: err("ENOENT"), status: null, stdout: "" }, "here")];
ok(/could not read .*ENOBUFS.*Mend: /u.test(past) && /could not read .*SIGKILL.*Mend: /u.test(cut) && unstarted === "",
  "a listing of the settings past the buffer or cut by a signal stops git, saying the mend; git that cannot start at all is left to fail as it would", JSON.stringify([past, cut, unstarted]));
const kinds = ["filter.a.clean", "diff.a.command", "diff.a.textconv", "diff.external", "merge.a.driver", "credential.helper", "core.sshCommand", "core.askPass", "core.editor", "core.pager", "alias.st", "protocol.ext.allow", "protocol.allow", "remote.origin.uploadpack", "remote.origin.receivepack", "submodule.a.update", "branch.main.mergeoptions", "gpg.program", "sequence.editor", "lfs.customtransfer.a.path", "http.sslVerify", "includeIf.onbranch:main.path", "includeIf.hasconfig:remote.*.url:https://x/**.path", "gc.recentObjectsHook", "pull.twohead", "pull.octopus", "core.protectNTFS", "core.protectHFS"];
const kept = ["core.repositoryformatversion", "core.bare", "core.worktree", "remote.origin.url", "remote.origin.fetch", "branch.main.remote", "branch.main.vscode-merge-base", "user.email", "http.https://github.com/.extraheader", "includeIf.gitdir:/a/.git.path", "include.path", "includeIf.gitdir/i:C:/a/.path", "extensions.worktreeConfig", "gc.auto", "gc.autoDetach", "gc.refs/stash.reflogExpire", "submodule.a.url", "lfs.repositoryformatversion", "pull.rebase", "pull.ff"];
ok(kinds.every(k => !allowed(k)) && kept.every(allowed), "each setting that can name a program is outside the list, and those a checkout commonly holds are in it", [...kinds.filter(allowed), ...kept.filter(k => !allowed(k))].join(", "));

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

// (the commit hook runs standalone, so it cannot import the list: it keeps a copy, the same patterns in the same order)
ok(KEPT_KEYS.length === ALLOWED.length && KEPT_KEYS.every((re, i) => String(re) === String(ALLOWED[i])), "the commit hook keeps the same list of a repository's own settings as this script allows", `${KEPT_KEYS.length} / ${ALLOWED.length}`);

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
