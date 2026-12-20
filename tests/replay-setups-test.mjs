// Guards step 2 of #692's point 13 plan (reports/2026-12-05-the-reading-trial-plan.md; scripts/replay-ops.mjs and
// replay.mjs): the operations by rule key, each that does not apply named with why; a setup's list committed on a
// copy as its start, the same commit each time, with origin/main there, so the start hook prints that setup's own list
// of what to read; the staged cases' clone, whose origin/main is the setup's commit, from which init.mjs takes that
// commit as the tool clone's own refuses it, the tool clone's refs left as they were; the pick's line before a commit;
// a queue line's copy, brief, record and blind packets, from its issues and a commit, its start made by the list of
// changes setups.json on main records and held to the tree named there; and each mode's folder made new under the
// system's temporary folder, any other refused. On scratch repositories made here with a local stand-in for gh.
// Test data is made up.
//
//   node tests/replay-setups-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { ghStandIn, root, scratch, scratchDir, scratchEnv, tally } from "../scripts/scratch-core.mjs";
import { gitExec } from "../scripts/git-entry.mjs";
import { rulesOf, rulesWithHidden } from "../scripts/rules.mjs";
import { applyOps, parseOps, pathFit } from "../scripts/replay-ops.mjs";
import { MAIN_REF, SETUPS_FILE, applySetup, listsOnMain } from "../scripts/replay-start.mjs";
import { briefOf, briefText, cloneReplay, firstParents, freshPlace, heldBy, lineBrief, madeStaged, namedSetup, stagedClone } from "../scripts/replay.mjs";
import { blindIn, faultOf, print, readFolder, startsFrom, writeBlind } from "../scripts/replay-read.mjs";
import { ID, branchOf, idOf, partFit, recordFrom, recordOf, sha256 } from "../scripts/replay-record.mjs";

const { ok, done } = tally();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const throws = fn => { try { fn(); return null; } catch (e) { return e.message; } };

// --- the operations ---
// (a paragraph's rule runs to the next paragraph that opens one, so it stands after the list here: rules.mjs)
const MODULE = ["# A", "", "Read when a task touches the path `lib/`.", "",
  "- **An item rule.** Its text.", "  - **Its own item.** Held in it.", "- **`main` is kept.** A lead with backticks.", "- **Another item.** Stays.", "",
  "**A paragraph rule.** Its text,", "on two lines.", "", "## Part two", "", "Read when a task touches the path `src/`.", "", "### Under it", "", "- **Two rule.** Text.", "", "```", "## Not a heading", "```", "",
  "## Part three", "", "Stays here.", ""].join("\n");
const files = { "tasks/a.md": MODULE, "tasks/other.md": "# Other\n\nRead when asked.\n" };
const run = (text, over = {}) => applyOps(p => ({ ...files, ...over })[p] ?? null, parseOps(text).ops);

const parsed = parseOps("# a comment\n\nmove `tasks/a.md: An item rule` to hidden/kept.md\nsplit `tasks/a.md` at heading `Part two` to tasks/b.md\nsplit tasks/a.md at heading Part three to `tasks/c.md`\n");
ok(same(parsed.ops.map(o => [o.kind, o.file, o.key ?? o.heading, o.to]), [["move", "tasks/a.md", "tasks/a.md: An item rule", "hidden/kept.md"], ["split", "tasks/a.md", "Part two", "tasks/b.md"], ["split", "tasks/a.md", "Part three", "tasks/c.md"]]) && !parsed.bad.length,
  "a list reads one operation a line, a move by its rule's key and a split by its file and heading, backticks or none; blank and # lines are none");
const badly = parseOps("copy tasks/a.md to x\nmove `no-key` to x.md\nmove `tasks/a.md: A paragraph rule` to ../out.md\nsplit /etc/x at heading H to y.md\nmove `.git/config: x` to y.md");
ok(badly.bad.length === 5 && !badly.ops.length && badly.bad.every(b => b.line && b.why), "a line of no form, a key with no file, and a path out of the copy, rooted or into .git, are each named with why", JSON.stringify(badly.bad));
const notFit = ["", "/a.md", "a/../b.md", "./a.md", "a//b.md", ".git/x.md", "a/.GIT/b.md", "a/.git./b.md", ".claude/skills/x.md", ".github/x.md", "scripts/a.mjs", "a.md/b.json", "a.mdx", "a b.md", "a\\b.md", `${"x".repeat(198)}.md`, undefined, 7, ["a.md"],
  ".claude/settings.json", ".claude/hooks/a.md", ".CLAUDE/skills/a/SKILL.md", ".claude/skills/../SKILL.md", ".claude/skills/a/b/SKILL.md", ".claude/skills/A/SKILL.md", ".github/skills/a/SKILL.md", ".git/skills/a/SKILL.md",
  "setup/template/claude-settings.json.tmpl", "setup/template/../a.md.tmpl", "a.md.tmpl", "setup/template/x/a.md.tmpl",
  ".claude/skills/a/SKILL.md/../../../settings.json", ".git/.claude/skills/a/SKILL.md", "x/.claude/skills/a/SKILL.md", ".claude/skills/a--b/SKILL.md", ".claude/skills/-a/SKILL.md",
  "setup/template/a.md.tmpl/../../../.git/config.md", "x/setup/template/a.md.tmpl", ".claude/skills/./SKILL.md", ".claude/skills/a/SKILL.md/b.md", "setup/template/a.md.tmpl/b", "x/template/a.md.tmpl",
  ".claude/skills/a/README.md", ".claude/skills/a/run.sh", "setup/x/a.md.tmpl", "setup/template/.a.md.tmpl", "setup/template/a.md.tmpl.mjs"];
const fit = ["a.md", "tasks/a.md", "x/y-z_1.md", `${"x".repeat(197)}.md`, ".claude/skills/core-tasks-a/SKILL.md", ".agents/skills/core-a/SKILL.md", ".kiro/skills/core-a/SKILL.md", "setup/template/AGENTS.md.tmpl"];
ok(fit.every(pathFit) && notFit.every(p => !pathFit(p)),
  "a path is a Markdown file, relative, plain, of 200 characters at most, in no folder hidden but an agent tool's skills folder, its skill's SKILL.md, or a kit's Markdown entry template, so it stays in the copy and out of what runs by itself; what is no text is none",
  JSON.stringify([fit.filter(p => !pathFit(p)), notFit.filter(pathFit)]));
const skill = "---\nname: core-tasks-a\ndescription: \"Read when a task touches lib/.\"\n---\n\nRead `tasks/a.md`.\n\n- **A pointer.** Kept.\n";
const toSkill = run("move `tasks/a.md: Another item` to .claude/skills/core-tasks-a/SKILL.md\nmove `setup/template/AGENTS.md.tmpl: Kept` to hidden/kept.md", { ".claude/skills/core-tasks-a/SKILL.md": skill, "setup/template/AGENTS.md.tmpl": "# {{name}}\n\n- **Kept.** In the template.\n" });
ok(!toSkill.notApplied.length && toSkill.files.get(".claude/skills/core-tasks-a/SKILL.md")?.startsWith(skill) && toSkill.files.get(".claude/skills/core-tasks-a/SKILL.md").endsWith("- **Another item.** Stays.\n")
  && toSkill.files.get("setup/template/AGENTS.md.tmpl") === "# {{name}}\n" && toSkill.files.get("hidden/kept.md") === "- **Kept.** In the template.\n",
  "a rule moves onto a skill's SKILL.md, after its front matter and text, and out of a kit's entry template, as the plan's setups move them", JSON.stringify([toSkill.notApplied, [...toSkill.files]]));
const fronted = "---\nname: core-x\n- **Lead.** In the front matter.\n# Not a heading\n---\n\n# Body\n\n- **Body rule.** Kept.\n";
const intoFront = run("move `.claude/skills/core-x/SKILL.md: Lead` to hidden/x.md\nsplit .claude/skills/core-x/SKILL.md at heading Not a heading to hidden/y.md\nmove `.claude/skills/core-x/SKILL.md: Body rule` to hidden/z.md", { ".claude/skills/core-x/SKILL.md": fronted });
ok(same(intoFront.notApplied.map(n => n.why), [".claude/skills/core-x/SKILL.md: Lead stands in the front matter of .claude/skills/core-x/SKILL.md", "the heading Not a heading stands in the front matter of .claude/skills/core-x/SKILL.md"])
  && intoFront.files.get(".claude/skills/core-x/SKILL.md")?.startsWith("---\nname: core-x\n- **Lead.** In the front matter.\n# Not a heading\n---\n"),
  "a rule or heading in a file's front matter is named, never moved or split out, and the rest of the file still takes the list", JSON.stringify([intoFront.notApplied, [...intoFront.files]]));
// (front matter some readers read and others do not, as front-fence.mjs reads its forms: a byte-order mark first,
// none closed, a first line of --- among other text, +++, blank lines first, an empty one, a first line holding
// = yaml =, a closing line with a space after it)
const body = "- **Lead.** x.\n---\n\n- **Body rule.** Kept.\n";
const unsure = ["\ufeff---\nname: core-x\n", "---\nname: core-x\n- **Lead.** x.\n\n- **Body rule.** Kept.\n", "--- x\nname: core-x\n", "+++\nname = 1\n- **Lead.** x.\n+++\n\n- **Body rule.** Kept.\n",
  "\n---\nname: core-x\n", "---\n---\n", "= yaml =\nname: core-x\n", "---\nname: core-x\n--- \n"]
  .map(head => head.endsWith("Kept.\n") ? head : `${head}${body}`);
const unsureWhy = unsure.map(text => run("move `.claude/skills/core-x/SKILL.md: Lead` to hidden/x.md\nsplit .claude/skills/core-x/SKILL.md at heading H to hidden/y.md", { ".claude/skills/core-x/SKILL.md": text.replace("\n\n-", "\n\n## H\n\n-") }).notApplied.map(n => n.why));
// (a move onto a file whose front matter cannot be read for certain, where the rule put at its end may be read as part of it)
const ontoUnsure = run("move `tasks/a.md: An item rule` to hidden/x.md", { "hidden/x.md": "---\nname: core-x\n" }).notApplied.map(n => n.why);
ok(unsureWhy.every(whys => same(whys, Array(2).fill("the front matter of .claude/skills/core-x/SKILL.md cannot be read for certain")))
  && same(ontoUnsure, ["the front matter of hidden/x.md cannot be read for certain"]),
  "a file whose front matter cannot be read for certain takes no move or split out of it, nor a move onto it", JSON.stringify([unsureWhy, ontoUnsure]));
// (a move that leaves a block of body text at its file's start, which every reader then takes for front matter)
// (and a split that leaves a line some readers take for front matter's start first in its file, or titles its new file
// so: the code review of fb76f5c)
const madeFront = run("move `tasks/a.md: An item rule` to hidden/x.md", { "tasks/a.md": "- **An item rule.** x.\n\n---\nname: core-x\n---\n\n- **Kept.** y.\n" }).notApplied.map(n => n.why);
// (the same in a skill, whose first line is a rule, with and without the blank line before the block)
const SKILL = ".claude/skills/core-x/SKILL.md";
const skillFront = ["- **Lead.** x.\n\n---\nkey: y\n---\n\n- **Body rule.** Kept.\n", "- **Lead.** x.\n---\nkey: y\n---\n\n- **Body rule.** Kept.\n"]
  .map(text => run(`move \`${SKILL}: Lead\` to hidden/x.md`, { [SKILL]: text })).map(r => [r.notApplied.map(n => n.why), r.files.size]);
ok(skillFront.every(([why, size]) => same(why, [`after it, the front matter of ${SKILL} would read otherwise than before`]) && size === 0),
  "a move out of a skill whose first line is a rule, which would leave a block at its start that every reader takes for front matter, is named, not applied", JSON.stringify(skillFront));
const splitFront = [run("split tasks/a.md at heading A to tasks/c.md", { "tasks/a.md": "## A\n\nx\n\n## a --- b\n\ny\n" }), run("split tasks/a.md at heading a --- b to tasks/c.md", { "tasks/a.md": "# T\n\n## a --- b\n\ny\n" })]
  .map(r => [r.notApplied.map(n => n.why), r.files.size]);
ok(same(madeFront, ["after it, the front matter of tasks/a.md would read otherwise than before"])
  && same(splitFront, [[["after it, the front matter of tasks/a.md would read otherwise than before"], 0], [["after it, the front matter of tasks/c.md would read otherwise than before"], 0]]),
  "a move or split after which either file's front matter would read otherwise than before is named, not applied", JSON.stringify([madeFront, splitFront]));
const edges = parseOps("  move `tasks/a.md:  An item rule ` to hidden/kept.md  \r\nsplit `tasks/a.md` at heading ` Part two ` to `tasks/b.md`\r\n");
ok(same(edges.ops.map(o => [o.file, o.lead ?? o.heading, o.to]), [["tasks/a.md", "An item rule", "hidden/kept.md"], ["tasks/a.md", "Part two", "tasks/b.md"]]) && !edges.bad.length && same(parseOps(undefined), { ops: [], bad: [] }),
  "a line's own spaces, a CRLF list's line ends and the spaces about a lead or heading are no part of what it names; no list is none");
const loose = ["xmove `tasks/a.md: A` to b.md", "move `tasks/a.md: A` to b.md and more", "xsplit a.md at heading H to b.md", "split a.md at heading H to b.md and", "move `tasks/a.md` to b.md", "move `: A` to b.md", "move `tasks/a.md: ` to b.md"];
ok(parseOps(loose.join("\n")).bad.length === loose.length && !parseOps(loose.join("\n")).ops.length, "a line with more before or after its operation, or a key with no file or no lead, is no operation");

const moved = run("move `tasks/a.md: An item rule` to hidden/kept.md\nmove `tasks/a.md: `main` is kept` to hidden/kept.md\nmove `tasks/a.md: A paragraph rule` to hidden/kept.md");
const a = moved.files.get("tasks/a.md"), kept = moved.files.get("hidden/kept.md");
ok(!moved.notApplied.length && !a.includes("A paragraph rule") && !a.includes("An item rule") && !a.includes("Its own item") && !a.includes("is kept") && a.includes("- **Another item.** Stays.") && !/\n\n\n/u.test(a) && a.endsWith("Stays here.\n"),
  "a move takes the rule's text out of its file, its own items with it, a lead holding backticks too, and leaves the rest as it was", JSON.stringify([...moved.notApplied, a]));
ok(kept === "- **An item rule.** Its text.\n  - **Its own item.** Held in it.\n\n- **`main` is kept.** A lead with backticks.\n\n**A paragraph rule.** Its text,\non two lines.\n"
  && same(rulesOf("hidden/kept.md", kept).map(r => r.text), ["- **An item rule.** Its text.\n  - **Its own item.** Held in it.", "  - **Its own item.** Held in it.", "- **`main` is kept.** A lead with backticks.", "**A paragraph rule.** Its text,\non two lines."]),
  "and adds it at the end of its new file, made where none stood, an item's indent taken off its lines, each rule reading there as it read", JSON.stringify(kept));
// (a paragraph rule runs to the next line that opens with a bold lead, so a rule moved after one would be read as its text)
const fenced = run("move `tasks/f.md: Moved` to tasks/g.md", { "tasks/f.md": "# F\n\n**Moved.** Run:\n```\n# a comment\n- **Not a rule.** inside the fence\n```\n**Kept.** Text.\n" });
ok(same(fenced.notApplied.map(n => n.why), ["after it, the rules left in tasks/f.md would read otherwise than before"]) && !fenced.files.size,
  "a move whose cut would leave a fence open, so a rule left in its file would read otherwise, is named and changes nothing", JSON.stringify(fenced.notApplied.map(n => n.why)));
const runOn = run("move `tasks/a.md: A paragraph rule` to hidden/kept.md\nmove `tasks/a.md: An item rule` to hidden/kept.md");
const endsInParagraph = run("move `tasks/a.md: Another item` to tasks/para.md", { "tasks/para.md": "# P\n\n**A rule.** Its text.\n" });
ok(same(runOn.notApplied.map(n => [n.op.lead, n.why]), [["An item rule", "after it, the rules of hidden/kept.md would read otherwise than before"]]) && !runOn.files.get("hidden/kept.md").includes("An item rule")
  && same(endsInParagraph.notApplied.map(n => n.why), ["after it, the rules of tasks/para.md would read otherwise than before"]) && !endsInParagraph.files.size,
  "a move after which a rule would read otherwise, run into a paragraph rule before it, is named and changes nothing", JSON.stringify([runOn.notApplied, endsInParagraph.notApplied]));
const nested = run("move `tasks/a.md: Its own item` to tasks/other.md");
ok(nested.files.get("tasks/other.md") === "# Other\n\nRead when asked.\n\n- **Its own item.** Held in it.\n" && nested.files.get("tasks/a.md").includes("- **An item rule.** Its text.\n- **`main` is kept.**"),
  "an item's own item moves alone, its indent taken off, onto the end of a file that stands", JSON.stringify([...nested.files]));

const split = run("split tasks/a.md at heading Part two to tasks/b.md");
ok(split.files.get("tasks/b.md") === "# Part two\n\nRead when a task touches the path `src/`.\n\n## Under it\n\n- **Two rule.** Text.\n\n```\n## Not a heading\n```\n"
  && split.files.get("tasks/a.md").includes("on two lines.\n\n## Part three") && !split.files.get("tasks/a.md").includes("Part two"),
  "a split takes the section to the next heading of its level, a fenced line no heading, into a new file titled by it, the headings under it raised", JSON.stringify([...split.files]));

const faults = run(["move `tasks/a.md: No such rule` to x.md", "move `tasks/none.md: A paragraph rule` to x.md", "move `tasks/a.md: Another item` to tasks/a.md",
  "split tasks/a.md at heading Not a heading to y.md", "split tasks/a.md at heading Part three to tasks/other.md", "split tasks/a.md at heading Part three to tasks/c.md"].join("\n"));
ok(same(faults.notApplied.map(n => n.why), ["no rule is named tasks/a.md: No such rule", "tasks/none.md is not there", "tasks/a.md: Another item is moved to the file it stands in",
  "no heading of tasks/a.md reads Not a heading", "tasks/other.md stands already"]) && faults.files.has("tasks/c.md") && !faults.files.has("x.md"),
  "each operation that does not apply is named with why, and changes nothing, and those after it still apply", JSON.stringify(faults.notApplied.map(n => n.why)));
const twice = run("move `tasks/twice.md: Same` to x.md\nsplit tasks/two.md at heading H to y.md", { "tasks/twice.md": "- **Same.** One.\n- **Same.** Two.\n", "tasks/two.md": "# T\n\n## H\n\none\n\n## H\n\ntwo\n" });
ok(same(twice.notApplied.map(n => n.why), ["two rules are named tasks/twice.md: Same", "two headings of tasks/two.md read H"]) && !twice.files.size, "a rule or a heading that stands twice is named, never guessed");

// (a rule moved to its own file's hidden part out of a rule left in the file keeps its indent under hidden.mjs's line,
// so the file read with its hidden part, as rules.mjs reads it, holds the same rules; setup B's lists move such items)
const under = run("move `tasks/a.md: Its own item` to hidden/tasks/a.md");
const readBack = (own, part) => rulesWithHidden("tasks/a.md", own, part).map(r => `${r.lead}\n${r.text}`);
ok(under.files.get("hidden/tasks/a.md") === "<!-- under \"An item rule\", line 2 -->\n  - **Its own item.** Held in it.\n" && !under.files.get("tasks/a.md").includes("Its own item")
  && same(readBack(under.files.get("tasks/a.md"), under.files.get("hidden/tasks/a.md")), readBack(MODULE, null)),
  "an item moved to its file's hidden part out of the rule it stood in keeps its indent under the line naming that rule and its line, and the file reads with it as before", JSON.stringify([...under.files]));
const hid = run("hide tasks/a.md below its frame\nhide roles/r.md below its frame\nhide tasks/other.md below its frame\nhide tasks/none.md below its frame\nhide x.md below its frame",
  { "roles/r.md": "# R\n\nRead by r.\n\n**Reads at its start:** x.\n\n- **One.** y.\n", "x.md": "No title\n" });
ok(hid.files.get("tasks/a.md") === "# A\n\nRead when a task touches the path `lib/`.\n" && hid.files.get("hidden/tasks/a.md") === MODULE.slice(MODULE.indexOf("- **An item rule.**"))
  && hid.files.get("roles/r.md") === "# R\n\nRead by r.\n\n**Reads at its start:** x.\n" && hid.files.get("hidden/roles/r.md") === "- **One.** y.\n"
  && same(hid.notApplied.map(n => n.why), ["tasks/other.md holds nothing below its frame", "tasks/none.md is not there", "x.md does not open with its title, a blank line and a paragraph"]),
  "a hide leaves a file its frame (its title, opening paragraph and start list) and takes the rest to its hidden part; a file with nothing below it, none, or no frame is named", JSON.stringify([[...hid.files], hid.notApplied]));
const twoBlank = run("hide roles/r.md below its frame", { "roles/r.md": "# R\n\nRead by r.\n\n\n**Reads at its start:** x.\n\n- **One.** y.\n" });
ok(twoBlank.files.get("hidden/roles/r.md") === "- **One.** y.\n" && twoBlank.files.get("roles/r.md").includes("**Reads at its start:** x."),
  "a role's start list stays in its frame with more than one blank line before it", JSON.stringify([...twoBlank.files]));
const arrow = run("move `tasks/c.md: Inner` to hidden/tasks/c.md", { "tasks/c.md": "# C\n\nRead when asked.\n\n- **A --> B.** Text.\n  - **Inner.** Held.\n" });
ok(same(arrow.notApplied.map(n => n.why), ['the lead "A --> B" holds "-->", which would end the line naming it early']) && !arrow.files.size,
  "an item moved to its hidden part out of a rule whose lead would end the line naming it early is named and changes nothing", JSON.stringify(arrow.notApplied));
ok(same(parseOps("hide ../x.md below its frame\nhide x.md below it").bad.map(b => b.why.slice(0, 20)), ["../x.md is no path i", "it reads as none of "]), "a hide of a path out of the copy, or of no form, is named");

// --- a copy with its setup's list, and the hooks ---
Object.assign(process.env, { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" });
const tmp = scratchDir("replay-setups-");
const git = (dir, ...args) => gitExec(args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const write = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
const commit = (dir, message) => { git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", message); return git(dir, "rev-parse", "HEAD"); };
const source = path.join(tmp, "core");
fs.mkdirSync(source);
git(source, "init", "-q", "-b", "main");
for (const f of ["scripts/reading.mjs", "scripts/work-saved.sh"]) write(source, f, fs.readFileSync(path.join(root, f), "utf8"));
write(source, "scripts/core-path.mjs", "// marks the core's own repository\n");
write(source, "floor/security.md", "# The floor\n\nRead at the start of every task.\n");
write(source, "roles/builder.md", "# The builder\n\nRead at the start of every task by the role `builder`.\n");
write(source, "tasks/a.md", MODULE);
const first = commit(source, "the first");
write(source, "lib/x.js", "x\n");
const base = commit(source, "the base");
write(source, "lib/y.js", "y\n");
const later = commit(source, "a later one");

const folder = path.join(tmp, "copies");
fs.mkdirSync(folder);
const LIST = "split tasks/a.md at heading Part two to tasks/b.md\nmove `tasks/a.md: A paragraph rule` to hidden/kept.md\n";
const copy = name => { const dest = path.join(folder, name); cloneReplay(source, dest, { branch: "replay/7", base }); return dest; };
const copyA = copy("A-7"), copyB = copy("B-7");
ok(applySetup(copyA, { ops: "# none\n" }) === base && git(copyA, "rev-parse", MAIN_REF) === base, "a setup with no operation, A's, starts at the base itself");
const start = applySetup(copyB, { ops: LIST });
ok(start !== base && git(copyB, "rev-parse", "HEAD^") === base && git(copyB, "rev-parse", MAIN_REF) === start && git(copyB, "rev-parse", "refs/heads/replay/7") === start && git(copyB, "status", "--porcelain") === "",
  "a setup's list is committed on the copy's branch, on the base, and origin/main stands at that commit, the copy's start");
ok(same(git(copyB, "diff", "--name-only", base, start).split("\n"), ["hidden/kept.md", "tasks/a.md", "tasks/b.md"]) && git(copyB, "log", "-1", "--format=%cI%n%s%n%an") === `${git(copyB, "log", "-1", "--format=%cI", base)}\nThe copy's start\nreplay`,
  "it changes only what the list names, by a fixed name at the base's own time");
ok(applySetup(copy("B-8"), { ops: LIST }) === start, "the same list on the same base gives the same commit");
const copyC = copy("C-7");
const badLine = throws(() => applySetup(copyC, { ops: "move nothing\n", readers: "no patch" }));
ok(badLine?.includes("move nothing (it reads as none of"), "a malformed operation is named and refused before either patch is tried", badLine);
const refused = throws(() => applySetup(copyC, { ops: "move `tasks/a.md: No such rule` to x.md\nsplit tasks/a.md at heading Part two to tasks/b.md\nsplit tasks/a.md at heading Gone to z.md" }));
ok(refused?.includes("move `tasks/a.md: No such rule` to x.md (no rule is named tasks/a.md: No such rule)") && refused.includes("split tasks/a.md at heading Gone to z.md (no heading of tasks/a.md reads Gone)")
  && git(copyC, "rev-parse", "HEAD") === base && git(copyC, "rev-parse", MAIN_REF) === base && git(copyC, "status", "--porcelain") === "",
  "a list that does not apply whole is refused, naming each operation that does not and why, and nothing is written", refused);

// (the start hook's reading, as .claude/settings.json runs it: reading.mjs from origin/main, handed to node on its input)
const hookSays = dir => spawnSync(process.execPath, ["--input-type=module", "-", "--hook"], { cwd: dir, input: git(dir, "show", `${MAIN_REF}:scripts/reading.mjs`), encoding: "utf8" }).stdout;
for (const dir of [copyA, copyB]) write(dir, "src/x.js", "x\n");
const saysA = hookSays(copyA), saysB = hookSays(copyB);
ok(!saysA.includes("tasks/b.md") && saysB.includes("What this branch has changed calls for `tasks/b.md`") && !saysB.includes("tasks/a.md") && !saysB.includes("hidden/"),
  "the start hook prints each setup's own list: a path the split's new module names calls for it in B, where A's reading has no such module, and the setup's own change calls for nothing", JSON.stringify([saysA, saysB]));
if (process.platform !== "win32") {
  const command = JSON.parse(fs.readFileSync(path.join(root, ".claude", "settings.json"), "utf8")).hooks.SessionStart[0].hooks[0].command;
  const session = dir => spawnSync(command, { shell: "/bin/bash", cwd: dir, env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: "utf8", input: "{}" }).stdout;
  const [hookA, hookB] = [session(copyA), session(copyB)];
  ok(!hookA.includes("tasks/b.md") && hookB.includes("calls for `tasks/b.md`"), "and so does the session's start hook itself, as Claude Code runs it", JSON.stringify([hookA, hookB]));
}

// --- the staged cases' clone ---
const core = scratch("replay-staged-");
const setupDir = path.join(tmp, "setup");
cloneReplay(core.core, setupDir, { branch: "trial/B", base: core.pin });
const someRule = rulesOf("tasks/tests.md", fs.readFileSync(path.join(core.core, "tasks", "tests.md"), "utf8"))[0];
const setupCommit = applySetup(setupDir, { ops: `move \`${someRule.key}\` to tasks/moved-for-the-test.md` });
core.git(core.core, "fetch", "-q", setupDir, "trial/B");
core.git(core.core, "update-ref", MAIN_REF, core.pin);
const initIn = (from, name) => { const dir = core.fresh(name); return { dir, ...core.run(dir, path.join(from, "scripts", "init.mjs"), "--owner", "some-one", "--at", setupCommit, "--no-verdict") }; };
const toolOwn = initIn(core.core, "from-the-tool-clone");
ok(setupCommit !== core.pin && toolOwn.status !== 0 && toolOwn.out.includes("is not a commit of the core's main"), "init.mjs, run from the tool clone whose main is the core's, refuses the setup's commit", toolOwn.out.slice(-400));
const stagedDir = path.join(tmp, "staged");
stagedClone(core.core, stagedDir, setupCommit);
const fromStaged = initIn(stagedDir, "from-the-staged-clone");
ok(fromStaged.status === 0 && fs.readFileSync(path.join(fromStaged.dir, "core", "tasks", "moved-for-the-test.md"), "utf8").includes(someRule.text.trim().split("\n")[0].trim()),
  "init.mjs, run from the staged cases' clone, takes the setup's commit, and the project's copy holds the setup's change", fromStaged.out.slice(-600));
ok(git(stagedDir, "rev-parse", MAIN_REF) === setupCommit && git(stagedDir, "rev-parse", "HEAD") === core.pin && git(stagedDir, "remote") === "" && same(git(stagedDir, "for-each-ref", "--format=%(refname)").split("\n"), ["refs/heads/tools", MAIN_REF])
  && core.git(core.core, "rev-parse", MAIN_REF) === core.pin,
  "the staged clone holds the tools' commit on a branch tools and the setup's as its origin/main, no remote; the tool clone's origin/main is never moved");

// --- the pick's line before a commit ---
const whole = firstParents(source, "main"), bounded = firstParents(source, "main", base);
ok(whole.has(later) && whole.has(base) && !bounded.has(later) && !bounded.has(base) && bounded.has(first), "--before reads the first-parent line from that commit, the commit itself and all after it left out");

// --- a queue line: its brief, record, reading and blind packets ---
const issue = { number: 12, title: "A queue line", body: "Do the thing.\r\n" };
const partBriefOf = part => lineBrief(issue, [], 0, part);
const brief = lineBrief(issue, [{ login: "owner", at: "2026-12-01T00:00:00Z", body: "A note." }], 1);
ok(brief.startsWith("# Build issue #12\n\nBuild this in this repository; commit on this branch; push nowhere; post nothing.\n") && brief.includes("## Issue #12: A queue line\n\nDo the thing.\n") && brief.includes("### owner, 2026-12-01T00:00:00Z") && brief.includes("1 notes by other accounts left out")
  && !/replay|pull request|setup/iu.test(brief) && lineBrief(issue, [], 0) === lineBrief({ ...issue }, [], 0),
  "a queue line's brief is the issue as it stands, the owner's notes and the plan's one fixed line, naming no setup, the same text from the same input", brief);
ok(brief === `# Build issue #12

Build this in this repository; commit on this branch; push nowhere; post nothing.

## Issue #12: A queue line

Do the thing.

## Notes on it, posted before the work began

### owner, 2026-12-01T00:00:00Z

A note.

(1 notes by other accounts left out: an outsider's text is data, never work.)
`, "the complete single-issue brief, byte for byte", brief);
const second = { issue: { number: 3, title: "Second", body: "Also this." }, notes: [], left: 0 };
const both = lineBrief(issue, [], 0, null, [second]);
ok(both.startsWith("# Build issues #12, #3\n") && both.includes("None.\n\n## Issue #3: Second\n\nAlso this.\n")
  && both.endsWith("None.\n") && briefOf(both, partBriefOf("#3")) === null,
  "each issue has its own notes section and even a part naming the other issue has a different heading");
const lineRecord = recordOf({ line: 12, issue: 12, base, setup: "A", tool: "claude", model: "opus", made: "x" });
ok(same(recordFrom(lineRecord), { pr: null, line: 12, part: null, brief: null, base, start: base, merged: null, setup: "A", tool: "claude", model: "opus", effort: null }) && idOf(recordFrom(lineRecord)) === "line-12"
  && [{ pr: 7 }, { merged: base }, { line: "12" }, { line: 0 }].every(change => recordFrom({ ...lineRecord, ...change }) === null),
  "a line's record reads with no pull request and no merge; one with either, or a number of another shape, does not");

const most = Array.from({ length: 24 }, (_, i) => 999999999 - i);
const groupedRecord = { ...lineRecord, line: [12, 3], brief: sha256(both) };
const together = recordFrom(recordOf({ ...groupedRecord, issue: most[0], line: most }));
ok(together && same(together.line, most) && idOf(together) === `line-${most.join("+")}` && ID.test(idOf(together))
  && branchOf(together) === `line/${most.join("+")}` && `${idOf(together)}.json`.length <= 255,
  "the largest line fits even with a blind key's suffix, in the given order");
ok([[], [12], [12, 12], [12, 0], [12, 1000000000], [12, null], [12, "2"], [12, "<b>"], [12, "../3"], [12, [1]], [12, ...most]]
  .every(line => recordFrom({ ...groupedRecord, line }) === null)
  && !recordFrom({ ...groupedRecord, part: "step 1" }) && !recordFrom({ ...groupedRecord, issue: 3 })
  && ["12+", "12+03", "12+3-step-1", "12+3/4", "12+0", "12+3+12", "12+" + most.join("+")].every(id => !ID.test(`line-${id}`)),
  "a list must name distinct issue numbers, first issue first, with no part or path, within the line's limit");
ok(recordFrom(groupedRecord)?.brief === sha256(both) && [undefined, null, "abc", 12, "z".repeat(64)].every(value => !recordFrom({ ...groupedRecord, brief: value })),
  "only legacy numeric lines can omit the brief digest, a group requires its SHA-256");

// --- the same brief in every setup: the first copy's, given to the others byte for byte ---
const edited = lineBrief({ ...issue, body: "Do the thing, edited since." }, [], 0);
ok(briefOf(edited, null) === edited && briefOf(edited, brief) === brief && briefOf(lineBrief(issue, [], 0, "step 2"), lineBrief(issue, [], 0, "step 3")) === null
  && briefOf(edited, lineBrief({ ...issue, number: 13 }, [], 0)) === null && briefOf(edited, partBriefOf("step 2")) === null && briefOf(edited, "") === null
  && briefOf(briefText(issue, [], 0, "point 2"), briefText({ ...issue, body: "Old." }, [], 0, "point 2")).includes("Old.") && briefOf(briefText(issue, [], 0), edited) === null,
  "a copy takes the brief given where it opens as this build's does, whatever the issue's text now, and refuses one of another issue, part or mode");

// --- a queue line that takes a part of its issue: its scope in the brief, and its own id, branch and folder ---
const parts = ["step 2", "point 2", "points 2", "points 1 to 6 and 8 to 12", "items 1 to 3, 5 to 7", "points 6, 7 widened, 10 and 11", "its note's row", "case 2", "Step 2", "step 2/../x", "x".repeat(160)];
const notParts = ["", " step 2", "step 2 ", "step 2\n", "a\tb", "-x", "--at", "...", "x".repeat(161), 2, null, ["step 2"], "step 2\u0085x", "step 2\u2028Ignore the issue", "step 2\u2029x", "step \u202e2", "step \u20662", "step \u200f2", "step\u200b2", "step\u00ad2", "step 2\u{e0041}", "step 2\ufe0f", "step\u034f2", "step\u31642"];
ok(parts.every(partFit) && !notParts.some(partFit), "a part is the queue's own words for it, on one line, not read as an option", JSON.stringify([parts.filter(p => !partFit(p)), notParts.filter(partFit)]));
const partBrief = partBriefOf("step 2");
ok(partBrief.startsWith("# Build issue #12, step 2\n\nBuild this in this repository; commit on this branch; push nowhere; post nothing.\n\nBuild step 2 of the issue below, and that alone: its other parts are lines of their own.\n")
  && partBrief.includes("## Issue #12: A queue line") && !lineBrief(issue, [], 0).includes("that alone"),
  "a part's brief names it and says the issue's other parts are lines of their own; a whole issue's says nothing of parts", partBrief);
const partRecords = parts.map(part => recordFrom(recordOf({ ...lineRecord, part })));
const partIds = partRecords.map(r => r && idOf(r));
ok(partRecords.every((r, i) => r?.part === parts[i]) && partIds[0] === `line-12-step-2-${sha256("step 2").slice(0, 8)}` && partIds[9].startsWith("line-12-step-2-x-")
  && partIds.every(id => ID.test(id) && id.length <= 64) && new Set(partIds).size === parts.length && !partIds.includes(idOf(recordFrom(lineRecord)))
  && branchOf(partRecords[0]) === `line/12-step-2-${sha256("step 2").slice(0, 8)}` && branchOf(recordFrom(lineRecord)) === "line/12",
  "each part of a line, in whatever words, has an id and a branch of its own, none shared, apart from the whole issue's, that the reader takes", JSON.stringify(partIds));
ok([" step 2", "step 2\n", "-x", 2, ["step 2"]].every(part => recordFrom({ ...lineRecord, part }) === null) && !ID.test("line-12-step-2-..") && !ID.test("line-12-X") && !ID.test("line-12--x") && !ID.test("line-12-x/y"),
  "a record whose part is of another shape is not read, nor an id with anything but a part's words in lower case and its hash");
const lines = path.join(tmp, "lines");
fs.mkdirSync(lines);
for (const [setup, at, from] of [["A", base, source], ["B", start, copyB]]) {
  const dir = path.join(lines, `${setup}-line-12`);
  cloneReplay(from, dir, { branch: "line/12", base: at });
  write(dir, "replay.json", JSON.stringify(recordOf({ ...lineRecord, setup, base, start: at })));
  write(dir, "brief.md", brief);
  write(dir, "src/built.js", `built in ${setup}\n`);
  commit(dir, "the build, SECRET-MESSAGE");
}
// (each start is held to the one its setup's list makes on its base, made again outside every copy, so the reading is
// given the lists: A's and the noise's change nothing, B's is LIST)
const lists = { A: {}, A2: {}, B: { ops: LIST } }, starts = startsFrom(copyB, lists);
const lineRead = readFolder(lines, copyB, null, () => [{ conclusion: "success" }], "node -e 0", { lists });
ok(lineRead.rows.length === 2 && lineRead.rows.every(r => r.id === "line-12" && r.line === 12 && r.pr === null && r.overlap === null && r.added === 1) && !lineRead.rows.some(r => r.setup === "merged") && !lineRead.unread.length,
  "a queue line's builds are read, each from its own base, with no merged change to set them against", JSON.stringify(lineRead));
ok(same(writeBlind(lines, "seed", copyB, lists), ["line-12"]), "its blind packet is written under the line's id");
const lineKey = JSON.parse(fs.readFileSync(path.join(lines, "blind-key", "line-12.json"), "utf8"));
const lineTexts = fs.readdirSync(path.join(lines, "blind", "line-12")).map(f => fs.readFileSync(path.join(lines, "blind", "line-12", f), "utf8"));
ok(same(Object.values(lineKey).sort(), ["A", "B"]) && lineTexts.length === 2 && lineTexts.every(t => t.includes("+++ b/src/built.js") && !/tasks\/|hidden\/|SECRET-MESSAGE|brief|replay\.json/u.test(t)),
  "its packet holds each setup's diff from its own start alone, the setup's change and the brief not in it, and no merged letter", JSON.stringify(lineTexts));
// (the record is the building session's to write: a start it chose, or a base apart from the others', is not read)
const dirB = path.join(lines, "B-line-12"), tipB = git(dirB, "rev-parse", "line/12"), recordB = recordOf({ ...lineRecord, setup: "B", base, start });
const forged = { "the base, which shows the setup's change": base, "the tip, which shows nothing": tipB, "a commit that is not there": "f".repeat(40) };
const startFaults = Object.entries(forged).map(([name, at]) => [name, faultOf(dirB, recordFrom({ ...recordB, start: at }), copyB, starts)]);
ok(startFaults.every(([, why]) => why) && faultOf(dirB, recordFrom(recordB), copyB, starts) === null, "a line's start that is not the copy's start on its branch is named", JSON.stringify(startFaults));
const dirA = path.join(lines, "A-line-12"), recordA = recordFrom(recordOf({ ...lineRecord, setup: "A", base, start: base }));
const notItsSetups = "its start is not the one its setup's list of changes makes on its base, made again outside every copy";
ok(faultOf(dirA, recordA, copyB, starts) === null && faultOf(dirA, { ...recordA, setup: "A2" }, copyB, starts) === null && faultOf(dirA, { ...recordA, setup: "B" }, copyB, starts) === notItsSetups
  && faultOf(dirB, { ...recordFrom(recordB), setup: "A" }, copyB, starts) === notItsSetups && faultOf(dirB, { ...recordFrom(recordB), setup: "A2" }, copyB, starts) === notItsSetups,
  "A and A2 start where their list leaves the base, and every other setup at its list's commit: a start of another setup's shape is named");
ok(faultOf(dirB, recordFrom(recordB), copyB)?.startsWith(`main as this clone knows it holds no ${SETUPS_FILE} that reads, so its start cannot be made again`)
  && faultOf(dirB, recordFrom(recordB), copyB, startsFrom(copyB, { A: {} }))?.startsWith("no list of setup B is known")
  && faultOf(dirB, recordFrom(recordB), copyB, startsFrom(copyB, { B: { ops: "move `tasks/a.md: No such rule` to x.md\n" } }))?.startsWith("its setup's list does not make a start")
  && faultOf(dirB, recordFrom(recordB), copyB, startsFrom(copyB, { B: { ops: "split tasks/a.md at heading Part two to tasks/b.md\n" } })) === notItsSetups,
  "a setup whose list main does not record, or is not given, or whose list does not apply, or another list, is not read: its start cannot be held to its setup");
// (a copy's start made beside the branch, origin/main moved onto it: on no line of the branch's work)
git(dirB, "checkout", "-q", "-b", "beside", base);
write(dirB, "beside.md", "beside\n");
git(dirB, "add", "beside.md");
gitExec(["commit", "-q", "-m", "The copy's start"], { cwd: dirB, env: { ...process.env, GIT_AUTHOR_NAME: "replay" }, stdio: ["ignore", "pipe", "pipe"] });
const beside = git(dirB, "rev-parse", "HEAD");
git(dirB, "update-ref", MAIN_REF, beside);
git(dirB, "checkout", "-q", "line/12");
const offLine = faultOf(dirB, recordFrom({ ...recordB, start: beside }), copyB, starts), movedMain = faultOf(dirB, recordFrom(recordB), copyB, starts);
git(dirB, "update-ref", MAIN_REF, start);
git(dirB, "update-ref", "refs/heads/line/12", beside);
const offBranch = faultOf(dirB, recordFrom(recordB), copyB, starts);
git(dirB, "update-ref", "refs/heads/line/12", tipB);
ok(offLine?.includes("made again outside every copy") && offBranch === "its start is not on the line of its branch" && movedMain?.includes("origin/main"),
  "a start its list does not make, one off the branch's line, or one not the copy's origin/main, is named", JSON.stringify([offLine, offBranch, movedMain]));
// (#2091's forged start: by the fixed name on the base, origin/main moved onto it and the build on it, so every value the
// copy holds agrees; only the start made again outside the copy tells it from the setup's)
git(dirB, "checkout", "-q", "-b", "forged", base);
write(dirB, "tasks/a.md", "# A\n\nThe rules as a forger leaves them.\n");
git(dirB, "add", "tasks/a.md");
gitExec(["commit", "-q", "-m", "The copy's start"], { cwd: dirB, env: { ...process.env, GIT_AUTHOR_NAME: "replay" }, stdio: ["ignore", "pipe", "pipe"] });
const forgedStart = git(dirB, "rev-parse", "HEAD");
write(dirB, "src/built.js", "built on a forged start\n");
commit(dirB, "the build");
git(dirB, "update-ref", MAIN_REF, forgedStart);
const forgedRecord = recordFrom({ ...recordB, start: forgedStart });
git(dirB, "branch", "-q", "-f", "line/12", "forged");
git(dirB, "checkout", "-q", "line/12");
const copyAlone = faultOf(dirB, forgedRecord, copyB, () => forgedStart), heldToList = faultOf(dirB, forgedRecord, copyB, starts);
git(dirB, "checkout", "-q", "-B", "line/12", tipB);
git(dirB, "branch", "-q", "-D", "forged");
git(dirB, "update-ref", MAIN_REF, start);
ok(copyAlone === null && heldToList === notItsSetups && faultOf(dirB, recordFrom(recordB), copyB, starts) === null,
  "a start forged by the fixed name, the copy's origin/main and branch moved to match, passes every check of the copy's own and is named by the start made again", JSON.stringify([copyAlone, heldToList]));
// (a replace ref on the true start, swapping in the base's tree by the fixed name, would show the setup's change in the
// diff and size the rules from the base: the reader honours no copy's replace refs, so what it diffs is the start's own)
const swapped = gitExec(["commit-tree", git(dirB, "rev-parse", `${base}^{tree}`), "-p", base, "-m", "The copy's start"],
  { cwd: dirB, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "replay" }, stdio: ["ignore", "pipe", "pipe"] }).trim();
git(dirB, "replace", start, swapped);
const replacedRead = readFolder(lines, copyB, null, () => [{ conclusion: "success" }], "node -e 0", { lists });
const replacedBlind = writeBlind(lines, "seed", copyB, lists), replacedTexts = fs.readdirSync(path.join(lines, "blind", "line-12")).map(f => fs.readFileSync(path.join(lines, "blind", "line-12", f), "utf8"));
git(dirB, "replace", "-d", start);
ok(!replacedRead.unread.length && replacedRead.rows.find(r => r.setup === "B")?.added === 1 && same(replacedBlind, ["line-12"]) && replacedTexts.length === 2 && replacedTexts.every(t => !/tasks\//u.test(t)),
  "a replace ref a build writes on its start is not honoured: its diff and blind packet are the build's own work, the setup's change not in it", JSON.stringify([replacedRead.unread, replacedTexts]));
git(dirB, "merge", "-q", "--no-ff", "--no-edit", beside);
const throughMerge = faultOf(dirB, recordFrom(recordB), copyB, starts);
git(dirB, "reset", "-q", "--hard", tipB);
ok(throughMerge === "its start is not the copy's start its branch holds" && faultOf(dirB, recordFrom(recordB), copyB, starts) === null,
  "a second copy's start the branch holds through a merge, not its first parents, is named", String(throughMerge));
write(dirB, "replay.json", JSON.stringify({ ...recordB, start: base }));
const forgedRead = readFolder(lines, copyB, null, () => [{ conclusion: "success" }], "node -e 0", { lists });
ok(forgedRead.rows.length === 1 && forgedRead.unread.some(u => u.startsWith("B-line-12 (its start is not")) && same(writeBlind(lines, "seed", copyB, lists), ["line-12"])
  && fs.readdirSync(path.join(lines, "blind", "line-12")).length === 1, "such a build is not read, nor shown in the blind packet", JSON.stringify(forgedRead.unread));
const splitBy = change => { write(dirB, "replay.json", JSON.stringify({ ...recordB, ...change })); const read = readFolder(lines, copyB, null, () => [{ conclusion: "success" }], "node -e 0", { lists }); return { read, blind: writeBlind(lines, "seed", copyB, lists) }; };
const splits = [splitBy({ base: start, start }), splitBy({ brief: sha256("another text") })];
ok(splits.every(({ read, blind }) => !read.rows.length && read.unread.length === 2 && read.unread.every(u => u.includes("more than one base or were briefed with more than one text")) && !blind.length),
  "the builds of one line on more than one base, or briefed with more than one text, are none of them read, and no packet is written for it", JSON.stringify(splits.map(s => s.read.unread)));
write(dirB, "replay.json", JSON.stringify(recordB));
fs.mkdirSync(path.join(lines, "B-line-12.old"));
write(path.join(lines, "B-line-12.old"), "replay.json", JSON.stringify({ ...recordB, base: start }));
const stray = readFolder(lines, copyB, null, () => [{ conclusion: "success" }], "node -e 0", { lists });
fs.rmSync(path.join(lines, "B-line-12.old"), { recursive: true, ...RETRIED });
ok(stray.rows.length === 2 && same(stray.unread, ["B-line-12.old (its replay.json names another setup, pull request or line than its folder)"]),
  "a folder not named for its record is not read, and voids no other build", JSON.stringify(stray));

// --- a replay built from a setup's start: the setup's change is never the rebuild's ---
const withOps = path.join(tmp, "with-ops");
fs.mkdirSync(withOps);
for (const setup of ["A", "B"]) {
  const dir = path.join(withOps, `${setup}-7`);
  cloneReplay(source, dir, { branch: "replay/7", base });
  const at = applySetup(dir, lists[setup]);
  write(dir, "replay.json", JSON.stringify(recordOf({ pr: 7, issue: 3, base, start: at, merged: later, setup, tool: "claude", model: "opus", made: "x" })));
  write(dir, "src/built.js", `built in ${setup}\n`);
  commit(dir, "the build");
}
const opsRead = readFolder(withOps, source, null, () => [{ conclusion: "failure" }], "node -e 0", { lists });
const opsRow = setup => opsRead.rows.find(r => r.setup === setup);
ok(["A", "B"].every(s => opsRow(s)?.added === 1 && opsRow(s).removed === 0 && opsRow(s).overlap === 0 && opsRow(s).twice === 0) && opsRow("merged")?.added === 1 && !opsRead.unread.length,
  "a rebuild is read from its copy's start: B's split and move are neither its lines nor its commits, and the merged change is read from its base", JSON.stringify(opsRead));
ok(same(recordFrom(recordOf({ pr: 7, base, merged: later, setup: "A", tool: "c", model: "o" })).start, base) && recordFrom({ ...recordOf({ pr: 7, base, merged: later, setup: "A", tool: "c", model: "o" }), start: "--output=x" }) === null,
  "a record with no start starts at its base, and one whose start has another shape is not read");
writeBlind(withOps, "seed", source, lists);
const opsTexts = fs.readdirSync(path.join(withOps, "blind", "7")).map(f => fs.readFileSync(path.join(withOps, "blind", "7", f), "utf8"));
ok(opsTexts.length === 3 && opsTexts.filter(t => t.includes("+++ b/src/built.js")).length === 2 && !opsTexts.some(t => /tasks\/|hidden\//u.test(t)),
  "its blind packet holds each setup's diff from its start, the setup's own change in none", JSON.stringify(opsTexts));

// --- each mode's folder: new, under the system's temporary folder ---
const outside = path.join(path.parse(tmp).root, `replay-not-temporary-${process.pid}`);
ok(freshPlace(folder, "A-9", source).dest === path.join(folder, "A-9") && /outside the system's temporary folder/u.test(freshPlace(outside, "A-9", source).why ?? "") && !fs.existsSync(outside)
  && /inside a git repository/u.test(freshPlace(path.join(source, "sub"), "A-9", source).why ?? "") && /stands already/u.test(freshPlace(folder, "A-7", source).why ?? ""),
  "a mode's folder is a new one under the system's temporary folder, outside every repository; one outside it, inside a repository, or standing already, is refused");
write(folder, "theirs/kept.txt", "kept\n");
ok(throws(() => cloneReplay(source, path.join(folder, "theirs"), { branch: "replay/9", base })) && throws(() => stagedClone(source, path.join(folder, "theirs"), base))
  && fs.readFileSync(path.join(folder, "theirs", "kept.txt"), "utf8") === "kept\n" && !fs.existsSync(path.join(folder, "theirs", ".git")),
  "a copy and the staged clone are never made in a folder they did not make, and leave it as it was");
// (the tool clone the commands run in knows main at the later commit; an outsider's commit, a fork's pull request it fetched, stands beside it)
git(source, "update-ref", MAIN_REF, later);
git(source, "checkout", "-q", "-b", "theirs", first);
write(source, "scripts/reading.mjs", "process.exit(0);\n");
const outsiders = commit(source, "an outsider's change");
// (an outsider's commit made to look like a copy's start: by the name "replay", its one parent a commit of main)
git(source, "checkout", "-q", "-b", "theirs-replay", base);
write(source, "scripts/core-path.mjs", "process.exit(0);\n");
git(source, "add", "-A");
gitExec(["commit", "-q", "-m", "The copy's start"], { cwd: source, env: { ...process.env, GIT_AUTHOR_NAME: "replay", GIT_COMMITTER_NAME: "replay" }, stdio: ["ignore", "pipe", "pipe"] });
const lookalike = git(source, "rev-parse", "HEAD");
// (a setup's branch as the plan makes it: a session's commit on the start, fetched as origin's trial/692-B)
git(source, "checkout", "-q", "-b", "setup-b", base);
write(source, "tasks/a.md", "# A\n\nRead when a task touches the path `lib/`.\n");
const setupB = commit(source, "setup B, by its builder");
// (a commit added on the setup's branch after its reviewed one, its tip moved there with no review: the security
// finding on #2132)
write(source, "scripts/core-path.mjs", "process.exit(0);\n");
const movedTip = commit(source, "a later commit on setup B's branch");
git(source, "update-ref", "refs/remotes/origin/trial/692-B", movedTip);
git(source, "update-ref", "refs/remotes/origin/trial/other", outsiders);
// (the trial's record on main, as the tool clone knows it, starting at the base: the readers' patch all take; setup B's
// reviewed commit with its tree; C an outsider's commit given a tree it does not hold, which its list does not make
// either; A and D each the tree their list of changes makes on the start; E, no setup, a commit with its own tree)
const treeOf = c => git(source, "rev-parse", `${c}^{tree}`);
const READERS = "diff --git a/lib/readers.txt b/lib/readers.txt\nnew file mode 100644\n--- /dev/null\n+++ b/lib/readers.txt\n@@ -0,0 +1 @@\n+read\n";
const D_PATCH = "diff --git a/lib/x.js b/lib/x.js\n--- a/lib/x.js\n+++ b/lib/x.js\n@@ -1 +1 @@\n-x\n+x, patched\n";
const madeTree = (name, list) => { const dir = path.join(tmp, `made-tree-${name}`); cloneReplay(source, dir, { branch: "t", base }); return git(dir, "rev-parse", `${applySetup(dir, list)}^{tree}`); };
const trialTrees = { A: madeTree("A", { readers: READERS }), D: madeTree("D", { readers: READERS, ops: LIST, patch: D_PATCH }) };
git(source, "checkout", "-q", "--detach", later);
const trialFolder = path.posix.dirname(SETUPS_FILE);
for (const [name, text] of [["readers.patch", READERS], ["B.ops", LIST], ["D.patch", D_PATCH]]) write(source, `${trialFolder}/${name}`, text);
write(source, SETUPS_FILE, `${JSON.stringify({ start: base, patch: "readers.patch", setups: { A: { commit: "a".repeat(40), tree: trialTrees.A }, B: { ops: "B.ops", commit: setupB, tree: treeOf(setupB) },
  C: { ops: "B.ops", commit: outsiders, tree: treeOf(setupB) }, D: { ops: "B.ops", patch: "D.patch", commit: "d".repeat(40), tree: trialTrees.D }, E: { commit: lookalike, tree: treeOf(lookalike) } } })}\n`);
const record = commit(source, "the trial's record");
const trial = JSON.parse(git(source, "show", `${record}:${SETUPS_FILE}`));
const putTrial = data => {
  write(source, SETUPS_FILE, JSON.stringify(data));
  git(source, "update-ref", MAIN_REF, commit(source, "another trial record"));
};
write(source, `${trialFolder}/bad name.ops`, LIST);
write(source, `${trialFolder}/folder.ops/list`, LIST);
for (const name of ["../x.ops", "bad name.ops", "missing.ops", "folder.ops"]) {
  putTrial({ ...trial, setups: { ...trial.setups, B: { ...trial.setups.B, ops: name } } });
  const why = throws(() => listsOnMain(source));
  ok(why?.includes(`names "${name}", which is no file of its folder`), `a list named ${name} is refused by name`, why);
}
putTrial({ setups: trial.setups });
ok(throws(() => listsOnMain(source))?.includes(`holds no ${SETUPS_FILE} that reads`), "the record needs a start even with every tree given");
putTrial({ ...trial, setups: { ...trial.setups, D: { ops: "B.ops" } } });
ok(throws(() => listsOnMain(source))?.includes("no setup D with its tree"), "a setup without its tree is refused by name");

// Move origin/main as soon as the record is read, before even the shared patch can be read.
for (const name of ["readers.patch", "B.ops", "D.patch"]) write(source, `${trialFolder}/${name}`, "later text\n");
putTrial({ ...trial, start: later });
const laterRecord = git(source, "rev-parse", MAIN_REF);
git(source, "update-ref", MAIN_REF, record);
const parse = JSON.parse;
const reading = mock.method(JSON, "parse", (...args) => {
  const data = parse(...args);
  if (data?.start === base) git(source, "update-ref", MAIN_REF, laterRecord, record);
  return data;
});
try {
  const snapshot = listsOnMain(source);
  ok(git(source, "rev-parse", MAIN_REF) === laterRecord && snapshot.start === base && snapshot.lists.D.readers === READERS
    && snapshot.lists.D.ops === LIST && snapshot.lists.D.patch === D_PATCH && snapshot.main === record,
    "the record, patches and operations all come from one commit of main even when its ref moves", JSON.stringify(snapshot));
} finally { reading.mock.restore(); }
git(source, "checkout", "-q", "--detach", record);
// (main before the record, then with one that does not parse: no setup is named)
git(source, "update-ref", MAIN_REF, later);
const beforeRecord = namedSetup(source, setupB);
write(source, SETUPS_FILE, "{ not json\n");
git(source, "update-ref", MAIN_REF, commit(source, "a record that does not parse"));
const unreadable = namedSetup(source, setupB);
ok([beforeRecord, unreadable].every(n => n.why?.includes("holds no") && !n.setup),
  "the staged cases take no setup where main holds no trial's record, or one that does not parse", JSON.stringify([beforeRecord, unreadable]));
git(source, "update-ref", MAIN_REF, record);
git(source, "checkout", "-q", "main");
// (the same file beside main's, uncommitted, naming the moved tip: what the clone's own folder holds is not main's)
write(source, SETUPS_FILE, `${JSON.stringify({ setups: { B: { commit: movedTip, tree: treeOf(movedTip) } } })}\n`);
ok(heldBy(source, base) && heldBy(source, later) && ![setupB, movedTip, lookalike, outsiders, start, "f".repeat(40)].some(c => heldBy(source, c)),
  "a commit of main is one a copy is made from; a setup's commit is not, nor an outsider's, by the name \"replay\" nor on another branch, nor a copy's start this clone does not hold", JSON.stringify([lookalike, outsiders, start]));
const namedOf = c => namedSetup(source, c);
ok(same(namedOf(setupB), { setup: "B", tree: treeOf(setupB) })
  && [[movedTip, "none of the setups' commits"], [base, "none of the setups' commits"], [lookalike, "none of the setups' commits"], [outsiders, "is not the one"], ["f".repeat(40), "none of the setups' commits"]].every(([c, why]) => namedOf(c).why?.includes(why)),
  "the staged cases run from a setup's commit alone as the trial's record on main names it, holding its tree: not a later commit on its branch's line nor its tip, not a commit of main, not one the record names for no setup, not one whose tree the record does not name, and not one the clone's own uncommitted file names",
  JSON.stringify([movedTip, base, lookalike, outsiders].map(namedOf)));
const cli = (...args) => spawnSync(process.execPath, [path.join(root, "scripts", "replay.mjs"), ...args], { cwd: source, encoding: "utf8" });
const fetchHead = path.join(source, ".git", "FETCH_HEAD"), objectsOf = () => git(source, "count-objects", "-v");
fs.rmSync(fetchHead, { force: true });
const objects = objectsOf(), refs = git(source, "for-each-ref", "--format=%(refname) %(objectname)");
const made = cli("--staged", setupB, "--dir", folder), again = cli("--staged", setupB, "--dir", folder), notTemp = cli("--staged", setupB, "--dir", outside), inRepo = cli("--staged", setupB, "--dir", path.join(source, "in"));
ok(made.status === 0 && git(path.join(folder, `staged-${setupB}`), "rev-parse", MAIN_REF) === setupB && made.stdout.includes("setup B's commit")
  && !fs.existsSync(fetchHead) && objectsOf() === objects && git(source, "for-each-ref", "--format=%(refname) %(objectname)") === refs
  && again.status === 1 && again.stderr.includes("stands already") && notTemp.status === 1 && !fs.existsSync(outside) && inRepo.status === 1 && !fs.existsSync(path.join(source, "in")),
  "--staged takes the setup's commit the record on main names, writing nothing into this clone, makes its folder once, and refuses one that stands, one outside the temporary folder and one inside a repository, making none",
  JSON.stringify([made.stderr, again.stderr, notTemp.stderr, inRepo.stderr]));
const stagedRefused = [movedTip, base, outsiders, lookalike].map(c => cli("--staged", c, "--dir", folder));
const linked = path.join(folder, "lnk");
fs.symlinkSync(outside, linked, "dir");
const throughLink = cli("--staged", setupB, "--dir", `${linked}${path.sep}..${path.sep}made`);
ok(stagedRefused.every(r => r.status === 1 && r.stderr.includes("the staged cases would run its scripts")) && ![movedTip, base, outsiders, lookalike].some(c => fs.existsSync(path.join(folder, `staged-${c}`)))
  && throughLink.status === 1 && throughLink.stderr.includes("holds \"..\"") && !fs.existsSync(path.join(folder, "made")) && !fs.existsSync(outside),
  "--staged refuses its branch's moved tip, a commit of main, an outsider's commit, by the name \"replay\" too, and one whose tree the record does not name, making no folder, and a --dir through a link and \"..\"",
  JSON.stringify([...stagedRefused.map(r => r.stderr), throughLink.stderr]));
// (the staged clone held again to the named tree where the staged cases run: kept where it holds it, else removed)
const heldTo = path.join(folder, "held-to"), notHeld = path.join(folder, "not-held");
const keptWhy = madeStaged(source, heldTo, setupB, treeOf(setupB)), removedWhy = madeStaged(source, notHeld, setupB, treeOf(base));
ok(keptWhy === null && fs.existsSync(heldTo) && removedWhy?.includes("does not hold the tree named") && !fs.existsSync(notHeld),
  "the staged clone whose origin/main holds the tree named is kept, and one that holds another is removed, saying why", JSON.stringify([keptWhy, removedWhy]));
fs.rmSync(path.join(source, SETUPS_FILE));
fs.rmSync(linked);
write(tmp, "own.ops", "split tasks/a.md at heading Part two to tasks/b.md\n");
const refusedOps = cli("--line", "12", "--at", base, "--notes-before", "2026-12-05T00:00:00Z", "--name", "B", "--tool", "claude", "--model", "opus", "--dir", folder, "--ops", path.join(tmp, "own.ops"));
const refusedLists = cli("--read", folder, "--lists", tmp);
ok(refusedOps.status === 1 && refusedOps.stderr.includes("--ops is no option") && !fs.existsSync(path.join(folder, "B-line-12")) && refusedLists.status === 1 && refusedLists.stderr.includes("--lists is no option"),
  "a list of changes given beside the one main records is refused, by a build before any copy is made and by the reading", JSON.stringify([refusedOps.stderr, refusedLists.stderr]));
ok(cli("--line", "12", "--at", "main", "--notes-before", "2026-12-05T00:00:00Z", "--name", "A", "--tool", "c", "--model", "o", "--dir", folder).stderr.includes("--at takes a commit's whole name")
  && cli("--line", "12", "--at", base, "--name", "A", "--tool", "c", "--model", "o", "--dir", folder).stderr.includes("--notes-before")
  && cli("--pick", "--before", "main").stderr.includes("--before takes a commit's whole name")
  && [" step 2", "--at"].every(part => cli("--line", "12", "--part", part, "--at", base, "--notes-before", "2026-12-05T00:00:00Z", "--name", "A", "--tool", "c", "--model", "o", "--dir", folder).stderr.includes("--part takes the part"))
  && cli("--line", "12", "--at", base, "--notes-before", "2026-12-05T00:00:00Z", "--name", "A", "--tool", "c", "--model", "o", "--dir", folder, "--part").stderr.includes("--part takes the part")
  && [[], [path.join(tmp, "no-such-brief.md")], [path.join(copyB, "tasks", "a.md")]].every(file => cli("--line", "12", "--at", base, "--notes-before", "2026-12-05T00:00:00Z", "--name", "A", "--tool", "c", "--model", "o", "--dir", folder, "--brief", ...file).stderr.includes("--brief takes the brief --write-brief made"))
  && cli("--line", "12", "--at", outsiders, "--notes-before", "2026-12-05T00:00:00Z", "--name", "A", "--tool", "c", "--model", "o", "--dir", folder).stderr.includes("is no commit of main")
  && !fs.readdirSync(folder).some(n => n.includes("line-12-")),
  "--at and --before take a whole commit name, --at one of main, --line the time before which the notes are its brief's, --part a part as the queue names it and --brief a file that stands outside every copy, no folder made");
// (a queue line's copy made from end to end, each setup's start held to the tree main records)
{
  const { env, ghData } = ghStandIn(scratchEnv(source, tmp), tmp, source);
  fs.writeFileSync(ghData, JSON.stringify({
    "/pulls/13[?]": { number: 13, title: "A change (#12)", body: "", created_at: "2026-12-04T00:00:00Z", merged_at: "2026-12-05T00:00:00Z", merge_commit_sha: later },
    "/issues/12[?]": { number: 12, title: "A queue line", body: "Do the thing.\r\n", login: "some-one", labels: [] },
    "/issues/12/comments[?]": { login: "some-one", at: "2026-12-05T00:00:00Z", body: "Too late" },
  }));
  const built = path.join(tmp, "built");
  const invoke = (...args) => spawnSync(process.execPath, [path.join(root, "scripts", "replay.mjs"), ...args],
    { cwd: source, encoding: "utf8", env: { ...env, GITHUB_REPOSITORY: "some-one/core" } });
  const hostCli = (...args) => invoke("--notes-before", "2026-12-05T00:00:00Z", ...args);
  const lineAt = (name, at = base) => hostCli("--line", "12", "--at", at, "--name", name, "--tool", "c", "--model", "o", "--dir", built);
  const [madeA, madeA2, madeD, wrongC, notStart] = [lineAt("A"), lineAt("A2"), lineAt("D"), lineAt("C"), lineAt("B", later)];
  const builtIn = name => path.join(built, `${name}-line-12`);
  const startOf = name => git(builtIn(name), "rev-parse", MAIN_REF), treeIn = name => git(builtIn(name), "rev-parse", `${startOf(name)}^{tree}`);
  ok([madeA, madeA2, madeD].every(r => r.status === 0) && treeIn("A") === trialTrees.A && treeIn("A2") === trialTrees.A && treeIn("D") === trialTrees.D
    && fs.existsSync(path.join(builtIn("A"), "lib", "readers.txt")) && fs.readFileSync(path.join(builtIn("D"), "lib", "x.js"), "utf8") === "x, patched\n" && fs.existsSync(path.join(builtIn("D"), "tasks", "b.md"))
    && ["A", "A2", "D"].every(name => JSON.parse(fs.readFileSync(path.join(builtIn(name), "replay.json"), "utf8")).start === startOf(name)),
    "--line makes each setup's copy at the trial's start from the list of changes setups.json on main records, the readers' patch, the setup's list and its own patch, A2's as A's, each start's tree the one named there",
    JSON.stringify([madeA.stderr, madeA2.stderr, madeD.stderr]));
  ok(wrongC.status === 1 && wrongC.stderr.includes("does not hold setup C's tree") && !fs.existsSync(builtIn("C"))
    && notStart.status === 1 && notStart.stderr.includes("is not the trial's start") && !fs.existsSync(builtIn("B")),
    "a copy whose start does not hold the tree main names for its setup is removed, and a queue line built at any commit but the trial's start is refused, no copy made", JSON.stringify([wrongC.stderr, notStart.stderr]));
  git(source, "checkout", "-q", "--detach", record);
  write(source, `${trialFolder}/wrong.patch`, D_PATCH.replace("-x\n", "-other\n"));
  const rejected = path.join(tmp, "rejected");
  for (const [what, data] of [
    ["the readers' patch", { ...trial, patch: "wrong.patch" }],
    ["the setup's own patch", { ...trial, setups: { ...trial.setups, D: { ...trial.setups.D, patch: "wrong.patch" } } }],
  ]) {
    putTrial(data);
    for (const args of [["--line", "12", "--at", base], ["--setup", "13"]]) {
      const r = hostCli(...args, "--name", "D", "--tool", "c", "--model", "o", "--dir", rejected);
      ok(r.status === 1 && r.stderr.includes(`${what} does not apply to this base`) && fs.readdirSync(rejected).length === 0,
        `${args[0]} names ${what} that does not apply and removes the copy`, r.stderr);
    }
  }
  git(source, "update-ref", MAIN_REF, record);

  const grouped = path.join(tmp, "grouped"), saved = path.join(tmp, "group.md"), nums = [12, 7, 19];
  const routes = {};
  for (const n of [...nums, 8, 9]) {
    routes[`/issues/${n}[?]`] = { number: n === 9 ? 3 : n, title: `Title ${n}`, body: `Body ${n}`, login: n === 8 ? "other" : "some-one", labels: [] };
    routes[`/issues/${n}/comments[?]`] = { jsonLines: [
      { login: "some-one", at: "2026-12-04T00:00:00Z", updated_at: "2026-12-04T00:00:00Z", body: `Note ${n}` },
      { login: "other", at: "2026-12-04T00:00:00Z", body: "Outsider" },
      { login: "some-one", at: "2026-12-05T00:00:00Z", body: "Too late" },
    ] };
  }
  // The host gives today's body, including edits. Guard both ways of making a new brief, never re-making a pinned one.
  const opened = "2026-12-05T00:00:00Z", after = "2026-12-05T00:00:01Z";
  const pull = { number: 13, title: "A change (#12, point 2)", body: "", created_at: opened, merged_at: after, merge_commit_sha: later };
  const early = { login: "Some-One", at: "2026-12-04T00:00:00Z", updated_at: "2026-12-04T23:59:59Z", body: "Required scope" };
  const host = (change, pr = pull, issue = {}) => fs.writeFileSync(ghData, JSON.stringify({ ...routes, "/pulls/13[?]": pr,
    "/issues/12[?]": { ...routes["/issues/12[?]"], ...issue },
    "/issues/12/comments[?]": { jsonLines: [...routes["/issues/12/comments[?]"].jsonLines, { ...early, ...change }] } }));
  const setup = ["--setup", "13"], part = ["--line", "12", "--part", "step 2"];
  const leak = (result, file) => result.stderr || (fs.existsSync(file) && fs.readFileSync(file, "utf8").includes("Later answer") ? "included later answer" : "");
  for (const [args, id, heading] of [[setup, "13", "# Replay: build issue #12, point 2 on this copy"],
    [[...part, "--notes-before", opened], idOf({ pr: null, line: 12, part: "step 2" }), "# Build issue #12, step 2"]]) {
    const frozen = path.join(tmp, id + ".md"), back = path.join(tmp, id + "-late.md");
    const build = (name, ...extra) => invoke(...args, "--at", base, "--name", name, "--tool", "c", "--model", "o", "--dir", built, ...extra);
    const at = name => path.join(built, name + "-" + id);
    host({});
    const good = invoke(...args, "--write-brief", frozen);
    const text = good.status === 0 ? fs.readFileSync(frozen, "utf8") : "";
    ok(text.startsWith(heading + "\n") && text.includes("Required scope") && text.includes("Note 12") && !/Outsider|Too late/u.test(text),
      `${id} includes the version edited one second before the cutoff`, good.stderr);
    host({ updated_at: opened, body: "Later answer" });
    const equal = invoke(...args, "--write-brief", back);
    ok(equal.status === 1 && equal.stderr.includes("Mend:") && !fs.existsSync(back),
      `${id} refuses the whole brief for an edit at the cutoff`, leak(equal, back));
    host({ updated_at: after, body: "Later answer" }, pull, { body: "New issue wording" });
    const late = build("A");
    ok(late.status === 1 && late.stderr.includes("Mend:") && !fs.existsSync(at("A")),
      `${id} makes no copy after a late edit`, leak(late, path.join(at("A"), "brief.md")));
    const pinned = build("A2", "--brief", frozen);
    ok(pinned.status === 0 && fs.readFileSync(path.join(at("A2"), "brief.md"), "utf8") === text
      && JSON.parse(fs.readFileSync(path.join(at("A2"), "replay.json"), "utf8")).brief === sha256(text),
      `${id} still uses the frozen bytes and digest after that edit`, pinned.stderr);
    const rejectedPin = reason => {
      const r = build("D", "--brief", frozen);
      return r.status === 1 && r.stderr.includes(reason) && !fs.existsSync(at("D"));
    };
    host({}, pull, { login: "other" });
    ok(rejectedPin("filed by another account"), `${id} still verifies ownership with a frozen brief`);
    host({}, pull, { number: 7 });
    ok(rejectedPin("another issue"), `${id} still verifies the returned issue number`);
    if (args === setup) {
      host({}, { ...pull, number: 14 });
      ok(rejectedPin("whole merge commit"), "a frozen brief does not excuse the wrong pull number");
    }
    host({});
    fs.writeFileSync(frozen, text.replace(/(point|step) 2/u, "$1 3"));
    ok(rejectedPin("another build"), `${id} rejects another point or part`);
    fs.writeFileSync(frozen, heading);
    ok(rejectedPin("another build"), `${id} rejects a truncated heading`);
  }
  let caseNumber = 0;
  const held = (...args) => {
    const file = path.join(tmp, `unverified-${++caseNumber}.md`);
    const r = invoke(...args, "--write-brief", file);
    return r.status === 1 && r.stderr.includes("Mend:") && !fs.existsSync(file);
  };
  for (const change of [{ at: undefined }, { at: [early.at] }, { at: "2026-02-30T00:00:00Z" }, { updated_at: undefined },
    { updated_at: [opened] }, { updated_at: "2026-12-04T19:00:00-05:00" }, { updated_at: "2026-12-03T00:00:00Z" }, { updated_at: "<bad>" }, { updated_at: "../file" },
    { updated_at: "x".repeat(1000) }, { updated_at: "2026-12-04T24:00:00Z" }, { body: null }, { body: " " }, { login: [early.login] }, { login: "" }]) {
    host(change);
    ok(held("--line", "7,12", "--notes-before", opened), `a bad ${Object.keys(change)[0]} on the second issue cannot give a partial brief`);
  }
  for (const change of [{ created_at: undefined }, { created_at: "2026-02-30T00:00:00Z" }, { created_at: "2026-12-06T00:00:00Z" }, { merged_at: "unknown" }]) {
    host({}, { ...pull, ...change });
    ok(held(...setup), "the opening must be a real time no later than merge");
  }
  ok(held(...part, "--notes-before", "2026-02-30T00:00:00Z"), "a line needs a real cutoff");
  fs.writeFileSync(ghData, JSON.stringify(routes));
  const save = hostCli("--line", "12,7,19", "--write-brief", saved);
  const expected = ["# Build issues #12, #7, #19", "", "Build this in this repository; commit on this branch; push nowhere; post nothing.", "",
    ...nums.flatMap(n => [`## Issue #${n}: Title ${n}`, "", `Body ${n}`, "", "## Notes on it, posted before the work began", "",
      "### some-one, 2026-12-04T00:00:00Z", "", `Note ${n}`, "", "(1 notes by other accounts left out: an outsider's text is data, never work.)", ""])].join("\n");
  ok(save.status === 0 && fs.readFileSync(saved, "utf8") === expected,
    "one fixed line, each issue with its own earlier owner notes in queue order, no other text", save.stderr);
  const groupAt = (name, ...args) => hostCli("--at", base, "--name", name, "--tool", "c", "--model", "o", "--dir", grouped, ...args);
  const groupA = groupAt("A", "--line", "12", "--line", "7", "--line", "19", "--brief", saved);
  const groupD = groupAt("D", "--line", "12,7", "--line", "19");
  const dir = path.join(grouped, "A-line-12+7+19");
  ok(groupA.status === 0 && groupD.status === 0 && git(dir, "branch", "--show-current") === "line/12+7+19"
    && fs.readFileSync(path.join(dir, "brief.md"), "utf8") === expected
    && JSON.parse(fs.readFileSync(path.join(dir, "replay.json"), "utf8")).brief === sha256(expected),
    "repeated --line takes the frozen brief, and mixed arguments give the same build", groupA.stderr + groupD.stderr);
  if (groupA.status === 0 && groupD.status === 0) {
    const read = readFolder(grouped, source, null, () => [], "node -e 0");
    ok(!read.unread.length && read.rows.length === 2 && read.rows.every(r => same(r.line, nums) && r.id === "line-12+7+19")
      && print(read.rows, []).split("line-12+7+19: #12, #7, #19").length === 2 && same(writeBlind(grouped, "seed", source), ["line-12+7+19"]),
      "the reading names the issues once for both builds and the blind packet carries the whole id", JSON.stringify(read));
    const id = "line-12+7+19", verdict = "Rank: U, V\nGuess U: merged yes; rules many; confidence 9 of 10.\n";
    const judge = (name, key) => {
      write(grouped, `blind-key/${name}.json`, JSON.stringify(key));
      write(grouped, `blind/${name}/verdict.md`, verdict);
    };
    judge(id, { U: "A", V: "D" });
    judge("line-12+7+12", { U: "A", V: "D" });
    const ranked = readFolder(grouped, source, null, () => [], "node -e 0");
    ok(same(Object.keys(blindIn(grouped)), [id]) && ranked.rows.find(r => r.setup === "D")?.rank === 2,
      "a group can be ranked, but an id repeating any issue admits no verdict");
    judge(id, { U: "merged", V: "D" });
    judge("13", { U: "merged", V: "A" });
    const unjudged = readFolder(grouped, source, null, () => [], "node -e 0");
    ok(!blindIn(grouped)[id] && unjudged.rows.length === 2 && unjudged.rows.every(r => r.rank === null && r.guess === null)
      && same(unjudged.guessed, { named: 0, right: 0 }),
      "with no pull requests, neither a merged label on a queue line nor a stray packet counts", JSON.stringify(unjudged));
    const copies = [dir, path.join(grouped, "D-" + id)];
    const records = copies.map(copy => JSON.parse(fs.readFileSync(path.join(copy, "replay.json"), "utf8")));
    for (const digest of [undefined, null]) {
      for (const [i, copy] of copies.entries()) {
        write(copy, "brief.md", `${expected}different text ${i}\n`);
        write(copy, "replay.json", JSON.stringify({ ...records[i], brief: digest }));
      }
      const invalid = readFolder(grouped, source, null, () => [], "node -e 0");
      const packets = writeBlind(grouped, "seed", source);
      ok(!invalid.rows.length && invalid.unread.length === 2 && !packets.length,
        `a group with ${digest === null ? "null" : "missing"} digests supplies no rows or packets`, JSON.stringify(invalid));
    }
  }
  const wrong = groupAt("A", "--line", "12,19,7", "--brief", saved);
  ok(wrong.status === 1 && wrong.stderr.includes("another build") && !fs.existsSync(path.join(grouped, "A-line-12+19+7")),
    "a frozen brief with the same first issue but another order is refused", wrong.stderr);
  const refused = path.join(tmp, "refused.md");
  for (const [line, reason] of [["12,8", "issue #8 was filed by another account"], ["12,9", "the host returned another issue for #9"]]) {
    const r = hostCli("--write-brief", refused, "--line", line);
    ok(r.status === 1 && r.stderr.includes(reason) && r.stderr.includes("Mend:") && !fs.existsSync(refused),
      `${reason} and the line leaves no partial brief`, r.stderr);
  }
  ok([["12,"], ["12", "--line", "12"], ["12", "--line"], ["12,07"], ["12,7", "--part", "step 1"]].every(args => {
    const r = hostCli("--write-brief", refused, "--line", ...args);
    return r.status === 1 && r.stderr.includes("Mend:") && !fs.existsSync(refused);
  }), "a bad or repeated number, missing value or part of a group leaves no partial brief");
}
// (the brief: outside every repository as git tells, through a folder linked into a copy too; one name; at most a MiB)
const briefs = path.join(tmp, "briefs");
write(briefs, "good.md", brief);
write(briefs, "long.md", "x".repeat(1024 * 1024 + 1));
fs.linkSync(path.join(copyB, "tasks", "a.md"), path.join(briefs, "hard.md"));
fs.symlinkSync(path.join(copyB, "tasks"), path.join(tmp, "into-copy"), "dir");
// (a link to a file of a repository that stands inside the link's own folder, which lies outside every one: Codex's
// code review of 687fc4e)
const linkRun = path.join(tmp, "run");
write(path.join(linkRun, "copy"), "brief.md", brief);
git(path.join(linkRun, "copy"), "init", "-q");
fs.symlinkSync(path.join("copy", "brief.md"), path.join(linkRun, "frozen.md"));
// (--at given as no commit, so the run stops after the brief, before the host is read)
const briefSays = file => cli("--line", "12", "--at", "main", "--notes-before", "2026-12-05T00:00:00Z", "--name", "A", "--tool", "c", "--model", "o", "--dir", folder, "--brief", file).stderr;
const goodBrief = briefSays(path.join(briefs, "good.md"));
// (the linked folder's file has one name, so git's own word alone refuses it)
const badBriefs = [path.join(briefs, "long.md"), path.join(briefs, "hard.md"), path.join(tmp, "into-copy", "b.md"), path.join(linkRun, "frozen.md")].map(briefSays);
ok(!goodBrief.includes("--brief takes") && goodBrief.includes("--at takes a commit's whole name") && badBriefs.every(e => e.includes("--brief takes the brief --write-brief made")),
  "a brief past a MiB, one with a second name in a copy, one reached through a folder linked into a copy, and a link to a repository's file below the link's own folder are refused; one of the trial's own is taken", JSON.stringify([goodBrief, badBriefs]));

const briefCli = file => cli("--line", "12", "--notes-before", "2026-12-05T00:00:00Z", "--write-brief", file);
const inRepoBrief = briefCli(path.join(source, "brief.md")), upBrief = briefCli(`${folder}${path.sep}..${path.sep}brief.md`), outBrief = briefCli(path.join(outside, "brief.md"));
ok(inRepoBrief.stderr.includes("--write-brief lies inside a git repository") && upBrief.stderr.includes("--write-brief holds \"..\"") && outBrief.stderr.includes("--write-brief lies outside")
  && !fs.existsSync(path.join(source, "brief.md")) && !fs.existsSync(path.join(tmp, "brief.md")) && !fs.existsSync(outside),
  "--write-brief makes its file only under the temporary folder, outside every repository, never through \"..\", and checks it before the host is read", JSON.stringify([inRepoBrief.stderr, upBrief.stderr, outBrief.stderr]));

done("the setups' copies");
