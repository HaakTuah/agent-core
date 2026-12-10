// What the tests of checks.mjs (checks-test.mjs, checks-signatures-test.mjs, checks-nuget-test.mjs) stand on: scratch
// projects whose copy of the core holds checks.mjs as it stands here and a stand-in for each check it runs, which prints
// what it was given and fails where the project's fails.txt names it; a run of checks.mjs in one, with git's and the
// runner's variables left out; the variables of a run in a workflow on a pull request whose event file names its head
// repository; and a folder for PATH that holds bash and git alone. Tests only. Git, bash and Node's own modules.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "./core-address.mjs";
import { own } from "./own-mend.mjs";
import { COPIES } from "./checks.mjs";
import { loadedBy, root, scratchDir } from "./scratch-core.mjs";

// (a stand-in prints its name, its arguments and the base it was given, and fails where the project's fails.txt names it)
const STAND_IN = name => own`import fs from "node:fs";\nconst base = Object.entries(process.env).filter(([k]) => /_BASE$|^BASE_SHA$|^PR_BODY$|^PR_CREATED$/.test(k)).map(([k, v]) => \`\${k}=\${v}\`).join(",");\nconsole.log(\`ran ${name} [\${process.argv.slice(2).join(" ")}] \${base}\`);\nconst failing = fs.existsSync("fails.txt") ? fs.readFileSync("fails.txt", "utf8") : "";\nif (failing.includes("${name}")) { console.log("FAIL ${name} failed here. Mend: mend it."); process.exit(1); }\n`;
/** A project's call to the core's core.yml, with the lines of its inputs given. */
export const CALLS = with_ => `name: core\non:\n  pull_request:\njobs:\n  core:\n    uses: ${CORE}/.github/workflows/core.yml@${"a".repeat(40)}\n${with_}`;

/** The scratch folder `tmp`; `env`, the variables every run takes; `git(dir, ...args)`; `project(files)`, a committed
 *  scratch project holding the files given; `run(dir, args, extra)`, checks.mjs run there, its status and its output;
 *  `inWorkflow({ head, name })`, the variables of a run in a workflow on that event, the head repository this one by
 *  default; and `gitAlone(name)`, a folder for PATH that holds bash and git alone. */
export function checksScratch(prefix) {
  const tmp = scratchDir(prefix);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_|GITHUB_|RUNNER_|PR_|BASE_SHA$|CALLER$)|TOKEN|SECRET/i.test(name)));
  Object.assign(env, { GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" });
  const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  let n = 0;
  function project(files = {}) {
    const dir = path.join(tmp, `p${++n}`);
    fs.mkdirSync(path.join(dir, "core/scripts"), { recursive: true });
    for (const f of loadedBy("checks.mjs")) fs.copyFileSync(path.join(root, "scripts", f), path.join(dir, "core/scripts", f));
    // (the YAML package its reader of workflows loads, as the core's install leaves it: the lock file, npm's record of the
    // install and the package, from the core's own install, which its tests' job runs)
    for (const f of ["package.json", "package-lock.json", ".npmrc", "node_modules/.package-lock.json", "node_modules/yaml"]) fs.cpSync(path.join(root, ".packages", f), path.join(dir, "core/.packages", f), { recursive: true });
    for (const [, script] of COPIES) fs.writeFileSync(path.join(dir, "core/scripts", script), STAND_IN(script));
    for (const s of ["pr-description.mjs", "licence-installed.mjs", "nuget.mjs", "nuget-fetch.mjs", "lookup.mjs"]) fs.writeFileSync(path.join(dir, "core/scripts", s), STAND_IN(s));
    fs.writeFileSync(path.join(dir, "core/scripts/nuget-look.sh"), 'echo "ran nuget-look.sh BASE=$BASE CONFIG=$CONFIG"\necho "run=false" >> "$GITHUB_OUTPUT"\n');
    fs.writeFileSync(path.join(dir, "core/.node-version"), "22\n");
    git(dir, "init", "-q", "-b", "main");
    for (const [f, text] of Object.entries({ "README.md": "# p\n", ...files })) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", "base");
    return dir;
  }
  const run = (dir, args, extra = {}) => {
    const r = spawnSync(process.execPath, ["core/scripts/checks.mjs", ...args], { cwd: dir, env: { ...env, ...extra }, encoding: "utf8" });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };
  // (a run in a workflow on a pull request whose event file names its head repository: this one by default, so the
  // code is proven the repository's own, as checks.mjs's ownCode reads it)
  let events = 0;
  const inWorkflow = ({ head = "owner/project", name = "pull_request" } = {}) => {
    const file = path.join(tmp, `event-${++events}.json`);
    fs.writeFileSync(file, JSON.stringify(name.startsWith("pull_request") ? { pull_request: head === null ? { head: {} } : { head: { repo: { full_name: head } } } } : { ref: "refs/heads/main", repository: { full_name: "owner/project" } }));
    return { GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: name, GITHUB_EVENT_PATH: file, GITHUB_REPOSITORY: "owner/project" };
  };
  // (on Linux and the like: a program the check starts other than these is not found)
  const gitAlone = name => {
    const bin = path.join(tmp, name);
    fs.mkdirSync(bin, { recursive: true });
    for (const p of ["bash", "git"]) fs.symlinkSync(execFileSync("bash", ["-c", `command -v ${p}`], { encoding: "utf8" }).trim(), path.join(bin, p));
    return bin;
  };
  return { tmp, env, git, project, run, inWorkflow, gitAlone };
}
