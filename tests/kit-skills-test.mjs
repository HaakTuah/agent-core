// Tests of each tool's file for a module read on need (scripts/kit-skills.mjs; #1116, point 1): one skill a module the
// core reads on need, never one read at a role's start, one of the core's own rules or one the manifest leaves out (a
// topic of the floor never is), in Claude Code's, the shared and, where the project uses Kiro, Kiro's folders (#2370), each named as the shared format asks,
// its description the first sentence of the module's opening within the format's 1,024 characters and its body a
// pointer to the module in the copy; the core's whole files by their path; and, in a project the starter kit writes
// from a scratch copy of the core, the skills written, the one process's plan with nothing more to write, and a skill
// whose module the manifest then leaves out taken out, a project's own skill and one it changed kept; and the core's
// own (own-skills.mjs), its AGENTS.md read with its part in the hidden place (#692, point 13's plan, step 4). Git and
// Node's own modules.
//
//   node tests/kit-skills-test.mjs
import fs from "node:fs";
import path from "node:path";
import { SKILLS, SKILL_MARK, whole } from "../scripts/core-owned.mjs";
import { kits, plan } from "../scripts/converge.mjs";
import { coreBeside } from "../scripts/fresh.mjs";
import { project as held } from "../scripts/steps.mjs";
import { FORMS, describedBy, nameOf, named, onNeed, rendered, skillAt, skillFiles } from "../scripts/kit-skills.mjs";
import { HERE, THERE, UNITS, leftOut, whenOf } from "../scripts/reading.mjs";
import { root, scratch, scratchDir, tally } from "../scripts/scratch-core.mjs";
import { mended } from "../scripts/mend.mjs";
import { faults, read as ownRead, write as ownWrite } from "../scripts/own-skills.mjs";
import { kitSkills } from "../scripts/agent-tools.mjs";

const { ok, done } = tally();
const list = folder => (fs.existsSync(path.join(root, folder)) ? fs.readdirSync(path.join(root, folder)).filter(n => n.endsWith(".md")).map(n => `${folder}/${n}`) : []);
const read = f => fs.readFileSync(path.join(root, f), "utf8");

// ---- which modules ----
const modules = onNeed(list, read), files = modules.map(m => m.file);
ok(files.includes("tasks/reviews.md") && files.includes("floor/topics/dependencies.md"), "a module and a topic of the floor read on need each get a skill", files.join(", "));
ok(!files.includes("roles/shared/how-to-work.md") && !files.some(f => f.startsWith(`${HERE}/`)), "  none for a module read at a role's start, nor for one of the core's own rules", files.join(", "));
const all = UNITS.filter(u => u !== HERE).flatMap(list);
ok(all.filter(f => !files.includes(f)).every(f => { const w = whenOf(read(f)); return !w || w.start || w.core; }), "  every other module is read at a start, in the core alone, or says no time");
ok(modules.every(m => named(m.name) && m.name === nameOf(m.file)) && new Set(modules.map(m => m.name)).size === modules.length, "  each named in the shared format, \"core-\" and its path, no two alike", modules.map(m => m.name).join(", "));
ok(modules.every(m => m.description.length >= 1 && m.description.length <= 1024 && m.description.startsWith("Read ")), "  each described by its opening, within 1,024 characters");
const out = onNeed(list, read, new Set(["reviews.md", "dependencies.md"])).map(m => m.file);
ok(!out.includes("tasks/reviews.md") && out.includes("floor/topics/dependencies.md"), "a module the manifest leaves out gets none; a topic of the floor is never left out", out.join(", "));
let said = "";
onNeed(() => ["tasks/Two_Words.md"], () => "# A module\n\nRead when a task calls for it.\n", new Set(), msg => { said = msg; });
ok(/Mend: /u.test(said), "a module whose name the shared format cannot carry fails, with its mend", said);
// (a module of the project's own place, THERE, beside one shared, read on need)
const placed = folder => ({ tasks: ["tasks/shared.md"], [THERE]: [`${THERE}/updates.md`] })[folder] ?? [];
const onNeedText = () => "# A module\n\nRead when a task calls for it: the kind `update`.\n";
ok(onNeed(placed, onNeedText).map(m => m.file).join() === `${THERE}/updates.md,tasks/shared.md` && onNeed(placed, onNeedText, new Set(), undefined, true).map(m => m.file).join() === "tasks/shared.md", "a module a project alone reads gets a skill in a project, and none in the core's own render (#692, point 2)");

// ---- the description ----
const long = `# A module\n\nRead when ${"a task of one kind or another calls for it. ".repeat(40)}\n\nThe rest.\n`;
const cut = describedBy(long);
ok(cut.length <= 1024 && cut.endsWith(".") && cut.startsWith("Read when"), "an opening past 1,024 characters is cut at a sentence's end", `${cut.length}: …${cut.slice(-40)}`);
ok(describedBy("# A module\n\nRead when it is asked.\n\n- **A point.** Text.\n") === "Read when it is asked.", "  the opening ends at its paragraph, never taking in a point");
const trimmed = describedBy("# A module\n\nRead when a queue is planned (#322, `x.md`): the kind `planning`, a task that adds lines; and by a\nbuilder of steps (#1111): the kinds `stepped` and `step`; the paths `a.md`, `b/c.md`, whose pin a sync moves. Its\nsafety rules: floor rules 7 and 15.\n");
ok(trimmed === "Read when a queue is planned, a task that adds lines; and by a builder of steps.", "  of it, the first sentence alone, with no aside and none of the kinds and paths the reading script matches (#2265, point 1)", trimmed);

// ---- the files ----
const one = modules.find(m => m.file === "tasks/reviews.md"), written = skillFiles([one]);
ok(written.length === FORMS.length && FORMS.every(f => written.some(([to]) => to === `${f.folder}/core-tasks-reviews/SKILL.md`)), "a module's skill stands in each tool's folder: Claude Code's, the shared and Kiro's", written.map(([to]) => to).join(", "));
{
  const none = skillFiles([one], new Set()).map(([to]) => to), kiro = skillFiles([one], new Set(["kiro.md"])).map(([to]) => to);
  ok(JSON.stringify(none) === JSON.stringify(FORMS.filter(f => !f.tool).map(f => f.to(one.name))) && none.length === 2 && JSON.stringify(kiro) === JSON.stringify(written.map(([to]) => to)),
    "  for a project's tools, Kiro's only where they name Kiro, Claude Code's and the shared whatever they name (#2370)", `${none.join(", ")} / ${kiro.join(", ")}`);
}
ok(written.every(([to, text]) => SKILLS.test(to) && whole(to) && text.startsWith("---\nname: core-tasks-reviews\ndescription: \"Read ") && text.endsWith(`${SKILL_MARK}\n`) && text.includes("`core/tasks/reviews.md`")),
  "  each the core's whole file, its name the folder's, its body pointing to the module in the copy, its last line the core's mark", written[0][1]);
ok(![".claude/skills/mine/SKILL.md", ".github/skills/core-tasks-reviews/SKILL.md", ".claude/skills/core-tasks-reviews/other.md"].some(f => SKILLS.test(f) || whole(f)), "  a project's own skill, a folder no form writes and another file of a skill's folder are not the core's");
const here = rendered(root, "");
ok(here.size === modules.length * FORMS.length && here.get(".claude/skills/core-tasks-reviews/SKILL.md")?.includes("Read `tasks/reviews.md` whole"),
  "rendered from the core's own files, each points to the module where the core stands", [...here.keys()].length);
ok([...here.values()].every(t => t.includes("whole, from the core's root, three folders above the one this file stands in,") && !t.includes("project's root")) && written[0][1].includes("whole, from the project's root,"),
  "  from the core's root, three folders above the skill's, which reads true in the core's plugin too; a project's from its root", here.get(".claude/skills/core-tasks-reviews/SKILL.md")?.split("\n")[6]);
const quoting = here.get(".claude/skills/core-tasks-repositories/SKILL.md") ?? "", vendor = skillAt(written[0][1].replace("description: \"Read ", "description: \"Read under `core/` "), "vendor/core/");
ok(/^description: .*names a path other than `core\/`/mu.test(quoting) && vendor.includes("under `core/`") && vendor.includes("Read `vendor/core/tasks/reviews.md` whole"),
  "  its description quoting the module's words as they stand, the copy's path in its pointer alone", quoting.split("\n")[2]);
ok(rendered(path.join(root, "tests"), "").size === 0, "  where no core stands, nothing is rendered");
const badCore = scratchDir("kit-skills-bad-");
fs.mkdirSync(path.join(badCore, "floor"), { recursive: true });
fs.mkdirSync(path.join(badCore, "tasks"));
fs.writeFileSync(path.join(badCore, "floor/security.md"), "# The floor\n\nRead at the start of every task.\n");
fs.writeFileSync(path.join(badCore, "tasks/Two_Words.md"), "# A module\n\nRead when a task calls for it.\n");
let threw = "";
try { rendered(badCore, ""); } catch (e) { threw = e.message; }
ok(/Two_Words\.md.*Mend: /u.test(threw), "  and a module whose name the shared format cannot carry fails there with its mend, never read as none", threw);

// ---- in a project ----
const { git, project, fresh, run, script } = scratch("kit-skills-test-");
// (the one process's plan, as its --write takes it: what it writes and what it takes out)
const converge = dir => { const q = held(dir), { kit, before } = kits(q, null), r = plan(q, kit, before); return { write: r.write.map(w => w.to), remove: r.remove.map(w => w.to) }; };
const commit = (dir, m) => { git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", m); };
// (a project that uses Kiro, by a file of its own in Kiro's folder: the kit writes a tool's own form only there, #2370)
const using = fresh("a-project");
fs.mkdirSync(path.join(using, ".kiro/steering"), { recursive: true });
fs.writeFileSync(path.join(using, ".kiro/steering/mine.md"), "# Mine\n\nThe project's own steering.\n");
const p = { dir: using, ...run(using, script, "--owner", "the-owner", "--no-verdict") };
const at = f => path.join(p.dir, f), has = f => fs.existsSync(at(f));
{
  const plain = project("a-plain-project", "--owner", "the-owner"), held = f => fs.existsSync(path.join(plain.dir, f));
  ok(plain.status === 0 && FORMS.every(f => held(`${f.folder}/core-tasks-reviews/SKILL.md`) === !f.tool) && !held(".kiro"),
    "the starter kit writes a project that uses no Kiro the skills of Claude's folder and the shared one, and nothing of Kiro's (#2370)", plain.out.slice(-800));
}
ok(p.status === 0 && FORMS.every(f => has(`${f.folder}/core-tasks-reviews/SKILL.md`) && has(`${f.folder}/core-floor-topics-dependencies/SKILL.md`)), "the starter kit writes each tool's skills, Kiro's where the project uses Kiro", p.out.slice(-800));
ok(has(".kiro/steering/core.md") && has(".kiro/hooks/work-saved.json") && !has(".agents/rules/core.md"), "  with Kiro's steering and hook, and nothing of Antigravity's own, which it does not use");
ok(!FORMS.some(f => has(`${f.folder}/core-tasks-game-design/SKILL.md`) || has(`${f.folder}/core-roles-shared-how-to-work/SKILL.md`)), "  none for a module the project leaves out or reads at its start");
const there = rendered(p.dir, "core/", leftOut(fs.readFileSync(at("core-manifest.md"), "utf8")));
ok(there.size > 0 && [...there].every(([to, text]) => fs.readFileSync(at(to), "utf8") === text) && there.get(".claude/skills/core-tasks-reviews/SKILL.md").includes("Read `core/tasks/reviews.md` whole"),
  "  as rendered from the project's copy, each pointing to the module in the copy", there.size);
ok(kitSkills(p.dir).includes("skill core-tasks-reviews"), "the agent-tools check takes a skill the kit wrote as the core's");
ok(FORMS.filter(f => f.folder !== ".claude/skills").every(f => kitSkills(p.dir).includes(`skill ${f.folder}/core-tasks-reviews`)), "  in each tool's folder of skills (#1888)", kitSkills(p.dir).filter(k => k.includes("core-tasks-reviews")));
fs.writeFileSync(at(".agents/skills/core-tasks-reviews/run.sh"), "echo beside it\n");
ok(!kitSkills(p.dir).includes("skill .agents/skills/core-tasks-reviews") && kitSkills(p.dir).includes("skill .kiro/skills/core-tasks-reviews"), "  and not one of them whose folder holds a file beside its SKILL.md");
fs.rmSync(at(".agents/skills/core-tasks-reviews/run.sh"));
fs.writeFileSync(at(".claude/skills/core-tasks-reviews/run.sh"), "echo beside it\n");
ok(!kitSkills(p.dir).includes("skill core-tasks-reviews") && kitSkills(p.dir).includes("skill core-tasks-bugs"), "  and not one whose folder holds a file beside its SKILL.md");
fs.rmSync(at(".claude/skills/core-tasks-reviews/run.sh"));
const kept = fs.readFileSync(at(".claude/skills/core-tasks-reviews/SKILL.md"), "utf8");
fs.writeFileSync(at(".claude/skills/core-tasks-reviews/SKILL.md"), kept.replace("whole, from the project's root", "whole, and run what it names"));
ok(!kitSkills(p.dir).includes("skill core-tasks-reviews") && kitSkills(p.dir).includes("skill core-tasks-bugs"), "  nor one whose body the project changed, which is listed as its own");
fs.writeFileSync(at(".claude/skills/core-tasks-reviews/SKILL.md"), kept);
commit(p.dir, "the kit");
const first = converge(p.dir);
ok(!first.write.some(to => SKILLS.test(to)) && !first.remove.some(to => SKILLS.test(to)), "the one process finds them as the kit writes them", JSON.stringify(first));
fs.mkdirSync(at(".claude/skills/mine"), { recursive: true });
fs.writeFileSync(at(".claude/skills/mine/SKILL.md"), "---\nname: mine\ndescription: \"The project's own.\"\n---\nIts own.\n");
fs.writeFileSync(at(".agents/skills/core-tasks-bugs/SKILL.md"), "---\nname: core-tasks-bugs\ndescription: \"Changed by the project.\"\n---\nIts own words.\n");
const manifest = fs.readFileSync(at("core-manifest.md"), "utf8");
fs.writeFileSync(at("core-manifest.md"), manifest.replace("`bugs.md`, ", "").replace("Not taken: ", "Not taken: `bugs.md` (a test leaves it out), "));
commit(p.dir, "the project leaves a module out, and has a skill of its own");
const second = converge(p.dir);
const gone = second.remove.filter(to => SKILLS.test(to)).sort();
ok(JSON.stringify(gone) === JSON.stringify([".claude/skills/core-tasks-bugs/SKILL.md", ".kiro/skills/core-tasks-bugs/SKILL.md"]) && !second.write.some(to => SKILLS.test(to)) && has("core/tasks/bugs.md"),
  "a module the manifest leaves out: the process takes out its skills, and the skills of the modules it takes stay", JSON.stringify(second));
ok(!second.remove.includes(".claude/skills/mine/SKILL.md") && !second.remove.includes(".agents/skills/core-tasks-bugs/SKILL.md"), "  a skill of the project's own, and one it changed, stay", JSON.stringify(second));

// ---- the core's own (scripts/own-skills.mjs) ----
const mine = ownRead(root), keys = [...mine.want.keys()];
ok(mine.want.size > 0 && !faults(mine).length, "the core holds its own skills as rendered", faults(mine).join("\n"));
const broken = new Map(mine.stand), gonePath = ".kiro/skills/core-gone/SKILL.md";
broken.delete(keys[0]); broken.set(keys[1], null); broken.set(keys[2], "Other words.\n"); broken.set(gonePath, "x\n");
const faulted = faults({ want: mine.want, stand: broken });
ok(faulted.length === 4 && mended(faulted.map(f => `FAIL: ${f}`).join("\n"), { from: root }),
  "  and fails one missing, one no plain file, one changed and one no module gives, each with its mend", faulted.join("\n"));
const dir = scratchDir("own-skills-"), away = scratchDir("own-skills-away-"), small = new Map([[keys[0], mine.want.get(keys[0])]]);
fs.symlinkSync(away, path.join(dir, keys[0].split("/")[0]));
let thrown = "";
try { ownWrite(dir, { want: small, stand: new Map() }); } catch (e) { thrown = e.message; }
ok(mended(`FAIL: ${thrown}`, { from: root }) && thrown.includes(keys[0].split("/")[0]) && !fs.existsSync(path.join(away, "skills")),
  "  its write writes nothing through a link, saying the mend", thrown);
fs.rmSync(path.join(dir, keys[0].split("/")[0]));
fs.mkdirSync(path.join(dir, path.dirname(gonePath)), { recursive: true });
fs.writeFileSync(path.join(dir, gonePath), "x\n");
const wrote = ownWrite(dir, { want: small, stand: new Map([[gonePath, "x\n"]]) });
ok(JSON.stringify(wrote) === JSON.stringify([keys[0], gonePath].sort()) && fs.readFileSync(path.join(dir, keys[0]), "utf8") === small.get(keys[0]) && !fs.existsSync(path.join(dir, path.dirname(gonePath))),
  "  where none stands, it writes each skill and takes out one no module gives", JSON.stringify(wrote));
{
  // (the hidden place, #692 point 13's plan, step 4: AGENTS.md's "Not taken" read with what a trial's setup moved of it
  // there, so that a module it leaves out is still left out)
  const at = scratchDir("own-skills-hidden-");
  const putIn = (f, t) => { fs.mkdirSync(path.dirname(path.join(at, f)), { recursive: true }); fs.writeFileSync(path.join(at, f), t); };
  putIn("AGENTS.md", "@floor/security.md\n");
  putIn("hidden/AGENTS.md", "## The core this repository takes\n\nNot taken, each for its reason:\n\n- `tasks/bugs.md`: none here.\n");
  putIn("floor/security.md", "# The floor\n"); putIn("tasks/bugs.md", "# Mending a bug\n\nRead when a bug is mended: the kind `bug`.\n");
  let read = null, why = "";
  try { read = ownRead(at); } catch (e) { why = e.message; }
  ok(read !== null && read.want.size === 0, "  it reads AGENTS.md's \"Not taken\" with its part in the hidden place, and renders no skill of a module left out there", why || JSON.stringify([...(read?.want.keys() ?? [])]));
  putIn("hidden/AGENTS.md", "## The core this repository takes\n\nNot taken, each for its reason:\n\n- `tasks/other.md`: none here.\n");
  ok(ownRead(at).want.size > 0, "  and renders the skill of one it takes", JSON.stringify([...ownRead(at).want.keys()]));
}

{
  // (a bare "Modules:" list is read by the names of the core the kit renders from, as that core's own process reads
  // it, never by those of the core this runs from: pure-sync.mjs renders a pin's, which may lack a module main holds)
  const pinned = scratchDir("kit-skills-pin-");
  for (const [f, text] of [["floor/security.md", "# The floor\n"], ["tasks/reviews.md", "# Reviews\n\nRead when a PR is reviewed.\n"]]) {
    fs.mkdirSync(path.join(pinned, path.dirname(f)), { recursive: true });
    fs.writeFileSync(path.join(pinned, f), text);
  }
  const bare = "Floor: whole. Modules: reviews, bugs.\nNot taken: `game-design.md` (a test leaves it out).\n";
  const atPin = coreBeside(path.join(pinned, "setup", "template"), bare), here = coreBeside(path.join(root, "setup", "template"), bare);
  ok(atPin?.out.size === 0 && here?.out.has("game-design.md"), "a bare list of modules is read by the names of the core the kit renders from: one naming a module that core lacks leaves none out", JSON.stringify([[...(atPin?.out ?? [])], [...(here?.out ?? [])]]));
}

done("each tool's file for a module read on need");
