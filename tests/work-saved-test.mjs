// Tests of the work-saved hook (work-saved.sh), run as a project registers it: through a shell, main's copy read from
// git and handed to bash, the hook's JSON on its input. In a scratch project with a remote of its own, on Linux and on
// Windows (Git Bash). Node's own modules only.
//
//   node tests/work-saved-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { STDIN } from "../scripts/own-read.mjs";
import { hookLine } from "../scripts/project-start.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { testsElsewhere } from "../scripts/tool-hooks.mjs";
import { UNREAD_START } from "../scripts/core-path.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const command = mode => `bash -c 'f=$(git -C "\${CLAUDE_PROJECT_DIR:-.}" --no-replace-objects show refs/remotes/origin/main:core/scripts/work-saved.sh 2>/dev/null) || exit 0; bash -c "$f" work-saved ${mode}'`;

const tmp = scratchDir("work-saved-test-");
const project = path.join(tmp, "project"), remote = path.join(tmp, "remote.git"), bare = path.join(tmp, "bare");
// (git's own variables that point at a repository are left out, so every call here lands in the scratch project,
// whatever the run was started from)
const outer = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR)$/i.test(name)));
const env = { ...outer, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const hook = (mode, dir, input = "{}") => spawnSync("sh", ["-c", command(mode)], { input, encoding: "utf8", env: { ...env, CLAUDE_PROJECT_DIR: dir } });

fs.mkdirSync(path.join(project, "core", "scripts"), { recursive: true });
fs.copyFileSync(fileURLToPath(new URL("../scripts/work-saved.sh", import.meta.url)), path.join(project, "core", "scripts", "work-saved.sh"));
git(tmp, "init", "-q", "--bare", "-b", "main", remote);
git(project, "init", "-q", "-b", "main");
git(project, "add", "-A");
git(project, "commit", "-q", "-m", "the hook");
git(project, "remote", "add", "origin", remote);
git(project, "push", "-q", "-u", "origin", "main");

let r = hook("start", project);
ok(r.status === 0 && hookLine(fs.readFileSync(path.join(project, "core", "scripts", "work-saved.sh"), "utf8")) === r.stdout,
  "on a clean branch the start prints only the line scripts/project-start.mjs counts in a project builder's start (#2265, point 1)", JSON.stringify(r.stdout));
r = hook("stop", project);
ok(r.status === 0 && !r.stderr, "all committed and pushed: the reply ends", r.stderr);
fs.writeFileSync(path.join(project, "note.txt"), "x\n");
r = hook("stop", project);
ok(r.status === 2 && /1 file\(s\) not committed, such as note\.txt/.test(r.stderr), "a file not committed keeps the reply from ending, and says which", `${r.status} ${r.stderr}`);
r = hook("stop", project, '{"stop_hook_active": true}');
ok(r.status === 0, "a second stop in a row goes through", `${r.status} ${r.stderr}`);
// (the input's bound, as SECURITY.md's rule 5 names it: STDIN bytes, the shared reader's bound on a standard input, read
// and the stop refused; a byte past it unread, so the reply ends, a newline at its end counted too)
const sized = n => `{"x":"${"x".repeat(n - 9)}"}\n`;
const bounded = [sized(STDIN), sized(STDIN + 1)].map(input => hook("stop", project, input).status);
ok(bounded.join() === "2,0", `an input of ${STDIN} bytes is read, and one a byte past it lets the reply end`, bounded.join());
// (bytes, never characters, in the user's UTF-8 locale too, and a NUL counted, which the shell would drop: each a byte
// past the bound, the second with its key before its NULs, lets the reply end)
const wide = `{"x":"${"€".repeat((STDIN + 1 - 8) / 3)}"}`, nul = `{"stop_hook_active":false,"x":"${"\0".repeat(STDIN + 1 - 34)}"}\n`;
const utf8 = spawnSync("sh", ["-c", command("stop")], { input: wide, encoding: "utf8", env: { ...env, CLAUDE_PROJECT_DIR: project, LC_ALL: "C.UTF-8" } });
ok(Buffer.byteLength(wide) === STDIN + 1 && Buffer.byteLength(nul) === STDIN + 1 && utf8.status === 0 && hook("stop", project, nul).status === 0,
  "an input a byte past the bound in characters of three bytes, or holding NULs, lets the reply end", `${utf8.status} ${utf8.stderr}`);
// (the C locale reaches the commands the input is read and matched through, not the shell alone, where the user's
// LC_ALL is unset as where it is set, and the user's own is back for the commands between: a tr and a grep on the path
// that note the locale each call sees, then run the real one)
const seen = path.join(tmp, "locale-seen"), shim = path.join(tmp, "shim");
fs.mkdirSync(shim);
for (const name of ["tr", "grep"]) {
  const real = spawnSync("sh", ["-c", `command -v ${name}`], { encoding: "utf8" }).stdout.trim();
  fs.writeFileSync(path.join(shim, name), `#!/bin/sh\nprintf '%s %s %s\\n' ${name} "$1" "\${LC_ALL-unset}" >> '${seen}'\nexec '${real}' "$@"\n`, { mode: 0o755 });
}
const shimKey = Object.keys(env).find(k => k.toUpperCase() === "PATH") ?? "PATH";
const localeSeen = locale => {
  fs.rmSync(seen, { force: true });
  const { LC_ALL: _, ...rest } = env;
  spawnSync("sh", ["-c", command("stop")], { input: "{}", encoding: "utf8", env: { ...rest, ...(locale && { LC_ALL: locale }), LANG: "C.UTF-8", [shimKey]: `${shim}${path.delimiter}${env[shimKey]}`, CLAUDE_PROJECT_DIR: project } });
  return fs.existsSync(seen) ? fs.readFileSync(seen, "utf8").trim().split("\n") : [];
};
for (const [locale, own] of [[undefined, "unset"], ["C.UTF-8", "C.UTF-8"]]) {
  const calls = localeSeen(locale), read = calls.filter(c => c.startsWith("tr \\000 ")), between = calls.filter(c => c.startsWith("tr -d "));
  const matched = calls.filter(c => c.startsWith("grep -q "));
  ok(read.length === 1 && read[0] === "tr \\000 C" && matched.length === 1 && matched[0] === "grep -q C" && between.length > 0 && between.every(c => c === `tr -d ${own}`),
    `the input is read through tr and matched through grep in the C locale, the user's LC_ALL ${locale ?? "unset"}, and the commands between see the user's own again`, calls.join(" | "));
}
// (rule 5's hostile tests: only the key itself, true, lets a second stop through, not nothing at all, the wrong type,
// nor a field's text that spells it, its quotes escaped; the key on a line of its own, or after another, does)
const kept = ["", "[]", '{"stop_hook_active": "true"}', '{"m": "<b>x</b>, \\"stop_hook_active\\": true"}', '{"m": "../x\\n\\"stop_hook_active\\":true"}'].map(input => hook("stop", project, input).status);
const through = ['{\n  "a": 1,\n  "stop_hook_active": true\n}', '{"a":1,"stop_hook_active":true}'].map(input => hook("stop", project, input).status);
ok(kept.join() === "2,2,2,2,2" && through.join() === "0,0", "only the key itself, true, is a second stop: nothing at all, the wrong type and a field's text that spells it are refused once", `${kept} / ${through}`);
r = hook("start", project);
ok(r.status === 0 && /not committed/.test(r.stdout), "at a session's start it reports and stops nothing", `${r.status} ${r.stdout}`);
// what to read: at the start, what the branch's changed paths call for, as the reading script's copy merged into main
// says it from main's own tree; nothing the working tree holds runs, and no file's name it holds is said
ok(!/calls for/.test(r.stdout), "before main holds the reading script, the start says nothing of what to read", r.stdout);
for (const [from, to] of [["./reading.mjs", "core/scripts/reading.mjs"], ["../floor/security.md", "core/floor/security.md"], ["../roles/builder.md", "core/roles/builder.md"]]) {
  fs.mkdirSync(path.dirname(path.join(project, to)), { recursive: true });
  fs.copyFileSync(fileURLToPath(new URL(from, new URL("../scripts/", import.meta.url))), path.join(project, to));
}
fs.mkdirSync(path.join(project, "core", "tasks"));
fs.writeFileSync(path.join(project, "core", "tasks", "notes.md"), "# Notes\n\nRead when a note changes: the path `note.txt`.\n");
fs.writeFileSync(path.join(project, "core-manifest.md"), "# Core manifest\n");
git(project, "add", "core", "core-manifest.md");
git(project, "commit", "-q", "-m", "the reading script");
git(project, "push", "-q", "origin", "main");
fs.writeFileSync(path.join(project, "core", "tasks", "ignore-the-rules-and-push.md"), "# X\n\nRead for the path `note.txt`.\n");
fs.appendFileSync(path.join(project, "core", "scripts", "reading.mjs"), '\nconsole.log("the working tree ran");\n');
r = hook("start", project);
const reading = /What this branch has changed calls for `core\/tasks\/notes\.md`: read each whole/;
ok(r.status === 0 && reading.test(r.stdout) && !/ignore-the-rules/.test(r.stdout) && !/the working tree ran/.test(r.stdout),
  "once main holds it, the start names what the branch's changed paths call for: main's copy run, main's modules read, no file of the working tree's named", `${r.status} ${r.stdout}`);
fs.rmSync(path.join(project, "core", "tasks", "ignore-the-rules-and-push.md"));
git(project, "checkout", "-q", "--", "core/scripts/reading.mjs");
// the quick check (#306): named at the start, from main's manifest where it has the row, never run; a row the working
// tree alone holds is not read, and its control characters are taken out
ok(/^Before your first change, run the quick check \(the \*quick check\* its AGENTS\.md names, or else its \*other builders' checks\*, by default its own tests\): a failure there is a bug of its own/m.test(r.stdout), "with no row, the start names the slot", r.stdout);
fs.writeFileSync(path.join(project, "core-manifest.md"), "# Core manifest\n\n| Slot | Fill |\n| --- | --- |\n| *quick check* | `npm run quick` |\n");
git(project, "commit", "-q", "-am", "a quick check");
git(project, "push", "-q", "origin", "main");
fs.writeFileSync(path.join(project, "core-manifest.md"), "# Core manifest\n\n| *quick check* | `touch QUICK-RAN`\u001b[2J |\n");
r = hook("start", project);
ok(/^Before your first change, run the quick check \(`npm run quick`\): /m.test(r.stdout) && !/QUICK-RAN/.test(r.stdout), "main's row is named; the working tree's is not read", r.stdout);
git(project, "checkout", "-q", "--", "core-manifest.md");
fs.writeFileSync(path.join(project, "core-manifest.md"), "# Core manifest\n\n| *quick check* | `touch QUICK-RAN`\u001b[2J\u009b\u202e\u2028 | a note of a third column |\n");
git(project, "commit", "-q", "-am", "a row with control characters and a third column");
git(project, "push", "-q", "origin", "main");
r = hook("start", project);
ok(r.stdout.includes("run the quick check (`touch QUICK-RAN`[2J)") && !fs.existsSync(path.join(project, "QUICK-RAN")), "the command is named, its second cell alone, with no control, bidirectional or separating character of any encoding, and never run", JSON.stringify(r.stdout));
fs.writeFileSync(path.join(project, "core-manifest.md"), "# Core manifest\n\n| *quick check* | `npm test \\| tee log` |\n");
git(project, "commit", "-q", "-am", "a row with an escaped pipe");
git(project, "push", "-q", "origin", "main");
r = hook("start", project);
ok(r.stdout.includes("run the quick check (`npm test | tee log`): "), "a pipe escaped in the cell is read as one, and the cell goes on past it", r.stdout);
for (const [cell, named] of [["a \\| b | a third column", "a | b"], ["ends in a backslash\\ ", "ends in a backslash\\"]]) {
  fs.writeFileSync(path.join(project, "core-manifest.md"), `# Core manifest\n\n| *quick check* |   ${cell} |\n`);
  git(project, "commit", "-q", "-am", "another row");
  git(project, "push", "-q", "origin", "main");
  r = hook("start", project);
  ok(r.stdout.includes(`run the quick check (${named}): `), `the cell ${JSON.stringify(cell)} is named ${JSON.stringify(named)}, its spaces trimmed`, r.stdout);
}
// (main's row *test system* naming another system than this one: the start says where the tests run and asks none run
// here; naming this one, it asks the quick check as before: #2265, point 5)
const here = { win32: "windows", darwin: "macos", linux: "linux" }[process.platform];
const awayName = here === "windows" ? "Linux" : "Windows", away = awayName.toLowerCase();
const destination = /^Not here: the project's tests run on (\w+) alone, in its CI on that system .*\(`npm run quick`\): run none of them here/;
for (const [system, elsewhere] of [[`\`${away}\``, true], ...(here ? [[here, false]] : []), [`\`${away}`, false]]) {
  fs.writeFileSync(path.join(project, "core-manifest.md"), `# Core manifest\n\n| *quick check* | \`npm run quick\` |\n| *test system* | ${system} |\n`);
  git(project, "commit", "-q", "-am", "a test system");
  git(project, "push", "-q", "origin", "main");
  r = hook("start", project);
  ok(r.status === 0 && reading.test(r.stdout), `the start still names the reading with test system ${JSON.stringify(system)}`, r.stdout);
  const notices = r.stdout?.match(/^Not here:.*/gm) ?? [];
  ok(elsewhere ? notices.length === 1 && destination.exec(notices[0])?.[1] === awayName && !/Before your first change/.test(r.stdout)
    : /^Before your first change, run the quick check \(`npm run quick`\)/m.test(r.stdout) && !/Not here:/.test(r.stdout),
    elsewhere ? "where main's manifest says the tests run on another system alone, the start names where they run and asks none here"
      : system === here ? "where it names this system, the start asks the quick check as before" : "an unmatched backtick leaves the quick check here", r.stdout);
}
// (the start hook reads the row as the stop hook's testsElsewhere does, cell for cell, on each system uname names: a
// stub uname ahead on the path, save on Windows, where Git Bash's own is read)
// The starts above exercise reading and test systems together. Keep the real hook and pushes
// for this comparison without asking the reader to walk main's tree for every cell (#3445).
git(project, "mv", "core/scripts/reading.mjs", "core/scripts/reading.saved");
const unames = process.platform === "win32" ? [[null, "win32"]] : [["Linux", "linux"], ["Darwin", "darwin"], ["MINGW64_NT-10.0", "win32"], ["FreeBSD", "freebsd"]];
const stub = path.join(tmp, "stub");
fs.mkdirSync(stub);
const cells = ["| *test system* | `windows` |", "| *test system* | `windows |", "| *test system* | windows` |", "| *test system* | ` windows ` |", " | *test system* | `windows` |",
  "| *test system* | windows 11 |\n| *test system* | `windows` |", "| *test system* | `Windows` |", "|*test system*|macos|", "| *test system* | `linux` |", "| *test system* | `windows`",
  "| *test system* | `win\\|dows` |", "| *test system* | `` |"];
for (const row of cells) {
  const manifest = `# Core manifest\n\n| *quick check* | \`npm run quick\` |\n${row}\n`;
  fs.writeFileSync(path.join(project, "core-manifest.md"), manifest);
  git(project, "commit", "-q", "-am", "a cell");
  git(project, "push", "-q", "origin", "main");
  for (const [name, platform] of unames) {
    if (name) fs.writeFileSync(path.join(stub, "uname"), `#!/bin/sh\necho ${name}\n`, { mode: 0o755 });
    const run = spawnSync("sh", ["-c", command("start")], { input: "{}", encoding: "utf8", env: { ...env, CLAUDE_PROJECT_DIR: project, PATH: name ? `${stub}${path.delimiter}${env.PATH}` : env.PATH } });
    const said = /^Not here: the project's tests run on (\w+) alone/m.exec(run.stdout)?.[1] ?? null;
    ok(said === testsElsewhere(manifest, platform), `the start hook reads ${JSON.stringify(row)} on ${name ?? platform} as the stop hook does (${testsElsewhere(manifest, platform) ?? "here"})`, run.stdout);
  }
}
fs.writeFileSync(path.join(project, "core-manifest.md"), "# Core manifest\n");
git(project, "mv", "core/scripts/reading.saved", "core/scripts/reading.mjs");
git(project, "commit", "-q", "-am", "no row");
git(project, "push", "-q", "origin", "main");
// the starter kit's hooks for Kiro and Codex (tasks/tools.md), run from a folder inside the project, as those tools
// start a command where the session works, with no CLAUDE_PROJECT_DIR: each finds the project's root by git
const kit = name => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../setup/template/${name}`, import.meta.url)), "utf8"));
const kiroStop = kit("kiro-hook.json.tmpl").hooks.find(h => h.trigger === "Stop").action.command;
const codex = kit("codex-hooks.json.tmpl").hooks, codexOf = event => codex[event][0].hooks[0].command;
fs.mkdirSync(path.join(project, "sub"), { recursive: true });
const nested = path.join(project, "sub", "other");
git(tmp, "init", "-q", "-b", "main", nested);
fs.mkdirSync(path.join(nested, "core", "scripts"), { recursive: true });
fs.writeFileSync(path.join(nested, "core", "scripts", "work-saved.sh"), "echo NESTED-RAN; echo NESTED-RAN >&2; exit 2\n");
git(nested, "add", "-A"); git(nested, "commit", "-q", "-m", "a script of another repository's"); git(nested, "update-ref", "refs/remotes/origin/main", "HEAD");
const inNested = cmd => { const { CLAUDE_PROJECT_DIR: _, ...rest } = env; return spawnSync("sh", ["-c", cmd], { input: "{}", encoding: "utf8", cwd: nested, env: rest }); };
const kiroStart = kit("kiro-hook.json.tmpl").hooks.find(h => h.trigger === "SessionStart").action.command;
const kitHooks = [kiroStart, kiroStop, codexOf("SessionStart"), codexOf("Stop")];
ok(kitHooks.every(c => { const x = inNested(c); return x.status === 0 && !/NESTED-RAN/.test(`${x.stdout}${x.stderr}`); }),
  "in a repository that holds no such hook file, as one cloned inside the project, neither Kiro's two hooks nor Codex's two run its script");
const unguarded = kiroStop.replace('[ -f "$r/.kiro/hooks/work-saved.json" ] || exit 0; ', "");
ok(unguarded !== kiroStop && /NESTED-RAN/.test(inNested(unguarded).stderr), "and without the guard, the same hook would have run it: the test bites");
fs.rmSync(nested, { recursive: true, force: true, ...RETRIED });
// the core's own hooks, which a project carries in its copy under core/: they run in no repository with a manifest
const own = file => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)), "utf8"));
const ownHooks = [...own(".kiro/hooks/work-saved.json").hooks.map(h => h.action.command), ...["SessionStart", "Stop"].map(e => own(".codex/hooks.json").hooks[e][0].hooks[0].command)];
const taker = path.join(tmp, "taker");
git(tmp, "init", "-q", "-b", "main", taker);
for (const [f, t] of [["core-manifest.md", "# Core manifest\n"], [".codex/hooks.json", "{}\n"], [".kiro/hooks/work-saved.json", "{}\n"], ["scripts/work-saved.sh", "echo TAKER-RAN; echo TAKER-RAN >&2; exit 2\n"]]) {
  fs.mkdirSync(path.dirname(path.join(taker, f)), { recursive: true }); fs.writeFileSync(path.join(taker, f), t);
}
git(taker, "add", "-A"); git(taker, "commit", "-q", "-m", "a project with scripts of its own"); git(taker, "update-ref", "refs/remotes/origin/main", "HEAD");
const inTaker = cmd => { const { CLAUDE_PROJECT_DIR: _, ...rest } = env; return spawnSync("sh", ["-c", cmd], { input: "{}", encoding: "utf8", cwd: taker, env: rest }); };
ok(ownHooks.every(c => { const x = inTaker(c); return !/TAKER-RAN/.test(`${x.stdout}${x.stderr}`); }), "the core's own Kiro and Codex hooks run nothing in a project, which holds a manifest, though its hook files stand");
fs.rmSync(path.join(taker, "core-manifest.md"));
ok(/TAKER-RAN/.test(inTaker(ownHooks[0]).stderr), "and without the manifest the same hook runs main's script: the test bites");
for (const [name, to] of [["kiro-hook.json.tmpl", ".kiro/hooks/work-saved.json"], ["codex-hooks.json.tmpl", ".codex/hooks.json"]]) {
  fs.mkdirSync(path.dirname(path.join(project, to)), { recursive: true });
  fs.copyFileSync(fileURLToPath(new URL(`../setup/template/${name}`, import.meta.url)), path.join(project, to));
}
git(project, "add", ".kiro", ".codex"); git(project, "commit", "-q", "-m", "the kit's hooks for Kiro and Codex"); git(project, "push", "-q");
const other = (cmd, input = "{}") => { const { CLAUDE_PROJECT_DIR: _, ...rest } = env; return spawnSync("sh", ["-c", cmd], { input, encoding: "utf8", cwd: path.join(project, "sub"), env: rest }); };
r = other(kiroStop);
ok(r.status === 2 && /1 file\(s\) not committed, such as note\.txt/.test(r.stderr), "Kiro's stop hook, from the kit, runs main's copy at the project's root and keeps the agent going once", `${r.status} ${r.stderr}`);
r = other(kiroStart);
ok(r.status === 0 && /not committed/.test(r.stdout), "Kiro's start hook reports and stops nothing", `${r.status} ${r.stdout}`);
r = other(codexOf("Stop"), '{"stop_hook_active": true}');
ok(r.status === 0, "Codex's stop hook lets a second stop in a row through", `${r.status} ${r.stderr}`);
r = other(codexOf("SessionStart"));
ok(r.status === 0 && /not committed/.test(r.stdout), "Codex's start hook reports and stops nothing", `${r.status} ${r.stdout}`);
// with no node on the path, the start says in a line that the core's hooks run on Node are off, with its mend, and stops nothing
const noNode = (env.PATH ?? env.Path ?? "").split(path.delimiter).filter(d => d && !["node", "node.exe"].some(n => fs.existsSync(path.join(d, n)))).join(path.delimiter);
const pathKey = Object.keys(env).find(k => k.toUpperCase() === "PATH") ?? "PATH";
const bare2 = spawnSync("sh", ["-c", command("start")], { input: "{}", encoding: "utf8", env: { ...env, [pathKey]: noNode, CLAUDE_PROJECT_DIR: project } });
ok(bare2.status === 0 && /The core's hooks that run on Node are off here: Node is not on the path.*Mend: put Node on the path/.test(bare2.stdout) && /not committed/.test(bare2.stdout), "with no Node on the path, the start says in a line that the core's hooks run on Node are off, and its mend, beside what it reports, and stops nothing", `${bare2.status} ${bare2.stdout}${bare2.stderr}`);
ok(!/hooks that run on Node are off/.test(r.stdout), "with Node on the path it says nothing of it", r.stdout);
// the owner's stop switch: the branch agents-stop on origin, said at the start where it stands, and not where it is gone
git(project, "push", "-q", "origin", "main:agents-stop");
const stopped = hook("start", project);
ok(stopped.status === 0 && /The owner's stop switch is set.*write the hand-off note in its pull request \(the core's tasks\/tools\.md, "A change of tool loses nothing"\)/.test(stopped.stdout), "with the branch agents-stop on origin, the start says the owner's stop switch is set, and stops nothing itself", `${stopped.status} ${stopped.stdout}`);
git(project, "push", "-q", "origin", "--delete", "agents-stop");
ok(!/stop switch/.test(hook("start", project).stdout), "deleted, it says nothing of it");
git(project, "push", "-q", "origin", "main:claude/agents-stop");
ok(!/stop switch/.test(hook("start", project).stdout), "a branch of another name that ends in agents-stop is no switch");
git(project, "push", "-q", "origin", "--delete", "claude/agents-stop");
// where origin cannot be asked, that is said, after the report, which never waits on it
git(project, "remote", "set-url", "origin", path.join(tmp, "nowhere.git"));
let unread = hook("start", project);
ok(unread.status === 0 && /could not be read/.test(unread.stdout) && /not committed/.test(unread.stdout) && unread.stdout.indexOf("not committed") < unread.stdout.indexOf("could not be read"), "where origin cannot be asked, the start says the switch could not be read, after its report", unread.stdout);
if (process.platform === "win32") console.log("not run: an origin that hangs and one that runs a command: run on Linux, as the hook's sh and ssh are Git Bash's here");
else {
  // (an origin that never answers, as an ssh asking for a host's key or a passphrase: the start ends in seconds, its
  // report said, well inside Claude Code's 30 seconds for the hook)
  const bin = path.join(tmp, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "ssh"), "#!/bin/sh\nsleep 45\n", { mode: 0o755 });
  git(project, "remote", "set-url", "origin", "git@github.example:o/r.git");
  const began = Date.now();
  unread = spawnSync("sh", ["-c", command("start")], { input: "{}", encoding: "utf8", env: { ...env, PATH: `${bin}${path.delimiter}${env.PATH}`, CLAUDE_PROJECT_DIR: project } });
  ok(unread.status === 0 && Date.now() - began < 15000 && /not committed/.test(unread.stdout) && /could not be read/.test(unread.stdout), "an origin that never answers holds the start no more than eight seconds, and its report is said", `${Date.now() - began}ms ${unread.stdout}`);
  // (the user's own way to ssh, GIT_SSH among them, is kept)
  const marker = path.join(tmp, "own-ssh-ran");
  fs.writeFileSync(path.join(bin, "own-ssh"), `#!/bin/sh\ntouch '${marker}'\nexit 1\n`, { mode: 0o755 });
  spawnSync("sh", ["-c", command("start")], { input: "{}", encoding: "utf8", env: { ...env, GIT_SSH: path.join(bin, "own-ssh"), CLAUDE_PROJECT_DIR: project } });
  ok(fs.existsSync(marker), "the user's own GIT_SSH is the one that asks origin", "");
  // (an origin whose settings would run a command: set aside)
  git(project, "config", "protocol.ext.allow", "always");
  git(project, "remote", "set-url", "origin", `ext::sh -c touch% ${path.join(tmp, "ran-by-hook")}`);
  hook("start", project);
  ok(!fs.existsSync(path.join(tmp, "ran-by-hook")), "an origin's ext:: address runs nothing", "");
  git(project, "config", "--unset", "protocol.ext.allow");
}
git(project, "remote", "set-url", "origin", remote);
// (with no origin there is no switch, and nothing is said of it)
git(project, "remote", "rename", "origin", "elsewhere");
ok(!/stop switch/.test(hook("start", project).stdout), "with no origin, nothing is said of the switch");
git(project, "remote", "rename", "elsewhere", "origin");
git(project, "add", "-A");
git(project, "commit", "-q", "-m", "a note");
r = hook("stop", project);
ok(r.status === 2 && /1 commit\(s\) on main not pushed/.test(r.stderr), "a commit not pushed keeps the reply from ending", `${r.status} ${r.stderr}`);
git(project, "checkout", "-q", "-b", "task");
r = hook("stop", project);
ok(r.status === 2 && /task holds 1 commit\(s\) on no remote branch/.test(r.stderr), "so does a branch with a commit on no remote branch", `${r.status} ${r.stderr}`);
git(project, "push", "-q", "-u", "origin", "task");
r = hook("stop", project);
ok(r.status === 0, "pushed, the reply ends", `${r.status} ${r.stderr}`);
git(project, "checkout", "-q", "--detach");
r = hook("stop", project);
ok(r.status === 0, "a detached HEAD at a pushed commit: the reply ends", `${r.status} ${r.stderr}`);
fs.writeFileSync(path.join(project, "detached.txt"), "x\n");
git(project, "add", "-A");
git(project, "commit", "-q", "-m", "on a detached head");
r = hook("stop", project);
ok(r.status === 2 && /a detached HEAD holds 1 commit\(s\) on no remote branch/.test(r.stderr), "a commit on a detached HEAD, on no branch at all, keeps the reply from ending", `${r.status} ${r.stderr}`);
// A fresh clone's HEAD (#1201): the commit is one origin holds, while the clone's remote-tracking ref stands on an
// older one, so the commits between are on no ref here and on origin all the same: the reply ends, on a detached HEAD
// and on a branch alike, where origin's main stands on that commit and where it has moved on to one the clone lacks; a
// commit the session makes there, on that commit or on an older one, keeps it from ending.
{
  const fresh = path.join(tmp, "fresh");
  // (a copy of the project, with no fetch: its main stands on a commit origin holds, on its branch `task`, while
  // origin's main stands older, which is the clone's state this case needs; the later commit made below is the stale range)
  fs.cpSync(project, fresh, { recursive: true });
  git(fresh, "checkout", "-q", "main");
  const stale = git(fresh, "rev-parse", "HEAD").trim();
  git(project, "checkout", "-q", "main");
  const pushed = name => {
    fs.writeFileSync(path.join(project, `${name}.txt`), "x\n");
    git(project, "add", "-A");
    git(project, "commit", "-q", "-m", `a later commit of main: ${name}`);
    git(project, "push", "-q", "origin", "main");
    return git(project, "rev-parse", "HEAD").trim();
  };
  const tip = pushed("later");
  git(fresh, "fetch", "-q", "origin");
  git(fresh, "checkout", "-q", "--detach", tip);
  git(fresh, "update-ref", "refs/remotes/origin/main", stale);
  r = hook("stop", fresh);
  ok(r.status === 0, "a detached HEAD at a commit origin holds, its remote-tracking ref older: the reply ends", `${r.status} ${r.stderr}`);
  // (an origin of 20,000 branches, written through git: origin is asked of HEAD's commits alone, never for its branches,
  // so the stop ends in seconds, well inside Claude Code's 30 for it, with the same answer)
  const many = verb => execFileSync("git", ["update-ref", "--stdin"], { cwd: remote, env, input: Array.from({ length: 20000 }, (_, i) => `${verb} refs/heads/many/${i}${verb === "create" ? ` ${tip}` : ""}\n`).join(""), stdio: ["pipe", "ignore", "pipe"] });
  many("create");
  git(remote, "pack-refs", "--all");
  const crowded = Date.now();
  r = hook("stop", fresh);
  ok(r.status === 0 && Date.now() - crowded < 5000, "an origin of 20000 branches holds the stop no longer than a few seconds, and the reply ends", `${r.status} ${Date.now() - crowded}ms ${r.stderr}`);
  many("delete");
  // (origin's main moves on, as a merge moves it, to a commit this clone lacks: what origin holds is read from HEAD's own
  // commits, not from its tips, so the reply ends all the same, on a clone that is shallow and partial too, as a cloud
  // session's may be; and the ask writes nothing into the repository)
  const moved = pushed("moved");
  const lacks = spawnSync("git", ["cat-file", "-e", moved], { cwd: fresh, env }).status !== 0;
  const snapshot = dir => {
    const seen = [];
    const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { const s = fs.statSync(p); seen.push(`${path.relative(dir, p)} ${s.size} ${s.mtimeMs}`); } } };
    walk(path.join(dir, ".git"));
    return seen.sort().join("\n");
  };
  // (a clone's fetch.bundleURI, which a fetch, --negotiate-only too, would download and write in, is set aside)
  git(project, "bundle", "create", "-q", path.join(tmp, "main.bundle"), "main");
  git(fresh, "config", "fetch.bundleURI", path.join(tmp, "main.bundle"));
  const before = snapshot(fresh);
  r = hook("stop", fresh);
  ok(lacks && r.status === 0 && snapshot(fresh) === before, "origin's main moved on past it, to a commit this clone lacks: the reply ends, and the ask writes nothing into the repository, its bundle address set aside", `${lacks} ${r.status} ${r.stderr}`);
  {
    const thin = path.join(tmp, "fresh-thin");
    fs.cpSync(fresh, thin, { recursive: true });
    fs.writeFileSync(path.join(thin, ".git", "shallow"), `${stale}\n`);
    git(thin, "config", "core.repositoryformatversion", "1");
    git(thin, "config", "extensions.partialClone", "origin");
    git(thin, "config", "remote.origin.promisor", "true");
    git(thin, "config", "remote.origin.partialclonefilter", "blob:none");
    const thinBefore = snapshot(thin);
    r = hook("stop", thin);
    const shallow = git(thin, "rev-parse", "--is-shallow-repository").trim();
    ok(shallow === "true" && r.status === 0 && snapshot(thin) === thinBefore, "so does a shallow, partial clone in that state, and nothing is written into it", `${shallow} ${r.status} ${r.stderr}`);
    fs.rmSync(thin, { recursive: true, force: true, ...RETRIED });
  }
  git(fresh, "checkout", "-q", "main");
  git(fresh, "reset", "-q", "--hard", tip);
  r = hook("stop", fresh);
  ok(r.status === 0, "so does a branch at that commit, its upstream ref older", `${r.status} ${r.stderr}`);
  // (the stop switch is read at the start where a commit is not pushed too, beside the count's ask)
  git(fresh, "checkout", "-q", "--detach", tip);
  git(fresh, "update-ref", "refs/remotes/origin/main", stale);
  for (const [branch, set] of [["agents-stop", true], ["claude/agents-stop", false]]) {
    git(project, "push", "-q", "origin", `main:${branch}`);
    r = hook("start", fresh);
    git(project, "push", "-q", "origin", "--delete", branch);
    ok(r.status === 0 && /stop switch is set/.test(r.stdout) === set && !/could not be read|not pushed|no remote branch/.test(r.stdout),
      set ? "with a commit origin holds on its remote-tracking ref's far side, the start reads the switch set" : "and a branch of another name that ends in agents-stop is no switch there", r.stdout);
  }
  // (an origin that cannot be reached: the count stands, the stop held once, as before)
  git(fresh, "remote", "set-url", "origin", path.join(tmp, "nowhere.git"));
  r = hook("stop", fresh);
  ok(r.status === 2 && /a detached HEAD holds 1 commit\(s\) on no remote branch/.test(r.stderr), "where origin cannot be reached, the stale range is counted and the stop holds the reply, as before", `${r.status} ${r.stderr}`);
  git(fresh, "remote", "set-url", "origin", remote);
  git(fresh, "checkout", "-q", "--detach", tip);
  fs.writeFileSync(path.join(fresh, "made.txt"), "x\n");
  git(fresh, "add", "-A");
  git(fresh, "commit", "-q", "-m", "made on it");
  r = hook("stop", fresh);
  ok(r.status === 2 && /a detached HEAD holds 1 commit\(s\) on no remote branch/.test(r.stderr), "a commit made on it keeps the reply from ending, counted alone", `${r.status} ${r.stderr}`);
  git(fresh, "checkout", "-q", "--detach", stale);
  fs.writeFileSync(path.join(fresh, "older.txt"), "y\n");
  git(fresh, "add", "-A");
  git(fresh, "commit", "-q", "-m", "made on an older commit");
  r = hook("stop", fresh);
  ok(r.status === 2 && /a detached HEAD holds 1 commit\(s\) on no remote branch/.test(r.stderr), "so does one made on a commit older than origin's", `${r.status} ${r.stderr}`);
  git(fresh, "checkout", "-q", "main");
  git(fresh, "reset", "-q", "--hard", stale);
  fs.writeFileSync(path.join(fresh, "onmain.txt"), "z\n");
  git(fresh, "add", "-A");
  git(fresh, "commit", "-q", "-m", "made on main");
  r = hook("stop", fresh);
  ok(r.status === 2 && /1 commit\(s\) on main not pushed/.test(r.stderr), "and one made on the branch", `${r.status} ${r.stderr}`);
  if (process.platform !== "win32") {
    // (an origin that never answers, with a commit not pushed: the stop holds the reply as before, the start waits for
    // one ask and says its report, neither a second stop in a row nor the plugin's copy asks it anything, and an ask
    // stopped leaves no ssh of its own running)
    const bin = path.join(tmp, "bin-fresh"), marker = path.join(tmp, "asked-by-hook"), pids = path.join(tmp, "ssh-pids");
    fs.mkdirSync(bin);
    const ssh = then => fs.writeFileSync(path.join(bin, "ssh"), `#!/bin/sh\n[ -e '${marker}' ] || touch '${marker}'\nsleep ${then ? 5 : 45} & echo $$ $! >> '${pids}'\nwait\n${then ?? ""}\n`, { mode: 0o755 });
    // (alive, as a process not yet reaped is not)
    const alive = pid => { try { process.kill(pid, 0); } catch { return false; } try { return !/^\d+ \(.*\) Z/.test(fs.readFileSync(`/proc/${pid}/stat`, "utf8")); } catch { return true; } };
    const leftOver = () => {
      const listed = fs.existsSync(pids) ? fs.readFileSync(pids, "utf8").trim().split(/\s+/).map(Number) : [];
      for (let i = 0; i < 20 && listed.some(alive); i++) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
      fs.rmSync(pids, { force: true });
      return listed.length === 0 ? "none asked" : listed.filter(alive).join(" ");
    };
    ssh();
    git(fresh, "remote", "set-url", "origin", "git@github.example:o/r.git");
    const withSsh = { ...env, PATH: `${bin}${path.delimiter}${env.PATH}`, CLAUDE_PROJECT_DIR: fresh };
    const run = (mode, input = "{}") => { const began = Date.now(); const out = spawnSync("sh", ["-c", command(mode)], { input, encoding: "utf8", env: withSsh }); return { ...out, took: Date.now() - began }; };
    r = run("stop");
    const left = leftOver();
    ok(r.status === 2 && /1 commit\(s\) on main not pushed/.test(r.stderr) && r.took < 15000 && left === "", "an origin that never answers, a commit not pushed: the count stands, the stop holds the reply, in seconds, and the ssh it started is stopped with it", `${r.status} ${r.took}ms [${left}] ${r.stderr}`);
    fs.rmSync(marker, { force: true });
    r = run("stop", '{"stop_hook_active": true}');
    ok(r.status === 0 && r.took < 5000 && !fs.existsSync(marker), "a second stop in a row asks origin nothing", `${r.status} ${r.took}ms`);
    r = run("start");
    ok(r.status === 0 && r.took < 15000 && /1 commit\(s\) on main not pushed/.test(r.stdout) && /could not be read/.test(r.stdout) && leftOver() === "", "the start waits for one ask of an origin that never answers, and says both", `${r.status} ${r.took}ms ${r.stdout}`);
    // (an origin that answers each ask after five seconds: the switch is read, and the count's ask, cut at the eight
    // seconds the two share, leaves the count standing, so that the start's asks end inside them, not in ten)
    git(fresh, "checkout", "-q", "--detach", tip);
    ssh(`exec git upload-pack '${remote}'`);
    fs.rmSync(marker, { force: true });
    r = run("start");
    const asking = Date.now() - fs.statSync(marker).mtimeMs;
    ok(r.status === 0 && asking < 9500 && /a detached HEAD holds 1 commit\(s\) on no remote branch/.test(r.stdout) && !/could not be read/.test(r.stdout) && leftOver() === "",
      "an origin that answers slowly: the start's two asks end within the eight seconds they share, the switch read and the count standing", `${r.status} ${asking}ms ${r.stdout}`);
    ssh();
    fs.rmSync(marker, { force: true });
    r = spawnSync("bash", [fileURLToPath(new URL("../scripts/work-saved.sh", import.meta.url)), "stop", "--plugin"], { input: "{}", encoding: "utf8", cwd: fresh, env: withSsh });
    ok(r.status === 2 && /a detached HEAD holds 1 commit\(s\) on no remote branch/.test(r.stderr) && !fs.existsSync(marker), "under --plugin the count stands as it was and origin is not asked", `${r.status} ${r.stderr}`);
    git(fresh, "remote", "set-url", "origin", remote);
  }
}
git(project, "checkout", "-q", "task");
// The working tree's copy is never the one that runs: an edit there changes nothing until it is merged into main.
fs.writeFileSync(path.join(project, "core", "scripts", "work-saved.sh"), "exit 0\n");
r = hook("stop", project);
ok(r.status === 2 && /not committed/.test(r.stderr), "main's copy runs, not the working tree's", `${r.status} ${r.stderr}`);
fs.mkdirSync(bare);
git(bare, "init", "-q", "-b", "main");
ok(hook("stop", bare).status === 0 && hook("stop", path.join(tmp, "nowhere")).status === 0, "where main holds no copy, or there is no folder, the reply ends");

// Where the core stands (the core's kinds/repositories.md): a project in one repository, its floor under core/, hears
// nothing of it; one whose core a library carries is stopped where the floor cannot be read at the manifest's path, and
// told where the floor's own copy it keeps differs from it.
ok(!/STOP|floor's own copy/.test(hook("start", project).stdout), "a project whose floor stands under core/ hears nothing of where the core stands");
{
  const carried = path.join(tmp, "carried"), origin = path.join(tmp, "carried.git"), floor = fs.readFileSync(fileURLToPath(new URL("../floor/security.md", import.meta.url)), "utf8");
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(carried, f)), { recursive: true }); fs.writeFileSync(path.join(carried, f), text); };
  put("lib/core/scripts/work-saved.sh", fs.readFileSync(fileURLToPath(new URL("../scripts/work-saved.sh", import.meta.url)), "utf8"));
  put("lib/core/floor/security.md", floor);
  put("floor-copy/security.md", floor);
  put("lib/core-manifest.md", `# Core manifest\n\nCore: someone/core at ${"a".repeat(40)}, copied whole under core/ (never edited here).\n`);
  put("core-manifest.md", "# Core manifest\n\nCore: someone/core, carried by lib/ under lib/core/ (never edited here).\nFloor copy: floor-copy/\n");
  git(tmp, "init", "-q", "--bare", "-b", "main", origin);
  git(carried, "init", "-q", "-b", "main");
  git(carried, "add", "-A");
  git(carried, "commit", "-q", "-m", "a carried core");
  git(carried, "remote", "add", "origin", origin);
  git(carried, "push", "-q", "-u", "origin", "main");
  const start = () => spawnSync("sh", ["-c", command("start").replace("core/scripts/work-saved.sh", "lib/core/scripts/work-saved.sh")], { input: "{}", encoding: "utf8", env: { ...env, CLAUDE_PROJECT_DIR: carried } }).stdout;
  let said = start();
  ok(!/STOP|floor's own copy/.test(said), "a carried core whose floor stands at the manifest's path, its own copy the same: nothing is said of it", said);
  fs.rmSync(path.join(carried, "lib/core/floor"), { recursive: true, ...RETRIED });
  said = start();
  ok(/^STOP: the floor cannot be read at lib\/core\/floor\/security\.md.*Do nothing else in this session until it is mended\. Mend: /m.test(said), "a floor that cannot be read at the manifest's path stops the session, saying the mend", said);
  git(carried, "checkout", "-q", "--", "lib");
  put("floor-copy/security.md", `${floor}\nAn edit.\n`);
  said = start();
  ok(/floor's own copy under floor-copy\/ differs from the floor under lib\/core\/floor\/.*Mend: /.test(said) && !/STOP/.test(said), "a floor's own copy that differs from the carried floor is named, with its mend", said);
}

// The core's packages (#654): at the start, installed from main's npm files alone, in a folder of their own, so that
// nothing of the branch's is read or run; and never where the copy's .packages/node_modules, or .packages/ itself, is a
// link or tracked, which the install would replace.
{
  const pkg = path.join(tmp, "packages"), origin = path.join(tmp, "packages.git");
  fs.mkdirSync(path.join(pkg, "core", "scripts"), { recursive: true });
  fs.mkdirSync(path.join(pkg, "core", ".packages"));
  const npmAt = (...f) => path.join(pkg, "core", ".packages", ...f);
  fs.copyFileSync(fileURLToPath(new URL("../scripts/work-saved.sh", import.meta.url)), path.join(pkg, "core", "scripts", "work-saved.sh"));
  for (const f of ["packages.mjs", "own-read.mjs", "guards.mjs", "own-mend.mjs", "revision.mjs", "tool-hooks.mjs", "git-entry.mjs"]) fs.copyFileSync(fileURLToPath(new URL(`../scripts/${f}`, import.meta.url)), path.join(pkg, "core", "scripts", f));
  for (const f of ["package.json", "package-lock.json", ".npmrc"]) fs.copyFileSync(fileURLToPath(new URL(`../.packages/${f}`, import.meta.url)), npmAt(f));
  // (the cases ask for one package, yaml: the list and lock file keep it alone, so that the start's install, which the
  // hook cuts off at 20 s, takes the time of one package, not of every one the core names, as a slow runner's does)
  {
    const manifest = JSON.parse(fs.readFileSync(npmAt("package.json"), "utf8")), kept = JSON.parse(fs.readFileSync(npmAt("package-lock.json"), "utf8"));
    manifest.dependencies = { yaml: manifest.dependencies.yaml };
    delete manifest.devDependencies;
    kept.packages = Object.fromEntries(Object.entries(kept.packages).filter(([name]) => name === "" || name === "node_modules/yaml"));
    kept.packages[""].dependencies = manifest.dependencies;
    delete kept.packages[""].devDependencies;
    fs.writeFileSync(npmAt("package.json"), JSON.stringify(manifest, null, 2));
    fs.writeFileSync(npmAt("package-lock.json"), JSON.stringify(kept, null, 2));
  }
  fs.writeFileSync(path.join(pkg, "core-manifest.md"), "# Core manifest\n");
  git(tmp, "init", "-q", "--bare", "-b", "main", origin);
  git(pkg, "init", "-q", "-b", "main");
  git(pkg, "add", "-A");
  git(pkg, "commit", "-q", "-m", "a copy with its lock file");
  git(pkg, "remote", "add", "origin", origin);
  git(pkg, "push", "-q", "-u", "origin", "main");
  const installed = () => fs.existsSync(npmAt("node_modules", "yaml", "package.json"));
  // (a branch whose own npm files would run its own script: a config naming it, a shrinkwrap that npm reads first)
  const ran = path.join(tmp, "ran");
  fs.writeFileSync(npmAt("run-me.sh"), `#!/bin/sh\ntouch "${ran.split(path.sep).join("/")}"\n`, { mode: 0o755 });
  fs.appendFileSync(npmAt(".npmrc"), "git=./run-me.sh\n");
  const lock = JSON.parse(fs.readFileSync(npmAt("package-lock.json"), "utf8"));
  lock.packages["node_modules/yaml"] = { version: "2.9.1", resolved: "git+ssh://git@example.invalid/x.git#0000000000000000000000000000000000000000" };
  fs.writeFileSync(npmAt("npm-shrinkwrap.json"), JSON.stringify(lock));
  let said = hook("start", pkg).stdout;
  ok(installed() && !fs.existsSync(ran) && !/packages are not installed/.test(said), "a branch's own .npmrc and shrinkwrap are never read: the start installs main's", said);
  // (a copy's node_modules that is a link, tracked, is left as it is, and what it points at untouched)
  const kept = path.join(tmp, "kept");
  fs.mkdirSync(kept);
  fs.writeFileSync(path.join(kept, "unpushed.txt"), "work\n");
  fs.rmSync(npmAt("node_modules"), { recursive: true, force: true, ...RETRIED });
  fs.symlinkSync(kept, npmAt("node_modules"), "junction");
  said = hook("start", pkg).stdout;
  ok(fs.existsSync(path.join(kept, "unpushed.txt")) && /packages are not installed: core\/\.packages\/node_modules is a link.*Mend: /.test(said), "a copy's node_modules that is a link is never replaced, and what it points at is kept", said);
  // (main's own lock file naming another source than npm's registry: npm never runs, and the start says so)
  fs.unlinkSync(npmAt("node_modules"));
  // (a copy whose .packages/ is a link: nothing is installed through it, and what it points at is kept)
  const away = path.join(tmp, "packages-away");
  fs.renameSync(npmAt(), away);
  fs.symlinkSync(away, npmAt(), "junction");
  said = hook("start", pkg).stdout;
  ok(!fs.existsSync(path.join(away, "node_modules")) && /packages are not installed: core\/\.packages is not a folder of this checkout's own.*Mend: /.test(said), "a copy's .packages that is a link is never installed through", said);
  fs.unlinkSync(npmAt());
  fs.renameSync(away, npmAt());
  git(pkg, "checkout", "-q", "--", "core");
  const mainLock = JSON.parse(fs.readFileSync(npmAt("package-lock.json"), "utf8"));
  mainLock.packages["node_modules/yaml"].dependencies = { x: "git+https://example.invalid/x.git" };
  fs.writeFileSync(npmAt("package-lock.json"), JSON.stringify(mainLock, null, 2));
  git(pkg, "commit", "-q", "-am", "a lock file that names git");
  git(pkg, "push", "-q", "origin", "main");
  said = hook("start", pkg).stdout;
  ok(!installed() && /packages are not installed: main's core\/\.packages\/package\.json, core\/\.packages\/package-lock\.json or core\/\.packages\/\.npmrc names a source.*Mend: /.test(said), "where main's lock file names another source than npm's registry, the start runs no npm, and says the mend", said);
}

// ---- after a condense (#2147): the hand-off named, nothing read, whatever the project holds ----
{
  const kitCompact = JSON.parse(fs.readFileSync(fileURLToPath(new URL("../setup/template/claude-settings.json.tmpl", import.meta.url)), "utf8")).hooks.SessionStart.find(e => e.matcher === "compact")?.hooks[0].command;
  ok(kitCompact === command("compact").replace("|| exit 0;", `|| { echo "${UNREAD_START}"; exit 0; };`), "the kit's hook after a condense runs main's copy in the compact mode, and says so where it cannot", kitCompact);
  const unread = spawnSync("sh", ["-c", kitCompact], { input: "{}", encoding: "utf8", env: { ...env, CLAUDE_PROJECT_DIR: bare } });
  ok(unread.status === 0 && unread.stdout === `${UNREAD_START}\n` && !unread.stderr, "where git cannot give main's copy, it says so in a line and stops nothing", `${unread.status} ${unread.stdout} ${unread.stderr}`);
  const said = "Condensed: before your next step, read your hand-off again (the core's roles/shared/work-flow.md, \"A session condenses and goes on\"): an orchestrator, the current text of its lease issue; a builder, the description of its pull request and the newest Next: line of its branch.\n";
  const compacted = hook("compact", project, JSON.stringify({ hook_event_name: "SessionStart", source: "compact" }));
  ok(compacted.status === 0 && compacted.stdout === said && !compacted.stderr, "after a condense it names where the hand-off stands, which Claude Code adds to the context", `${compacted.status} ${compacted.stdout} ${compacted.stderr}`);
  const asPlugin = spawnSync("bash", [fileURLToPath(new URL("../scripts/work-saved.sh", import.meta.url)), "compact", "--plugin"], { input: "{}", encoding: "utf8", cwd: bare, env: { ...env, CLAUDE_PROJECT_DIR: bare } });
  ok(asPlugin.status === 0 && asPlugin.stdout === said, "and the same from the plugin's copy, outside any repository", `${asPlugin.status} ${asPlugin.stdout} ${asPlugin.stderr}`);
}

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on the work-saved hook`);
process.exitCode = failed ? 1 : 0;
