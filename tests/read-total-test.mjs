// Tests for the total read (scripts/read-total.mjs; core-changes/cleaning.md, "A cut or a join lowers the total read"; #469):
// on a small core held in memory, a cut that lets a kind of task read less passes the three conditions, and one that
// makes a reader read more, that raises the sum, or that leaves a reader without a file it read fails, each saying its
// mend, save a file the description says was never needed; a change that adds or takes out no file is no cut. A
// project's half is read beside the core's, and a split by place is held to the two halves' sum and the third
// condition alone (#1778). A module whose rules moved leads, by the moved map, to a file or folder that
// stands, or is named (#484, point 11). And on
// the core's own history and tree, the script runs and fails a call it does not know with its mend.
//
//   node tests/read-total-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { gitSupportsAttrs, scratchProject } from "../scripts/reading-scratch.mjs";
import { inTime, linkedAway, loadedBy, removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { FLOOR, MAKE, START } from "../scripts/reading.mjs";
import { OPEN, candidates, conditions, cuts, placeOf, tasks, total, tree, unmapped } from "../scripts/read-total.mjs";

let count = 0, failed = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const said = list => mended(list.map(l => `FAIL: ${l}`).join("\n"));

// A tree in memory: { path: text }.
const memory = texts => ({
  read: f => texts[f] ?? null,
  list: folder => Object.keys(texts).filter(f => f.startsWith(`${folder}/`) && !f.slice(folder.length + 1).includes("/") && f.endsWith(".md")).sort(),
  size: f => (f in texts ? Buffer.byteLength(texts[f]) : null),
});
// (a file's text: its head, then `n` lines of rules of its own, each told by its tag and number, so moved text is seen)
const rules = (tag, n, from = 0) => Array.from({ length: n }, (_, i) => `- A rule of ${tag}, number ${from + i}, which says what it says at some length.`).join("\n");
const text = (head, tag, n, from = 0) => `${head}\n\n${rules(tag, n, from)}\n`;
const core = {
  [FLOOR]: text("# F", "the floor", 30),
  "roles/builder.md": `# B\n\nRead at the start by the role \`builder\`.\n\n**${START}** \`roles/shared/work.md\`.\n`,
  "roles/reviewer.md": `# R\n\nRead at its start by the role \`reviewer\`.\n\n**${START}** \`roles/shared/work.md\`.\n`,
  "roles/shared/work.md": text("# W\n\nRead at the start of every task.", "work", 40),
  "kinds/screens.md": text("# S\n\nRead when a screen changes: the kinds `screen` and `polish`.", "screens", 120),
};
// (the cut: a part of the screens module only a polish task needs moves to a module of its own)
const cut = { ...core, "kinds/screens.md": text("# S\n\nRead when a screen changes: the kind `screen`.", "screens", 60), "tasks/polish.md": text("# P\n\nRead before a polish task: the kind `polish`.", "screens", 40, 60) };
const given = [{ id: "aaaaaaa", paths: ["src/a.js"] }, { id: "bbbbbbb", paths: ["src/b.js"] }];
const before = total(memory(core), given);
const after = texts => { const head = total(memory(texts), given, before); return [total(memory(core), given, head), head]; };

let got = conditions(...after(cut), "Never needed: `kinds/screens.md`, for a polish task, whose part moved to `tasks/polish.md`.");
ok(got.cut && !got.failures.length, "a cut that lets a polish task read less, no reader reading more, passes the three conditions", got.failures.join("\n"));
ok(before.readers.get("a builder's task of the kind polish").cost > total(memory(cut), given).readers.get("a builder's task of the kind polish").cost, "the kind that needed only a part reads less after the cut");
// (a tree's readers try their paths on the path patterns within the steps it is given, its own (#673): past them it
// fails, saying its mend, since a reading that takes every pattern left as matching weighs nothing; within them it
// reads as with all of LIMITS.steps)
let past = null;
try { total(memory(core), given, null, MAKE); } catch (e) { past = e; }
ok(past && /take more than the \d+ steps the total read gives one tree\. Mend: /.test(past.message) && said([past.message]) && total(memory(core), given, null, 1 << 20).sum === before.sum,
  "a tree whose readers' tries of their paths take more steps than it is given fails, saying its mend; within them it reads as with all of them", past?.message);

// (a cut that splits the start file in two: every reader opens both, so each reads more, its extra open counted)
const startSplit = { ...core, "roles/shared/work.md": text("# W\n\nRead at the start of every task.", "work", 20), "roles/shared/more.md": text("# M\n\nRead at the start of every task.", "work", 20, 20) };
startSplit["roles/builder.md"] = startSplit["roles/builder.md"].replace("`roles/shared/work.md`.", "`roles/shared/work.md`, `roles/shared/more.md`.");
startSplit["roles/reviewer.md"] = startSplit["roles/reviewer.md"].replace("`roles/shared/work.md`.", "`roles/shared/work.md`, `roles/shared/more.md`.");
got = conditions(...after(startSplit));
ok(got.cut && got.failures.some(f => /the total read does not go down/.test(f)) && got.failures.some(f => /the role builder, at its start reads more/.test(f)) && said(got.failures),
  `a split that every reader opens whole reads more by its open (${OPEN} bytes), raising the sum: it fails, saying the mend`, got.failures.join("\n"));

// (a cut that leaves a kind without a file it read, which still stands)
const dropped = { ...core, "kinds/screens.md": text("# S\n\nRead when a screen changes: the kind `screen`.", "screens", 110), "tasks/new.md": text("# N\n\nRead for a polish task: the kind `polish`.", "screens", 10, 110) };
got = conditions(...after(dropped));
ok(got.failures.some(f => /the kind polish no longer reads kinds\/screens\.md.*Never needed:/.test(f)) && said(got.failures), "a kind that loses a file it read, which still stands, fails, saying the mend", got.failures.join("\n"));
got = conditions(...after(dropped), "Readings taken\n\nNever needed: `kinds/screens.md`, since a polish task changes no screen's rules.\n");
ok(!got.failures.some(f => /no longer reads/.test(f)), "a file the description says was never needed, on its line `Never needed:`, is no loss", got.failures.join("\n"));
got = conditions(...after(dropped), "Never needed: `kinds/screens.md`\n");
ok(got.failures.some(f => /the kind polish no longer reads kinds\/screens\.md/.test(f)), "a line `Never needed:` that names the file and says no why is no line", got.failures.join("\n"));

// (a cut that drops a kind's last module: the kind is still read, on both sides, and its loss is seen)
const gone = { ...core, "kinds/screens.md": text("# S\n\nRead when a screen changes: the kind `screen`.", "screens", 110), "tasks/screen-more.md": text("# M\n\nRead when a screen changes: the kind `screen`.", "screens", 10, 110) };
got = conditions(...after(gone));
ok(got.cut && got.failures.some(f => /the kind polish no longer reads kinds\/screens\.md/.test(f)), "a kind whose last module no longer names it is read all the same, and loses what it read", got.failures.join("\n"));

// (what is no cut or join: text that moves between files that both stand, a new file of new rules, a file of rules taken
// out whose text stands nowhere, and a rename)
got = conditions(...after({ ...core, "kinds/screens.md": text("# S\n\nRead when a screen changes: the kinds `screen` and `polish`.", "screens", 300) }));
ok(!got.cut && !got.failures.length, "a change that adds or takes out no file the reading script names is no cut, and holds to nothing");
got = conditions(...after({ ...core, "tasks/games.md": text("# G\n\nRead when a game's rule changes: the kind `game`.", "games", 50) }));
ok(!got.cut && !got.failures.length, "a new module of new rules is no cut, though the total read rises", got.failures.join("\n"));
const { "kinds/screens.md": _screens, ...without } = core;
got = conditions(...after(without));
ok(!got.cut, "a module taken out whose text stands nowhere is no join", got.failures.join("\n"));
ok(!unmapped(...after(without), {}).length, "a module retired with its rules needs no destination");
got = conditions(...after({ ...without, "tasks/screen.md": core["kinds/screens.md"] }));
ok(!got.cut && !got.failures.length, "a module renamed, its text as it stood, is no cut or join", got.failures.join("\n"));
// (two modules moved to other folders together, the one's text naming the other where it now stands in a quarter of
// its rules: a rename each, its paths read as the files' names; #484, point 11)
const naming = at => `# G\n\nRead when a game's rule changes: the kind \`game\`.\n\n${rules("games", 12)}\n${Array.from({ length: 4 }, (_, i) => `- A rule of games, number ${12 + i}, held to what \`${at}/screens.md\` says at some length.`).join("\n")}\n`;
const movedBase = total(memory({ ...without, "tasks/screens.md": core["kinds/screens.md"], "tasks/games.md": naming("tasks") }), given);
const movedCuts = cuts(movedBase, total(memory({ ...without, "kinds/screens.md": core["kinds/screens.md"], "kinds/game/games.md": naming("kinds") }), given, movedBase));
ok(!movedCuts.added.length && !movedCuts.gone.length, "modules moved together, the one naming the other by its new folder, are renames and no cut or join", JSON.stringify(movedCuts));
const reworded = cuts(movedBase, total(memory({ ...without, "kinds/screens.md": core["kinds/screens.md"], "kinds/game/games.md": naming("kinds").replace(/held to what/gu, "bound by what") }), given, movedBase));
ok(reworded.added.includes("kinds/game/games.md"), "but one whose sentences change beyond their paths is still a cut", JSON.stringify(reworded));
// (a module the base held that stands no more: held to an entry of the moved map whose `to` stands; #484, point 11)
const movedHead = total(memory({ ...without, "kinds/screens.md": core["kinds/screens.md"], "kinds/game/games.md": naming("kinds") }), given, movedBase);
const map = { "tasks/screens.md": { to: "kinds/screens.md" }, "tasks/games.md": { to: "kinds/game/" } };
ok(!unmapped(movedBase, movedHead, map).length, "modules moved, each with an entry of the moved map leading to a file or folder that stands, all lead somewhere");
ok(unmapped(movedBase, movedHead, { "tasks/screens.md": map["tasks/screens.md"] }).join() === "tasks/games.md", "one moved with no entry leads nowhere, and is named");
ok(unmapped(movedBase, movedHead, { ...map, "tasks/games.md": { to: "kinds/games.md" } }).join() === "tasks/games.md", "one whose entry leads to a file that does not stand leads nowhere");
ok(!unmapped(movedBase, movedBase, {}).length, "a change that takes out no module needs no entry");
got = conditions(...after({ ...without, "tasks/screens-a.md": text("# A\n\nRead when a screen changes: the kinds `screen` and `polish`.", "screens", 60), "tasks/screens-b.md": text("# B\n\nRead when a screen changes: the kinds `screen` and `polish`.", "screens", 60, 60) }));
ok(got.cut && got.failures.some(f => /does not go down/.test(f)), "a module cut in two that every reader opens both of is a cut, and fails", got.failures.join("\n"));

// (a cut whose moved text is wrapped anew is still a cut, read by its sentences)
const wrapped = { ...cut, "tasks/polish.md": `# P\n\nRead before a polish task: the kind \`polish\`.\n\n${rules("screens", 40, 60).replace(/\n- /gu, " ").replace(/, which/gu, ",\n  which")}\n` };
ok(cuts(before, total(memory(wrapped), given, before)).added.includes("tasks/polish.md"), "a cut whose moved rules are joined and wrapped anew is still a cut");
// (AGENTS.md, which every reader in the core opens at its start, is read: a rule moved out of it to a module is a cut)
const withEntry = { ...core, "AGENTS.md": text("# A", "agents", 80) }, entryBefore = total(memory(withEntry), given);
const movedOut = { ...withEntry, "AGENTS.md": text("# A", "agents", 40), "tasks/agents-more.md": text("# M\n\nRead when a screen changes: the kind `screen`.", "agents", 40, 40) };
const entryAfter = total(memory(movedOut), given, entryBefore);
ok(entryBefore.readers.get("the role builder, at its start").files.includes("AGENTS.md") && cuts(entryBefore, entryAfter).added.includes("tasks/agents-more.md") && entryAfter.sum < entryBefore.sum,
  "AGENTS.md is read by every reader, and a rule moved out of it to a module read on need is a cut that lowers the sum");

const ranked = candidates(memory(core), given);
ok(ranked.length === 1 && ranked[0][0] === "kinds/screens.md" && JSON.stringify(ranked[0][1]) === JSON.stringify(["polish", "screen"]) && ranked[0][2] === 2 * Buffer.byteLength(core["kinds/screens.md"]),
  "a file two kinds of task open is a candidate, with its kinds and what the readers read of it", JSON.stringify(ranked));

// (a project's half (#1778): the core's own folder, 60 rules of which the last 20 a project reads, sent there by a
// pointer in its start's module; the split moves those 20 to a module of tasks/, the pointer with them)
const placed = { ...core, "AGENTS.md": text("# A", "agents", 10),
  "roles/shared/work.md": text("# W\n\nRead at the start of every task. The rules of a rule: `core-changes/rules.md`.", "work", 40),
  "core-changes/rules.md": text("# R\n\nRead in the core by a builder of a rule: the kind `rule`.", "rules", 60) };
const placedBefore = total(memory(placed), given), start = placedBefore.project.readers.get("in a project, the role builder, at its start");
ok(start.files.includes("core-changes/rules.md") && !start.files.includes("AGENTS.md") && placedBefore.readers.get("the role builder, at its start").files.includes("AGENTS.md")
  && !placedBefore.project.kinds.includes("rule") && placedBefore.kinds.includes("rule") && ![...placedBefore.project.readers.keys()].some(n => / of [0-9a-f]{7}$/.test(n)),
  "a project's half reads the core's own folder where a file it reads sends it there, not the core's entry file, no kind the core's own folder alone names, and no merged pull request", JSON.stringify(start.files));
const split = to => ({ ...placed, "roles/shared/work.md": text("# W\n\nRead at the start of every task.", "work", 40),
  "core-changes/rules.md": text("# R\n\nRead in the core by a builder of a rule: the kind `rule`.", "rules", 40), [to]: text("# T\n\nRead when a rule is written: the kind `rule`.", "rules", 20, 40) });
const afterOf = texts => { const head = total(memory(texts), given, placedBefore); return [total(memory(placed), given, head), head]; };
const NEVER = "Never needed: `core-changes/rules.md`, for a project's readers, whose lines for a project moved to `tasks/rules.md`.";
got = conditions(...afterOf(split("tasks/rules.md")), NEVER);
const [splitBase, splitHead] = afterOf(split("tasks/rules.md"));
ok(got.cut && got.split && !got.failures.length && splitHead.readers.get("a builder's task of the kind rule").opens > splitBase.readers.get("a builder's task of the kind rule").opens
  && splitHead.sum + splitHead.project.sum < splitBase.sum + splitBase.project.sum && splitHead.sum > splitBase.sum,
  "a split by place, a project's lines moved out of the core's own folder, passes where the two halves' sum goes down, though the core's half and a reader of it read more", got.failures.join("\n"));
got = conditions(...afterOf(split("tasks/rules.md")));
ok(got.split && got.failures.some(f => /in a project, the role builder, at its start no longer reads core-changes\/rules\.md/.test(f)) && said(got.failures),
  "a split by place is still held to the third condition: a project's reader that loses a file it read fails, saying the mend", got.failures.join("\n"));
got = conditions(...afterOf(split("core-changes/more.md")), NEVER);
ok(got.cut && !got.split && got.failures.some(f => /a builder's task of the kind rule reads more/.test(f)),
  "a split within one place is a cut like any, held to the second condition too", got.failures.join("\n"));
// (the core's entry file stands in no place's folder: its lines moved to the core's own folder or to a shared one are a
// cut held to the second condition, never a split by place)
for (const to of ["core-changes/more.md", "tasks/more.md"]) {
  got = conditions(...afterOf({ ...placed, "AGENTS.md": text("# A", "agents", 5), [to]: text("# M\n\nRead when a rule is written: the kind `rule`.", "agents", 5, 5) }), NEVER);
  ok(placeOf("AGENTS.md") === "core" && got.cut && !got.split && got.failures.some(f => /a builder's task of the kind rule reads more/.test(f)),
    `lines of the core's entry file moved to ${to} are no split by place, and the cut is held to the second condition`, got.failures.join("\n"));
}

// (the core's own: its history gives tasks with their paths, and the script runs on its tree)
const own = tasks("HEAD", 3);
ok(own.every(t => /^[0-9a-f]{7}$/.test(t.id) && Array.isArray(t.paths)), "the core's merged pull requests read as tasks, each with the paths it changed");
// (a squash-merged pull request is one commit of one parent on the first-parent line, its subject ending (#N): a task as a
// merge commit is, and the last `n` are of both kinds, not the last `n` commits; #1928)
{
  const dir = scratchDir("read-total-squash-");
  const run = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const commit = (subject, name) => { fs.writeFileSync(path.join(dir, name), "x\n"); run("add", "-A"); run("commit", "-q", "-m", subject); return run("rev-parse", "HEAD").trim(); };
  try {
    run("init", "-q", "-b", "main");
    commit("root", "root.txt");
    const a = commit("Own work (#5)", "a.txt");
    commit("Fix (#9) properly", "plain.txt");
    commit("a commit with no number", "plain2.txt");
    run("switch", "-q", "-c", "side"); commit("side", "side.txt"); run("switch", "-q", "main");
    run("merge", "-q", "--no-ff", "side", "-m", "Merge pull request #11 from o/side");
    const m = run("rev-parse", "HEAD").trim();
    const c = commit("Another (#12)", "c.txt");
    run("switch", "-q", "-c", "other"); commit("other", "other.txt"); run("switch", "-q", "main");
    run("merge", "-q", "--no-ff", "other", "-m", "Merge branch 'other'");
    const got = tasks("HEAD", 10, dir);
    ok(got.map(t => t.id).join(" ") === [c, m, a].map(s => s.slice(0, 7)).join(" "), "squash commits and merge commits are the tasks, newest first; a commit with its number not at its end, one with none, a merge that names no pull request and the root are none", got.map(t => t.id).join(" "));
    ok(JSON.stringify(got.map(t => t.paths)) === JSON.stringify([["c.txt"], ["side.txt"], ["a.txt"]]), "each task's paths are what it changed against its first parent", JSON.stringify(got.map(t => t.paths)));
    ok(tasks("HEAD", 2, dir).map(t => t.id).join(" ") === [c, m].map(s => s.slice(0, 7)).join(" "), "the last n tasks are n pull requests, not n commits");
  } finally { removeScratch(dir); }
}
const script = fileURLToPath(new URL("../scripts/read-total.mjs", import.meta.url));
const line = spawnSync(process.execPath, [script, "--line"], { encoding: "utf8" });
ok(line.status === 0 && /^The total read: [\d.]+ KB, over each role's start, each kind of task and the last \d+ merged pull requests/.test(line.stdout), "the state report's line is printed", line.stdout + line.stderr);
const same = spawnSync(process.execPath, [script, "--compare", "HEAD"], { encoding: "utf8" });
ok(same.status === 0 && /no cut or join/.test(same.stdout), "against its own head, nothing is cut", same.stdout + same.stderr);
const bad = spawnSync(process.execPath, [script, "--sum"], { encoding: "utf8" });
const noBase = spawnSync(process.execPath, [script, "--compare", "no-such-commit-here"], { encoding: "utf8" });
ok(bad.status === 1 && mended(bad.stderr) && noBase.status === 1 && mended(noBase.stderr), "a call it does not know, and a base that is no commit, fail, saying the mend", bad.stderr + noBase.stderr);

// The core and project both read the shared module for this kind. Only the core opens the split-off file.
{
  const dir = scratchDir("read-total-margin-");
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, stdio: "ignore" });
  const write = (file, contents) => fs.writeFileSync(path.join(dir, file), contents);
  const old = "tasks/example.md", next = "core-changes/example.md";
  const heading = name => `# ${name}\n\nRead when a rule is written: the kind \`rule\`.\n\n`;
  const kept = heading("Shared") + rules("kept", 6) + "\n";
  const moved = rules("moved", 12).padEnd(OPEN + heading("Core").length, " ") + "\n";
  const compare = () => spawnSync(process.execPath, [path.join(dir, "scripts/read-total.mjs"), "--compare", "HEAD"], { cwd: dir, encoding: "utf8" });
  try {
    for (const folder of ["scripts", "tasks", "roles", "core-changes"]) fs.mkdirSync(path.join(dir, folder));
    for (const file of loadedBy("read-total.mjs")) fs.copyFileSync(path.join(path.dirname(script), file), path.join(dir, "scripts", file));
    write("roles/builder.md", core["roles/builder.md"]);
    write(old, kept + moved);
    git("init", "-q"); git("add", "-A"); git("commit", "-q", "-m", "base");
    write(old, kept);
    write(next, heading("Core") + moved);
    const lower = compare();
    ok(lower.status === 0 && /the two together ([\d.]+ KB) on the base, \1 here/.test(lower.stdout)
      && lower.stdout.includes(`bytes read -${OPEN + 1}, file opens +1, estimated bytes -1 at ${OPEN} bytes per open`)
      && lower.stdout.includes(`Break-even at ${OPEN + 1} bytes per open`),
    "a split with equal rounded totals shows the exact one-byte saving and where it reverses", lower.stdout + lower.stderr);
    write(next, heading("Core v") + moved);
    const higher = compare();
    ok(higher.status === 1 && higher.stdout.includes(`bytes read -${OPEN - 1}, file opens +1, estimated bytes +1 at ${OPEN} bytes per open`)
      && higher.stdout.includes(`Break-even at ${OPEN - 1} bytes per open`)
      && /the total read does not go down/.test(higher.stderr) && mended(higher.stderr),
    "a split one estimated byte above base shows the tradeoff and still fails with its mend", higher.stdout + higher.stderr);
  } finally { removeScratch(dir); }
}

// (in a project, whose copy of the core it stands in, it reads nothing, says so, and decides nothing)
const proj = scratchDir("read-total-"), copy = path.join(proj, "core/scripts");
fs.mkdirSync(copy, { recursive: true });
for (const f of ["read-total.mjs", "reading.mjs", "reading-pathspec.mjs", "file-size.mjs", "guards.mjs", "own-mend.mjs", "revision.mjs", "tool-hooks.mjs", "git-entry.mjs", "started.mjs", "mend.mjs", "own-read.mjs", "pull-number.mjs", "moved.mjs"]) fs.copyFileSync(fileURLToPath(new URL(`../scripts/${f}`, import.meta.url)), path.join(copy, f));
execFileSync("git", ["init", "-q"], { cwd: proj });
const inProject = spawnSync(process.execPath, [path.join(copy, "read-total.mjs"), "--compare", "HEAD"], { cwd: proj, encoding: "utf8" });
removeScratch(proj);
ok(inProject.status === 0 && /^not run: the total read reads the core's own repository alone/.test(inProject.stdout), "in a project's copy of the core it reads nothing, says so, and fails nothing", inProject.stdout + inProject.stderr);

// (the core's folder named by a short name, as a path on Windows often is, runs as the core's own, not as a copy: node's
// fs.realpathSync keeps a short name as given where git gives the long one, so a stand-in keeps a name with "~1" so, on
// every system, and the core is run through a link of that name; #2401)
{
  const short = scratchDir("read-total-short-"), alias = path.join(short, "CORE~1"), preload = path.join(short, "short-names.mjs");
  fs.writeFileSync(preload, 'import fs from "node:fs";\nconst js = fs.realpathSync;\nfs.realpathSync = Object.assign(p => (/~\\d/.test(String(p)) ? String(p) : js(p)), js);\n');
  fs.symlinkSync(path.dirname(path.dirname(script)), alias, "junction");
  const run = spawnSync(process.execPath, ["--preserve-symlinks-main", "--import", pathToFileURL(preload).href, path.join(alias, "scripts", "read-total.mjs"), "--line"], { cwd: short, encoding: "utf8" });
  removeScratch(short);
  ok(run.status === 0 && /^The total read: /.test(run.stdout), "the core named by a short name is the core's own, not a copy", run.stdout + run.stderr);
}

// (a link the system reads out of the tree, though its spelling stays inside: no file)
const folded = scratchDir("read-total-folded-");
if (linkedAway(folded, "AGENTS.md")) {
  const said = inTime(`import { tree } from ${JSON.stringify(new URL("../scripts/read-total.mjs", import.meta.url).href)};\nconsole.log(JSON.stringify(tree(null, ${JSON.stringify(folded)}).read("AGENTS.md")));`);
  ok(said?.trim() === "null", "a link the system reads out of the tree, though its spelling stays inside, is read as no file", said ?? "stopped past its time");
}

// (a floor move the owner agreed to, #2141: a merged pull request's reader reads more only by opening the agreed topic,
// the sum going down; nothing else gets that allowance)
{
  const line = i => `Line ${i} of the floor, which says what it says at some length for a reader.`;
  const body = (from, to) => Array.from({ length: to - from }, (_, i) => line(from + i)).join("\n");
  const TOPIC = "floor/topics/protected-files.md", PR = "the builder of abc1234", START_OF = "the role builder, at its start";
  const reader = (files, bytes) => ({ files, bytes, opens: files.length, cost: bytes + files.length * OPEN });
  const side = (named, readers, text, sum) => ({ named: new Set(named), read: text, readers: new Map(readers), project: { readers: new Map(), sum: 0 }, sum });
  const base = side(["floor/security.md"], [[PR, reader(["floor/security.md"], 3000)], [START_OF, reader(["floor/security.md"], 3000)]], () => body(0, 40), 4000);
  const head = (prRead, startBytes = 2000, topic = TOPIC) => side(["floor/security.md", topic], [[PR, prRead], [START_OF, reader(["floor/security.md"], startBytes)]], f => (f === "floor/security.md" ? body(0, 30) : body(30, 40)), 3000);
  const opened = reader(["floor/security.md", TOPIC], 3300);
  const rises = (got, name) => got.failures.some(f => f.includes(`${name} reads more`));
  let got = conditions(base, head(opened), "", [TOPIC]);
  ok(got.cut && !rises(got, PR), "a merged pull request's reader that reads more only by opening the agreed topic, new on the head, passes", got.failures.join("\n"));
  ok(rises(conditions(base, head(opened), "", []), PR), "the same rise fails where no agreed move names that topic");
  ok(rises(conditions(base, head(reader(["floor/security.md", TOPIC], 3300 + 5 * OPEN)), "", [TOPIC]), PR), "a rise beyond what opening the agreed topic costs fails");
  ok(rises(conditions(base, head(opened, 5000), "", [TOPIC]), START_OF), "a role's start that reads more still fails beside the agreed topic");
  ok(rises(conditions(base, head(reader(["floor/security.md", "tasks/other.md"], 3300), 2000, "tasks/other.md"), "", [TOPIC]), PR), "a rise by opening a topic no agreed move names fails");

  // (#2311: a kind of task whose case the agreed topic's opening names reads more only by opening it, by no more than
  // the topic's opening and its pointer; every role's start and every other kind then reads less, not merely no more)
  const OPENING = "# The floor, by topic: protected files\n\nRead before a task changes the floor: the kind `rule`.\n\n";
  const POINTER = `- The procedure, and who says yes: \`${TOPIC}\`.`;
  const texts = { "floor/security.md": `${body(0, 30)}\n${POINTER}\n`, [TOPIC]: `${OPENING}${body(30, 40)}\n` };
  const allowed = OPEN + Buffer.byteLength(OPENING) + Buffer.byteLength(POINTER);
  const RULE = "a builder's task of the kind rule", THEIRS = `in a project, ${RULE}`, OTHER = "a builder's task of the kind test";
  const kindBase = (readers, project = []) => ({ ...side(["floor/security.md"], readers, () => body(0, 40), 4000), project: { readers: new Map(project), sum: 2000 } });
  const kindHead = (readers, project = [], kinds = ["rule"]) => ({ ...side(["floor/security.md", TOPIC], readers, f => texts[f] ?? null, 3000), project: { readers: new Map(project), sum: 1000 }, caseOf: f => (f === TOPIC ? kinds : []) });
  const was = reader(["floor/security.md"], 3000), less = reader(["floor/security.md"], 2500), withTopic = extra => reader(["floor/security.md", TOPIC], 3000 + extra - OPEN);
  got = conditions(kindBase([[RULE, was], [OTHER, was], [START_OF, was]]), kindHead([[RULE, withTopic(allowed)], [OTHER, less], [START_OF, less]]), "", [TOPIC]);
  ok(got.cut && !got.failures.length && got.admitted.join() === RULE, "a kind of task whose case the agreed topic's opening names reads more by its opening and its pointer, every other reader reading less, and passes", got.failures.join("\n"));
  got = conditions(kindBase([], [[THEIRS, was]]), kindHead([], [[THEIRS, withTopic(allowed)]]), "", [TOPIC]);
  ok(!rises(got, THEIRS), "and so does that kind in a project's half", got.failures.join("\n"));
  ok(rises(conditions(kindBase([[RULE, was]]), kindHead([[RULE, withTopic(allowed + 1)]]), "", [TOPIC]), RULE), "a kind's rise past the topic's opening and its pointer fails");
  ok(rises(conditions(kindBase([[RULE, was]]), kindHead([[RULE, withTopic(allowed)]], [], ["test"]), "", [TOPIC]), RULE), "a kind whose case the topic's opening does not name fails, though it opens the topic");
  ok(rises(conditions(kindBase([[RULE, was]]), kindHead([[RULE, withTopic(allowed)]]), "", []), RULE), "a kind's rise fails where no agreed move names the topic");
  const same = f => f.includes("reads no less in this agreed move");
  got = conditions(kindBase([[RULE, was], [START_OF, was]]), kindHead([[RULE, withTopic(allowed)], [START_OF, was]]), "", [TOPIC]);
  ok(got.failures.some(f => same(f) && f.includes(START_OF)), "in an agreed move, a role's start that reads no more but no less fails", got.failures.join("\n"));
  got = conditions(kindBase([[RULE, was], [OTHER, was]]), kindHead([[RULE, withTopic(allowed)], [OTHER, was]]), "", [TOPIC]);
  ok(got.failures.some(f => same(f) && f.includes(OTHER)), "and so does another kind of task", got.failures.join("\n"));
  got = conditions(kindBase([[START_OF, was]]), kindHead([[START_OF, was]]), "", [TOPIC]);
  ok(!got.failures.some(same), "where no reader reads more by an agreed topic, a reader that reads as much is held to no more alone", got.failures.join("\n"));
  got = conditions(kindBase([[RULE, was], [PR, was]]), kindHead([[RULE, withTopic(allowed)], [PR, was]]), "", [TOPIC]);
  ok(!got.failures.some(same), "a merged pull request's reader that reads as much in an agreed move is held to no more alone", got.failures.join("\n"));
}

const testCosts = total(tree(), [{ id: "test", paths: ["tests/x-test.mjs"] }, { id: "fixture", paths: ["tests/fixture.mjs"] }]);
ok(testCosts.readers.get("the builder of test").files.includes("tasks/tests.md") &&
  !testCosts.readers.get("the builder of fixture").files.includes("tasks/tests.md"),
  "the measured tree's own suite charges a matching test and leaves out a fixture in the same folder (#2127)");
const fixtureTask = [{ id: "fixture", paths: ["tests/fixture.mjs"] }];
const emptyMatch = total({ ...tree(), matchTests: () => [] }, fixtureTask);
let unreadMatch = "";
try { total({ ...tree(), matchTests: () => null }, fixtureTask); } catch (error) { unreadMatch = error.message; }
ok(!emptyMatch.readers.get("the builder of fixture").files.includes("tasks/tests.md") && /configured test suite/.test(unreadMatch) && mended(unreadMatch),
  "an empty Git match measures the fixture without test readings and a failed match leaves the measurement unread", unreadMatch);
const { project: attrsProject, git: attrsGit } = scratchProject("read-total-attrs-", { copy: ["floor"], files: {
  ...core, "tasks/tests.md": "# Tests\n\nRead when a test changes: the kind `test`.\n",
  "checks/shape.json": JSON.stringify({ tests: [":(attr:unit)qa"] }), ".gitattributes": "qa/* unit\n",
} });
const attrsBase = attrsGit("rev-parse", "HEAD").trim(), attrsTask = [{ id: "attr", paths: ["qa/example.js"] }];
fs.writeFileSync(path.join(attrsProject, ".gitattributes"), "");
const usesTestRules = costs => costs.readers.get("the builder of attr").files.includes("tasks/tests.md");
let measuredAttrs = false, attrMend = "";
try { measuredAttrs = usesTestRules(total(tree(attrsBase, attrsProject), attrsTask)); } catch (error) { attrMend = error.message; }
ok((gitSupportsAttrs() ? measuredAttrs : /--attr-source/.test(attrMend) && mended(attrMend)) && !usesTestRules(total(tree(null, attrsProject), attrsTask)),
  "historical costs use the measured commit's attributes independently of the checkout's attributes", attrMend);

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on the total read`);
process.exit(failed ? 1 : 0);
