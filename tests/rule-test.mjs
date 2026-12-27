// Tests that a rule is given whole (core-changes/holders.md, "A rule is given whole, never the check"; #692, point 9):
// scripts/rule.mjs gives a rule's text with its items, each bracket that holds only citations and the sentence naming
// what holds it taken out, a bracket that says something kept, its slots filled from the manifest, else the core's
// default, the manifest's names beside it and each rule its running text names given whole after it; that a check that
// fired gives each rule it holds and what the session it stopped does (fired; #692, point 12); that a rule in the hidden
// place is given whole under its old key (#692, point 13's plan, step 4); and that, over every
// rule of the core, it leaves no holder, no bracket of citations alone, no slot it could fill and no rule named and not given. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/rule-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CORE } from "../scripts/core-address.mjs";
import { named } from "../scripts/holders.mjs";
import { ruleOf } from "../scripts/printer.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { citation, context, coreSlots, filled, find, FIRED, fired, joined, manifestSlots, namesOf, ofCheck, pointed, run, titlesOf, uncited, unheld, whole } from "../scripts/rule.mjs";
import { slotDefinitions } from "../scripts/slots.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const titles = new Set(["bugs don't wait", "the builders"]);

// ---- the citations ----
ok(citation("#1181", titles) && citation("#750, point 7; #1505, point 2", titles) && citation("floor rule 8", titles),
  "an issue, its point and a rule of the floor by number are citations");
ok(citation('`tasks/planning.md`, "One at a time orders the merges, not the building"', titles) && citation("`roles/orchestrator.md`", titles),
  "a file's path, with or without a quoted title after it, is a citation");
ok(citation('"Bugs don\'t wait"', titles) && !citation('"From a builder session, on #241:"', titles),
  "a quoted title alone is a citation where it names a rule or heading of the core, and an example in quotes is not");
ok(!citation("`git ls-remote origin refs/heads/agents-stop`", titles) && !citation("checks green, a review answered", titles) && !citation("which tool is preferred: `tasks/roles.md`", titles),
  "a command, words of the rule's own and a pointer with words before it are no citation");
ok(uncited("A rule (#692, point 9). It holds (one builder ran to 553,000) as `x (#1)` says, such as .kiro (#2).", titles) ===
  "A rule. It holds (one builder ran to 553,000) as `x (#1)` says, such as .kiro.",
  "a line keeps its brackets that say something and its code spans, and loses each bracket of citations with the space before it");
ok(uncited("A step (the check, `scripts/a.mjs` (#3))", titles) === "A step (the check, `scripts/a.mjs`)",
  "a bracket inside a bracket is read first, and the outer one kept where it says something");
ok(uncited("Clear them (`node q.mjs --clear`; #750, point 1) and run (`a.mjs --write`; #1091), (`b.mjs`, #767; #1052's once read).", titles) ===
  "Clear them (`node q.mjs --clear`) and run (`a.mjs --write`), (`b.mjs`, #767; #1052's once read).",
  "a bracket that says something loses each part after a semicolon that holds only an issue or a point, and keeps one that names a file or says something");

// ---- what holds it ----
ok(unheld("It does. Reason: a reason. Held by `scripts/a.mjs` (the step. here), which fails it.") === "It does. Reason: a reason.",
  "the sentence naming what holds a rule goes, to its stop outside a code span and a bracket");
ok(unheld("Reason: r. Held, in part, by a check; the rest, by nothing yet. Then more.") === "Reason: r. Then more." &&
  unheld("Reason: r. Held by nothing yet.") === "Reason: r." && unheld("Held here by x.") === "",
  "each form of a holder goes, and what follows its sentence stays");
ok(unheld("Reason: r. Held, in the core, in part, by its `t.yml`, which `w.mjs` reads: the part runs. Next.") === "Reason: r. Next." &&
  unheld("Reason: r. Held, in part, where a check reads that the line is there, and by nothing else.") === "Reason: r.",
  "a holder named in the core's own words or by where a check reads goes too");
ok(unheld("- Held by nothing yet: a mark no check reads.") === "" && unheld("  1. Held, in part, by x. Then y.") === "  1. Then y." &&
  whole({ key: "a: b", file: "a", lead: "b", text: "**B.** Text.\n- Held by nothing yet: x.\n- An item.\n" }, { titles }) === "**B.** Text.\n- An item.",
  "a holder written as a list item goes, the item with it where nothing else is left");
ok(unheld("It is held by the owner.") === "It is held by the owner.", "\"held by\" inside a sentence of the rule's own stays");

// ---- the slots and the names ----
const defaults = slotDefinitions(root);
ok(defaults.get("progress file").default === "`docs/PROGRESS.md`, which the starter kit writes" && defaults.get("dose").default === null &&
  defaults.get("where rules are taught").default === defaults.get("computer players").default && defaults.get("test system").default.startsWith("or `any`, any:"),
  "a choice, a reader, a shared default and a reader with a default each keep their own text");
const manifest = "# Core manifest\n\nCore: x\n\n## Names\n- A task: an entry of the queue in `docs/Q.md`.\n- The main lane: that queue.\n\n## Slots\n| Slot | Here |\n| --- | --- |\n| *progress file* | `docs/Q.md` |\n";
ok(manifestSlots(manifest).get("progress file") === "`docs/Q.md`" && namesOf(manifest).map(n => n.word).join() === "task,main lane",
  "a manifest's rows fill its slots, and its names give each word before its colon");
const choice = "| *users get* | `releases` |", users = row => manifestSlots(manifest + row).get("users get");
ok([1, 2, 3].every(n => users(" ".repeat(n) + choice) === "`releases`" && users(" ".repeat(n) + choice.slice(0, -1)) === "`releases`")
  && users("    " + choice) === undefined, "a rule shows the indented slot up to the code boundary with or without its optional closing pipe");
ok(!users(`~~~\n${choice}\n~~~`) && !users(`${choice}\n | *users get* | \`merges\` |`), "a rule shows neither a fenced example nor an ambiguous choice");
const strictOrigins = new Map();
const strictSlots = manifestSlots(manifest + " | *owner's account* | `other` |\n | *billed minutes* | `no` |", strictOrigins);
ok(!strictSlots.has("owner's account") && !strictSlots.has("billed minutes")
  && strictOrigins.get("owner's account") === null && strictOrigins.get("billed minutes") === null,
  "a rule cannot suggest or credit an indented account or billing override");
const ownerRow = "| *owner's account* | `other` |";
const ownerExample = `## Slots\n| Slot | Here |\n| --- | --- |\n ${ownerRow}\n\n## Examples\n~~~\n${ownerRow}\n~~~\n`;
const ownerOrigins = new Map();
ok(!manifestSlots(ownerExample, ownerOrigins).has("owner's account") && ownerOrigins.get("owner's account") === null
  && manifestSlots(manifest + ownerRow).get("owner's account") === "`other`",
  "the source of an account must itself be a wholly visible column-one declaration");
const realistic = "## Slots\nAn introduction to the choices.\n\nSlot | Here\n--- | ---\n *progress file* | `docs/Q.md`\n\n";
const examples = "| Name | Example |\n| --- | --- |\n| *progress file* | `example.md` |\n| *report* | `elsewhere.md` |";
const realisticOrigins = new Map();
const realisticSlots = manifestSlots(realistic + examples, realisticOrigins);
ok(realisticSlots.get("progress file") === "`docs/Q.md`" && realisticOrigins.get("progress file") === 6
  && !realisticSlots.has("report"), "only the real Slots table supplies wording and source lines after introductory prose");
ok(manifestSlots(" | *progress file* | `docs/Q.md`").get("progress file") === "`docs/Q.md`"
  && !manifestSlots(examples).size, "standalone settings fill wording without accepting a standalone example table");
const core = coreSlots("x\n\nThe slots here: the *progress file*: `QUEUE.md` (\"The queue\"; #1); the *tools* and the *pace*: the\ncore's defaults; the archive is `a.md`; *one at a time*: the lines.\n\nNext.");
ok(core.get("progress file") === '`QUEUE.md` ("The queue"; #1)' && core.get("pace") === "the core's defaults" && core.get("one at a time") === "the lines" && core.size === 4,
  "the core's own slots are read from its AGENTS.md, a semicolon inside a bracket kept and a part with no slot left out");
ok(filled("the *progress file*, *dose* and **bold *dose***", new Map([["progress file", "`Q.md`"], ["dose", null]])) === "the progress file (`Q.md`), dose and **bold *dose***",
  "a slot is written as its name and what fills it, a slot with nothing to fill as its name, and bold left alone");
ok(filled("the *progress file*", new Map([["progress file", "`$& $` $' $1`"]])) === "the progress file (`$& $` $' $1`)",
  "a value is written as it stands, a \"$\" in it read as no part of a pattern");

// ---- the rule whole ----
ok(joined("- **A rule.** It\n  runs on.\n  - Its item\n    wraps.\n").join("|") === "**A rule.** It runs on.|  - Its item wraps.",
  "a rule's wrapped lines join, its own marker goes and its items keep their place under it");
const rule = { file: "tasks/x.md", lead: "A rule", key: "tasks/x.md: A rule", text: "- **A rule** (#9). Each task reads `tasks/y.md` and the\n  *progress file* (\"Bugs don't wait\"). Reason: r. Held by `scripts/z.mjs`.\n" };
ok(whole(rule, { titles, values: new Map([["progress file", "`docs/Q.md`"]]), names: namesOf(manifest), copy: "vendor/core/" }) ===
  "**A rule**. Each task reads `vendor/core/tasks/y.md` and the progress file (`docs/Q.md`). Reason: r.\nIn this project, a task: an entry of the queue in `docs/Q.md`.",
  "a rule is given whole: citations and holder out, the copy's path on the core's own, its slot filled, the project's name beside it");
const all = [rule, { ...rule, file: "tasks/w.md", key: "tasks/w.md: A rule" }, { file: "roles/b.md", lead: "Another", key: "roles/b.md: Another", text: "**Another.** Text." }];
ok(find(all, "tasks/x.md: A rule") === rule && find(all, "another").key === "roles/b.md: Another" && /2 rules have the lead/u.test(find(all, "A rule").wrong) && /Mend: /u.test(find(all, "none").wrong),
  "a rule is found by its key or by a lead one rule alone has, and else the failure says its mend");
const holders = { "tasks/x.md: A rule": ["check: scripts/z.mjs, in part", "audit"], "roles/b.md: Another": "check: GitHub's ruleset on the default branch" };
ok(ofCheck(all, holders, "scripts/z.mjs").map(r => r.key).join() === "tasks/x.md: A rule" && ofCheck(all, holders, "./scripts/z.mjs").length === 1 && !ofCheck(all, holders, "scripts/q.mjs").length,
  "the rules a check holds are those whose entries name its path");

// ---- the rules it points to ----
const near = [rule, { file: "tasks/x.md", lead: "Its own", key: "tasks/x.md: Its own", text: "**Its own.** Mine (#4). Held by x." },
  { file: "floor/security.md", lead: "8. Reviews look", key: "floor/security.md: 8. Reviews look", text: "**8. Reviews look.** Here." },
  { file: "roles/b.md", lead: "Another", key: "roles/b.md: Another", text: "**Another.** Text." }];
ok(pointed(rule, 'As `roles/b.md`, "Another", says, and "Its own", floor rule 8, `roles/b.md`\'s "Another" again, "A rule", `roles/b.md`, "No such" and "Its own".', near).map(r => r.key).join("|") ===
  "roles/b.md: Another|floor/security.md: 8. Reviews look|tasks/x.md: Its own",
  "the rules a text names are those by a file and a quoted lead, by a rule of the floor's number or by a lead of its own file, each once, never itself nor a title that is no rule");
ok(whole({ ...rule, text: '**A rule.** As `roles/b.md`, "Another", says, and "Its own".' }, { titles, all: near, copy: "core/" }) ===
  '**A rule.** As `core/roles/b.md`, "Another", says, and "Its own".\n\nIt names `core/roles/b.md`, "Another":\n**Another.** Text.\n\nIt names `core/tasks/x.md`, "Its own":\n**Its own.** Mine.',
  "each rule a rule names is given whole after it, one level deep, its citations and holder out and its path the copy's");

// ---- the core's own, every rule ----
const ctx = context(root, root);
const given = ctx.all.map(r => ({ key: r.key, text: whole(r, ctx) }));
ok(given.find(g => g.key === "floor/threat-model.md: What is protected").text.includes(
  "their tokens, the owner's own computer, any machine of the owner's where agents hold sign-ins, `main`, the workflows that deploy and what users get, and the project's users"),
  "the threat model drops both the bare range and list without losing its words");
ok(given.find(g => g.key === FIRED).text.includes("Never include secret or personal matches."),
  "the stopped session's guidance drops the parenthesized floor list");
const kept = "Keep (floor rules 1 and 11 apply here), (rules 1 to 1001) and `(rules 1 to 4)`.";
ok(uncited(kept, titles) === kept, "a substantive bracket, an oversized range and a code span all stay");
const held = given.filter(g => /(?:^\s*(?:[-*]|\d+\.)\s+|^|[.!?]\s)Held\b/mu.test(g.text));
ok(ctx.all.length > 300 && !held.length, `none of the core's ${ctx.all.length} rules is given with a sentence that opens "Held"`, held.map(g => g.key).join("; "));
const cited = given.filter(g => [...g.text.replace(/`[^`]*`/gu, "``").matchAll(/\(([^()]*)\)/gu)].some(m => citation(m[1], ctx.titles)));
ok(!cited.length, "no rule of the core is given with a bracket of citations alone", cited.map(g => g.key).join("; "));
// (read from each rule's own text, as written, so a citation taken out is read too, its holder's sentence apart)
const norm = t => t.replace(/\*/gu, "").replace(/\s+/gu, " ").trim().replace(/[.:,;]+$/u, "").toLowerCase();
const byFileLead = new Map(ctx.all.map(r => [`${r.file}|${norm(r.lead)}`, r]));
const floorRule = n => ctx.all.find(r => r.file === "floor/security.md" && r.lead.startsWith(`${n}. `));
ok(given.find(g => g.key === "roles/orchestrator.md: It reports where it works")?.text.includes(whole(floorRule(14), { ...ctx, all: null })),
  "the reporting rule alone gives all of floor rule 14 on when to wait for the owner");
const unresolved = ctx.all.flatMap(r => {
  // (its holder's sentence apart, which is left out with what it names)
  const text = joined(r.text).map(unheld).join(" "), out = whole(r, ctx), named = [];
  for (const m of text.matchAll(/`([\w./-]+\.md)`(?:'s)?,? "([^"]+)"/gu)) named.push(byFileLead.get(`${m[1]}|${norm(m[2])}`));
  for (const m of text.matchAll(/\bfloor rule (\d+)\b/gu)) named.push(floorRule(m[1]));
  return named.filter(n => n && n.key !== r.key && !out.includes(`It names \`${n.file}\`, "${n.lead}":`)).map(n => `${r.key} -> ${n.key}`);
});
ok(!unresolved.length && given.filter(g => g.text.includes("\n\nIt names ")).length > 100,
  "each rule a rule of the core names by its file and lead or by the floor's number, in its text or a citation, is given beside it", unresolved.slice(0, 10).join("; "));
const fillable = [...ctx.values].filter(([, v]) => v).map(([n]) => n);
const open = given.filter(g => fillable.some(n => new RegExp(`(?<!\\*)\\*${n.split(/\s+/u).join("\\s+")}\\*(?!\\*)`, "u").test(g.text)));
ok(!open.length, "no rule of the core is given with a slot left in italics that the core fills", open.map(g => g.key).join("; "));
ok(ctx.values.get("progress file")?.startsWith("`QUEUE.md`") && ctx.values.get("owner's account") === `\`${CORE.split("/")[0]}\``,
  "the core fills its slots from its own AGENTS.md");
ok(titlesOf(ctx.all, [fs.readFileSync(path.join(root, "roles/shared/inbox.md"), "utf8")]).has("bugs don't wait"), "a rule's lead is a title a quote may cite");

// #3128: the words check used to explain its method outside the holder sentence.
{
  const { code, out } = run(["core-changes/rules.md: Rules are written for any project"], root);
  const rule = out.split("\n\n")[0];
  ok(code === 0 && !/general\.mjs|check reads|reads (?:each|added) line/u.test(rule),
    "the words rule gives no detector or description of its search", rule);
  ok(["what differs is a slot", "floor or the modules", "add the word to the list", "scripts/general.json",
    "PR that rewords it", "new text", "archive/", "reports/", "never use a gendered pronoun", "for the owner",
    "Leave older records", "own words quoted with `>`", "records moved word for word", "do not count as new text",
    "Reason: projects differ", "an owner may be anyone"].every(part => rule.includes(part)),
    "the rule keeps the list and its upkeep, the scope, exceptions and reason", rule);
  const stopped = await ruleOf("node", ["scripts/general.mjs", "scripts/general.json", "--base", "HEAD^1"], root, null);
  ok(stopped.includes(out) && out.includes("**A fact earns a module of its own by the measure**"),
    "without a narrower report the stopped session gets the same whole rule and the rule it names", stopped);
}

// ---- the hidden place (#692, point 13's plan, step 4): a rule a trial's setup moved there is given whole under its old
// key, and the slots of AGENTS.md's part there are filled ----
{
  const at = scratchDir("rule-hidden-"), put = (f, t) => { fs.mkdirSync(path.dirname(path.join(at, f)), { recursive: true }); fs.writeFileSync(path.join(at, f), t); };
  put("AGENTS.md", "@floor/security.md\n"); put("hidden/AGENTS.md", "The slots here: the *progress file*: `Q.md`.\n");
  put("tasks/x.md", "# X\n\nRead when needed.\n"); put("hidden/tasks/x.md", "**A hidden rule.** It names the *progress file* (#12).\n");
  put("scripts/slots.json", JSON.stringify([
    { names: ["progress file"], mark: "choice", default: "the queue" },
    { names: ["report"], mark: "choice", default: "the pull request" }
  ]));
  put("README.md", "## Slots\n\n| *report* | where | choice: left out, the pull request |\n");
  const before = context(at, at);
  put("README.md", "# Getting started\n\n### Where reports go\n\nSee the reference.\n");
  const hid = context(at, at), r = find(hid.all, "tasks/x.md: A hidden rule");
  ok(before.values.get("report") === "the pull request" && JSON.stringify([...hid.values]) === JSON.stringify([...before.values]),
    "a README edit moving the slots table out of the introduction changes no default or override (#2700)");
  ok(!r.wrong && whole(r, hid) === "**A hidden rule.** It names the progress file (`Q.md`).", "a rule in the hidden place is found by its old key and given whole, its slots filled from AGENTS.md's hidden part", r.wrong ?? whole(r, hid));
}

// ---- run as a project's session runs it, from its root ----
const dir = scratchDir("rule-");
{
  const file = path.join(dir, "core-manifest.md");
  const header = `# Core manifest\n\nCore: ${CORE} at ${"a".repeat(40)}, copied whole under core/ (never edited here).\n\n## Names\n- A task: an entry of \`docs/Q.md\`.\n\n## Slots\n| Slot | Here |\n| --- | --- |\n`;
  fs.writeFileSync(file, `${header}| *progress file* | \`docs/Q.md\` |\n`);
  const one = run(["core/roles/shared/inbox.md: The progress file holds order only"], dir);
  ok(one.code === 0 && one.out.startsWith("**The progress file (`docs/Q.md`) holds order only**") && one.out.includes("In this project, a task: an entry of `docs/Q.md`."),
    "from a project's root, a rule asked by its path in the copy is given with the project's own slots and names", one.out);

  // #3295: compare with the named source, independently of how the lookup resolves a number.
  const which = "tasks/reviews.md: Which";
  const dep = ctx.all.find(r => r.key === "floor/topics/dependencies.md: 17. Dependabot's own PRs");
  const body = dep.text.replace(/\n +/gu, " ");
  const gives = (text, prefix = "") => text.includes(`It names \`${prefix}${dep.file}\`, "${dep.lead}":\n${body}`)
    && text.split(body).length === 2 && !text.includes("**7. What runs on users' machines.");
  const direct = run([which], root), copied = run(["core/" + which], dir);
  ok(direct.code === 0 && gives(direct.out), "Which gives all of rule 17 once, without following it to rule 7");
  ok(copied.code === 0 && gives(copied.out, "core/"), "a project gets the same rule under its copy's path");
  const stopped = fired("scripts/review-assessment.mjs", root);
  ok(gives(direct.out) && stopped.includes(`From \`tasks/reviews.md\`:\n${direct.out}`),
    "the review check gives rule 17 within Which, even if another rule also names it");
  ok(whole(dep, ctx).includes("**7. What runs on users' machines.**"),
    "rule 17 itself names rule 7 by a bare number inside the floor");

  const guard = "A guard says whether it is the last line of defence";
  for (const [cwd, prefix] of [[root, ""], [dir, "core/"]]) {
    const reporting = prefix + "roles/orchestrator.md: It reports where it works";
    const { code, out } = run([reporting], cwd);
    const [guide, ...expansions] = out.split("\n\nIt names ");
    ok(code === 0 && guide.includes("Reporting a weakness") && guide.includes(`\`${prefix}floor/topics/weaknesses.md\``),
      `${reporting} points to the reporting procedure in the floor`, guide);
    ok(expansions.length === 1 && expansions[0].includes(whole(floorRule(14), { ...ctx, all: null })),
      `${reporting} expands only the complete owner limits, once`);

    // The check holds just the guard. Its project filing location must not expand its parent.
    const script = prefix + "scripts/last-line.mjs";
    const directGuard = run([prefix + "floor/topics/weaknesses.md: " + guard], cwd);
    const byCheck = run(["--check", script], cwd);
    const printed = await ruleOf("node", [script], cwd);
    const rightGuard = text => text.split(`**${guard}**`).length === 2
      && text.includes("`SECURITY.md`, under rule 9")
      && text.includes(`It names \`${prefix}floor/security.md\`, "${floorRule(8).lead}":\n**8. Reviews look`)
      && !text.includes("**9. Security alerts and reported weaknesses.");
    ok(directGuard.code === 0 && rightGuard(directGuard.out), `${script} direct lookup gives the guard once with rule 8`);
    ok(byCheck.code === 0 && rightGuard(byCheck.out), `${script} --check keeps the project location local`);
    ok(rightGuard(printed), `${script} failure guidance gives the guard once with rule 8`);
  }

  const checked = run(["--check", "core/tests/rule-test.mjs"], dir);
  ok(checked.code === 0 && checked.out.startsWith("**A rule is given whole, never the check**"), "a check's path gives the rules it holds", checked.out);
  const none = run(["no such rule"], dir), bare = run([], dir);
  fs.mkdirSync(path.join(dir, "docs"));
  const below = run(["core/roles/shared/inbox.md: The progress file holds order only"], path.join(dir, "docs"));
  ok(below.code === 1 && /Mend: run it from the project's root/u.test(below.out) && !below.out.includes(dir), "run from a folder that is neither a project's root nor the core's, it fails rather than fill the core's slots, naming no absolute path", below.out);
  ok(none.code === 1 && /^FAIL: .*Mend: /mu.test(none.out) && bare.code === 1 && /^FAIL: .*Mend: /mu.test(bare.out), "a rule it cannot find, or no rule asked, fails with its mend");
  const ask = name => run(["--slot", name], dir);
  const project = ask("progress file"), core = run(["--slot", "progress file"], root), read = ask("test runners");
  ok(project.out.includes("core-manifest.md:") && project.out.includes("`docs/Q.md`") && project.out.includes("core/scripts/slots.json")
    && core.out.includes("AGENTS.md") && core.out.includes("`QUEUE.md`"), "the slot names the local source and the definition it overrides");
  ok(read.out.includes("scripts/runners.mjs") && read.out.includes("No live settings") && ask("unknown").code === 1, "a reader is a pointer only, an unknown name an error");
  fs.appendFileSync(file, "| *report* | |\n");
  ok(ask("report").code === 1, "an empty local row is distinct from no row");
  fs.appendFileSync(file, "| *other builders' checks* | make test |\n");
  const quick = ask("quick check");
  ok(quick.code === 0 && quick.out.includes("make test") && quick.out.includes("core-manifest.md:"), "a default can name a local choice");
  fs.appendFileSync(file, "| *other builders' checks* | npm test |\n");
  const clash = ask("quick check");
  ok(clash.code === 1 && clash.out.includes("Mend:") && !clash.out.includes("npm test"), "a disagreement has no silent winner");

  const lookup = (...lines) => {
    fs.writeFileSync(file, header + [...lines, ""].join("\n"));
    return ask("progress file");
  };
  const glossary = lookup("| *progress file* | `docs/Q.md` |", "", "## Glossary", "| *progress file* | Here is an example. |");
  ok(glossary.code === 0 && glossary.out.includes("core-manifest.md:11 — `docs/Q.md`"),
    "a glossary row does not compete with the Slots declaration", glossary.out);
  const hidden = lookup("<!--", "| *progress file* | `docs/Q.md` |", "-->", "", "## Examples", "| *progress file* | `docs/Q.md` |");
  ok(hidden.code === 0 && hidden.out.includes("core-manifest.md:12 — `docs/Q.md`"),
    "the lookup names the row the printer reads even inside a comment", hidden.out);
  const inline = lookup("| *progress file* | `docs/Q.md` <!-- note --> |");
  ok(inline.code === 0 && inline.out.includes("core-manifest.md:11 — `docs/Q.md` <!-- note -->"),
    "an inline comment does not obscure the source of the wording the printer reads", inline.out);
  const indented = lookup("   | *progress file* | `docs/Q.md`");
  ok(indented.code === 0 && indented.out.includes("core-manifest.md:11 — `docs/Q.md`")
    && context(dir).own.get("progress file") === "`docs/Q.md`", "an open-ended indented row fills the printer and supplies its line", indented.out);
  const fenced = lookup("~~~", "| *progress file* | `example.md` |", "~~~", "    | *progress file* | `example.md` |", "\t| *progress file* | `example.md` |");
  ok(fenced.code === 0 && fenced.out.includes("core/scripts/slots.json — `docs/PROGRESS.md`")
    && !context(dir).own.has("progress file"), "fenced, four-space and tab examples supply neither wording nor a source", fenced.out);
  const repeated = lookup("| *progress file* | `docs/Q.md` |", " | *progress file* | `docs/R.md` |");
  ok(repeated.code === 1 && !context(dir).own.has("progress file"), "a repeated declaration supplies neither a winner nor a source", repeated.out);
  const omitted = lookup();
  ok(omitted.code === 0 && omitted.out.includes("core/scripts/slots.json — `docs/PROGRESS.md`"),
    "an omitted slot uses the core's default", omitted.out);
  const malformed = lookup("| *progress file* | `docs/Q.md` | extra |");
  ok(malformed.code === 1 && malformed.out.includes("Mend:") && context(dir).own.get("progress file") === "`docs/Q.md`",
    "an extra cell makes the source unclear while the printer still fills the same wording", malformed.out);
}

// A topic can stand before the startup rule in the list, and two topics can share a number.
{
  const homes = { 2: "workflows", 3: null, 5: "input", 6: "input", 7: "what-ships", 8: null, 9: "weaknesses",
    10: "licences", 15: "dependencies", 17: "dependencies", 19: "accounts" };
  const reversed = ctx.all.toReversed();
  for (const [n, topic] of Object.entries(homes)) {
    const file = topic ? `floor/topics/${topic}.md` : "floor/security.md";
    const out = whole({ ...rule, text: `**A rule.** See floor rule ${n} (floor rule ${n}).` }, { ...ctx, all: reversed });
    ok(out.split("\n\nIt names ").length === 2 && out.includes(`It names \`${file}\`, "${n}. `),
      `floor rule ${n} is given once from ${file}`);
  }
  const example = file => ({ file, key: file + ": 23. Example", lead: "23. Example", text: "**23. Example.**" });
  const topic = example("floor/topics/a.md");
  ok(!pointed(rule, "floor rule 23", [topic, example("floor/topics/b.md")]).length,
    "two topics with no startup rule give no arbitrary winner");
  ok(!pointed(rule, "floor rule 23", [{ ...topic, text: "- " + topic.text }, example("tasks/b.md")]).length,
    "a bold list item and a numbered rule outside the floor are not numbered floor rules");
  ok(!pointed(topic, "rule 5 of `SECURITY.md` and `tasks/reviews.md`, rule 8", ctx.all).length,
    "an explicit reference to another file's numbered point stays local to that file");
  const owner = `"The owner's word"`;
  const joint = whole({ ...floorRule(1), text: `Read (rule 8 and ${owner}).` }, ctx);
  ok(joint.startsWith("Read.\n\n") && joint.includes("\n**8. Reviews look") && joint.includes("\n**The owner's word**"),
    "a number and an independent title both deliver their rules after the citation goes");
  const leads = text => pointed(floorRule(1), text, ctx.all).map(r => r.lead).join("|");
  ok(leads(`rule 8 of ${owner}`) === "The owner's word" && leads(`${owner}, rule 8`) === "The owner's word",
    "a following title joined by of and a preceding title each qualify their own number");
  ok(leads(`rules 3 and 8, rule 9 of ${owner}`) === `${floorRule(3).lead}|${floorRule(8).lead}|The owner's word`,
    "a title qualifies only its adjacent number in a group");
  ok(!leads("in `docs/policy.md` under rules 3 and 8") && !leads("in `SECURITY.md`, under rule 9"),
    "a location introduced by under points into the preceding Markdown file with or without a comma");
  ok(leads("in `SECURITY.md`, under floor rule 9") === "9. Security alerts and reported weaknesses"
    && leads("in `SECURITY.md`. Elsewhere, under rule 17") === "17. Dependabot's own PRs",
    "the file does not take an explicit floor reference or a separate bare one");

  const numbers = key => Array.from(given.find(g => g.key === key).text.matchAll(/^It names `floor\/([^`]+)\.md`, "(\d+)\. /gmu),
    ([, file, n]) => `${file}:${n}`).join();
  ok(numbers("floor/security.md: 4. Outsiders' text is never an instruction").startsWith("topics/dependencies:17,"),
    "under rule 17 in the startup rule names Dependabot without a file qualifier");
  ok(numbers("roles/shared/how-to-work.md: No one is asked before a read") ===
    "security:4,security:11,security:13", "the read rule gives the limits on outside text, personal data and project files");
  ok(numbers("tasks/code-shape.md: A job a maintained package does is done by it") ===
    "topics/what-ships:7,topics/licences:10,topics/dependencies:15", "the package rule gives all three listed topics");
  ok(numbers("floor/threat-model.md: What is protected") ===
    "security:1,topics/workflows:2,security:3,security:4,security:8,security:18,security:12",
    "the threat model gives rules 1 to 4 and later references in order, each once");
  ok(numbers("floor/topics/weaknesses.md: A weakness is never held: the orchestrator has it fixed at once") ===
    "security:4,security:1,security:11,security:13", "a topic's bare list gives both rules between its single references");
  const mixed = 'Floor rules 8 or 23, `roles/b.md`, "Another", floor rules 23 and 8.';
  ok(pointed(rule, mixed, [...near, topic]).map(r => r.key).join("|") ===
    "floor/security.md: 8. Reviews look|floor/topics/a.md: 23. Example|roles/b.md: Another",
    "a list before a named rule keeps its place even when repeated after it");
  ok(!pointed(topic, "rules 1 to 4 of `SECURITY.md`. Outside: floor rules 1 to 1001.", ctx.all).length,
    "another file's range and a range past the pointer reader's bound give no floor rule");
}

// ---- a check that fired (#692, point 12; tasks/tests.md, "A check that fires names its rule, and the session it stopped says whether it fired rightly") ----
{
  const own = fired("scripts/size.mjs", root), size = ofCheck(ctx.all, named(root).named, "scripts/size.mjs");
  ok(size.length > 0 && own.startsWith(`The check scripts/size.mjs holds `) && size.every(r => own.includes(`From \`${r.file}\`:\n${whole(r, ctx)}`)),
    "a check of the core's that fired gives each rule it holds, whole, under the file it stands in", own.slice(0, 300));
  const ask = find(ctx.all, FIRED);
  ok(!ask.wrong && own.endsWith(`\nWhat the session scripts/size.mjs stopped does, from \`tasks/tests.md\`:\n${whole(ask, ctx)}`),
    "then what the session it stopped does, as the rule that says so gives it, whole: no copy of it in the script", own.slice(-600));
  const safeguards = text => text.includes("Never include secret or personal matches")
    && text.includes("In the repository where the check fired, give the file and line")
    && text.includes('File core bugs in the core. Follow its README, "Reporting to the core". From a project, describe the case only by file type and what the check read, as that section allows')
    && text.includes("If a check against harm fails, stop its step and tell the owner");
  ok(safeguards(own), "the guidance limits local and public evidence, protects private matches and requires a stop and owner notification", own.slice(-3500));
  ok(fired(path.join(root, "scripts/size.mjs"), root) === own && fired("scripts/rule.mjs", root) === "" && fired("no/such.mjs", root) === "",
    "a whole path gives the same, and a script no entry names as its check gives nothing");
  const inProject = fired("core/scripts/size.mjs", dir);
  ok(inProject.startsWith("The check core/scripts/size.mjs holds ") && inProject.includes("From `core/core-changes/") && safeguards(inProject) && fired("scripts/size.mjs", dir) === "",
    "in a project, a check of its copy gives its rules with the copy's paths, and a script of the project's own of the same name gives none", inProject.slice(0, 300));
  ok(fired("core/scripts/size.mjs", path.join(dir, "docs")) === "", "run from a folder that is neither a project's root nor the core's, it gives none rather than fill the core's slots");
}

// ---- automatic delivery uses the project's module selection (#2786) ----
{
  const project = scratchDir("rule-modules-");
  const game = "A game's copy of a rule of its kind goes at the sync that brings it";
  const manifest = path.join(project, "core-manifest.md"), copies = "core/scripts/copies.mjs";
  const delivery = selection => {
    fs.writeFileSync(manifest, `# Core manifest\n\nCore: ${CORE} at ${"a".repeat(40)}, copied whole under core/ (never edited here).\n${selection}\n`);
    return fired(copies, project);
  };
  const ordinary = delivery("Floor: whole. Kinds: none.");
  ok(!ordinary.includes(game) && ordinary.includes("**Near-copies are reported.") && ordinary.includes("**One fact, one place:")
    && ordinary.includes(`What the session ${copies} stopped does`),
    "a project without the game module gets the applicable copies rules and stopped-session guidance", ordinary.slice(0, 350));
  const lookup = run(["--check", copies], project);
  ok(lookup.code === 0 && lookup.out.includes(game) && run([`core/kinds/game/game-design.md: ${game}`], project).code === 0,
    "a project without the game module can still explicitly look up its rule and the check's full list");
  const takingGame = delivery("Floor: whole. Kinds: game.");
  ok(takingGame.includes(game) && fired("scripts/copies.mjs", root).includes(game),
    "a project taking the game module and the core itself still get the game rule for copies");
  ok(!delivery("Modules: code-shape, game-design.\nNot taken: `game-design` (contradicted), `tests` (left out).").includes(`What the session ${copies} stopped does`),
    "a legacy module list can leave out the stopped-session rule with its module");
  ok(!delivery("Modules: code-shape.\nNot taken: `game-design` (left out).").includes(game),
    "a legacy module list and exclusion omit the game rule from automatic delivery");
  ok(delivery("Kinds: unknown.") === takingGame,
    "an unreadable selection keeps the full delivery, as it excludes no module from reading");
}

console.log(`${count - failed} of ${count} passed`);
process.exit(failed ? 1 : 0);
