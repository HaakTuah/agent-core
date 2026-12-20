// Shared by the tests of the checks a builder runs before ready (tests/before-ready-run-test.mjs, tests/before-ready-forms-test.mjs): the
// counted `ok`, the script's path, and a scratch folder with git and a stand-in for gh that reaches no real service.
// Nothing here is a case.
// Last line: yes
// Done: keep the caller's Git and GitHub settings out of the fixture commands, including standalone runs.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gitEnv } from "./revision.mjs";
import { scratchDir } from "./scratch-core.mjs";
import { scratchGitConfig } from "./scratch-git.mjs";

let failed = 0, count = 0;
export const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
export const done = what => { console.log(failed ? `\n${failed} of ${count} failed` : `ok   ${count} assertions on ${what}`); process.exit(failed ? 1 : 0); };
export const script = fileURLToPath(new URL("./before-ready.mjs", import.meta.url));

export const tmp = scratchDir("before-ready-");
// no case reaches a real service (#1751): the run's own GitHub sign-in and repository are left out, gh is pointed at a host
// that does not resolve with a configuration folder that holds none, and where a shell script can stand in for gh (not
// Windows, where the runner's own gh, with no sign-in, cannot ask any host), the first gh on the path is the stand-in
// that answers "no" and keeps what it was asked, which no case should have needed
export const fake = (name, code) => { const d = path.join(tmp, name); fs.mkdirSync(d); fs.writeFileSync(path.join(d, "gh"), `#!/bin/sh\n${code}\n`, { mode: 0o755 }); return d; };
export const asked = path.join(tmp, "gh-asked.txt");
const inherited = Object.entries(process.env).filter(([k]) => !/^(?:GIT|GH|GITHUB)_/iu.test(k));
// Include the merge and fetch that before-ready runs in its own process (#3063).
const noSignIn = gitEnv({ ...Object.fromEntries(inherited), GIT_ALLOW_PROTOCOL: "file", ...scratchGitConfig([]) });
fs.mkdirSync(path.join(tmp, "gh-config"));
export const standIn = process.platform === "win32" ? "" : fake("gh-default", `printf '%s\\n' "$*" >> "${asked}"\nexit 1`);
export const env = { ...noSignIn, ...(standIn && { PATH: `${standIn}${path.delimiter}${process.env.PATH}` }), GH_HOST: "gh.invalid", GH_CONFIG_DIR: path.join(tmp, "gh-config"), GH_PROMPT_DISABLED: "1", GIT_AUTHOR_NAME: "test", GIT_AUTHOR_EMAIL: "test@example.invalid", GIT_COMMITTER_NAME: "test", GIT_COMMITTER_EMAIL: "test@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
export const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
export const write = (dir, f, text) => { fs.mkdirSync(path.join(dir, path.dirname(f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
export const repo = name => { const dir = path.join(tmp, name); fs.mkdirSync(dir); git(dir, "init", "-q", "-b", "main"); return dir; };
let written = 0;
export const description = text => { const f = path.join(tmp, `description-${++written}.md`); fs.writeFileSync(f, text); return f; };
export const run = (dir, ...args) => { const r = spawnSync(process.execPath, [script, ...args], { cwd: dir, env, encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };
export const trees = dir => git(dir, "worktree", "list", "--porcelain").split("\n").filter(l => l.startsWith("worktree ")).length;
