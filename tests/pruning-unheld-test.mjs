// Tests of the rules with no holder in the pruning's list (pruning-list.mjs; core-changes/holders.md, "Rules are pruned by their numbers";
// #545, with #887's forms beside each proposal): they lead the list, each with its proposal and the form a check could hold.
// Split from tests/pruning-test.mjs (#895). Node's own modules only.
//
//   node tests/pruning-unheld-test.mjs
import fs from "node:fs";
import path from "node:path";
import { MARKS, formsMend, list, readUnheld } from "../scripts/pruning-list.mjs";
import { entryFile } from "../scripts/holder-form.mjs";
import { counts, holders } from "../scripts/holders.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { R, still, loud, floor, own, numbers, named, p, cases } from "../scripts/pruning-scratch.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

const flatText = v => typeof v === "string" && v.trim() !== "";
const rec = (...ps) => ({ prunings: ps });
const steps = { ".github/workflows/tests.yml": [{ name: "A and B", run: "node scripts/a.mjs && node scripts/b.mjs" }, { name: "Its test", run: "node scripts/a-test.mjs" }], ".github/workflows/own.yml": [{ name: "C", run: "node scripts/c.mjs" }, { name: "D", run: "node scripts/d2.mjs" }] };

// ---- the rules with no holder lead the list (#545) ----
const bare = R("tasks/e.md", "Bare"), early = R("roles/shared/e.md", "At start"), floorBare = R("floor/security.md", "3. Bare"), unproposed = R("tasks/e.md", "Unproposed");
const proposals = { [bare.key]: { mark: "goes", why: "no breach recorded", noForm: "its breach is in what a session says" }, [early.key]: { mark: "check", by: "#9", why: "a script reads it" },
  [floorBare.key]: { mark: "goes", why: "it costs much", form: "a script reads the file" }, [loud.key]: { mark: "move", why: "held now" }, "tasks/gone.md: Gone": { mark: "case", why: "gone" } };
const led = list({ all: [still, bare, early, floorBare, unproposed, loud], named, numbers, record: rec(...p), cases, steps, starts: new Set([still.key, early.key]), joined: () => 40,
  none: [bare.key, early.key, floorBare.key, unproposed.key], proposals });
const at = k => led.findIndex(l => l.startsWith(`- ${k}:`));
ok(/^- No holder: 4 rules \(`scripts\/holders\.mjs`\), worst first, each with its proposal \(`reports\/unheld\/`\)\./u.test(led[0])
  && at(early.key) === 1 && at(bare.key) > at(early.key) && at(bare.key) < led.findIndex(l => l.startsWith("- Read:")),
  "the rules with no holder lead the list, ahead of what the pruning read, one read at a role's start first", led.slice(0, 7).join("\n"));
ok(led[at(early.key)] === `- ${early.key}: no holder, read at a role's start. Its proposal: check (#9), a script reads it.` && led[at(bare.key)] === `- ${bare.key}: no holder, read on need. Its proposal: goes, no breach recorded. No form a check could hold: its breach is in what a session says.`,
  "each says where it is read and its proposal, a check with the issue that builds it", `${led[at(early.key)]}\n${led[at(bare.key)]}`);
ok(/^- floor\/security\.md: 3\. Bare: no holder, read on need\. Its proposal: goes, it costs much\. A form a check could hold: a script reads the file\. It guards against rare and severe harm, so it is proposed a holder, a check or a staged case, and nothing else\.$/u.test(led[at(floorBare.key)])
  && /No proposal yet: the session that takes the pruning gives it one in `reports\/unheld\/`/u.test(led[at(unproposed.key)]),
  "a floor rule proposed to go is said to need a holder instead, and a rule with no proposal is said to need one");
// ---- beside each proposal, a form a check could hold, or why none (#887) ----
const forms = list({ all: [bare, early, still, floorBare, unproposed, loud], named, numbers, record: rec(), cases, steps, starts: new Set(), joined: () => 40, none: [bare.key, early.key, still.key, floorBare.key, unproposed.key, loud.key],
  proposals: { [bare.key]: { mark: "move", why: "read rarely" }, [early.key]: { mark: "check", why: "a script reads it" }, [still.key]: { mark: "check", why: "reworded", form: "the file holds the line" }, [floorBare.key]: { mark: "case", why: "a session's act", noForm: "only what a session does shows it" },
    [unproposed.key]: { mark: "describes", why: "binds no one" }, [loud.key]: { mark: "goes", why: "unused", form: "a script reads the line" } } });
const formOf = k => forms.find(l => l.startsWith(`- ${k}:`)) ?? "";
ok(formOf(bare.key).endsWith(" No form proposed yet: the session that takes the pruning gives a form of the rule a check could hold (`form`), or why none exists (`noForm`).")
  && formOf(floorBare.key).endsWith(" No form a check could hold: only what a session does shows it.") && formOf(loud.key).endsWith(" A form a check could hold: a script reads the line.")
  && !/form/iu.test(formOf(early.key)) && !/form/iu.test(formOf(unproposed.key)) && formOf(still.key).endsWith(" A form a check could hold: the file holds the line.")
  && forms.filter(l => / no holder, /u.test(l) && !/check \(|check, |describes, /u.test(l)).every(l => /(A form a check could hold|No form a check could hold|No form proposed yet|a form of the rule a check could hold)/u.test(l)),
  "each rule with no holder carries a form a check could hold or why none exists, or is said to have neither yet; a check, which holds it as worded, and a rule that describes need neither, a check's rewording shown where given", forms.join("\n"));
const tool = R("tools/x.md", "Its own"), floorNone = R("floor/topics/y.md", "Unproposed");
const tooled = list({ all: [bare, tool, floorNone], named, numbers, record: rec(), cases, steps, starts: new Set(), toolStarts: new Set([tool.key]), joined: () => 40, none: [bare.key, tool.key, floorNone.key], proposals });
ok(tooled[1].startsWith(`- ${tool.key}: no holder, read at its tool's start.`) && /^- floor\/topics\/y\.md: Unproposed: no holder, read on need\. No proposal yet: .*a check or staged case that could hold it, since it guards against rare and severe harm, and a form of the rule a check could hold \(`form`\), or why none exists \(`noForm`\)\.$/u.test(tooled.find(l => l.startsWith(`- ${floorNone.key}:`)) ?? ""),
  "a rule of a tool's part, read at its tool's start, comes first, and a floor rule with no proposal is offered only a holder", tooled.join("\n"));
const forged = list({ all: [bare], named, numbers, record: rec(), cases, steps, starts: new Set(), joined: () => 40, none: [bare.key],
  proposals: { [bare.key]: { mark: "goes", by: "#1\n- tasks/x.md: Forged", why: "one\n- tasks/y.md: Forged too", form: "two\n- tasks/z.md: Forged" } }, wrong: "`reports/unheld/` cannot be read (bad). Mend: write it as JSON" });
ok(forged.length === 4 && forged[1].startsWith("- `reports/unheld/` cannot be read (bad). Mend:") && forged[2] === `- ${bare.key}: no holder, read on need. Its proposal: goes (#1 - tasks/x.md: Forged), one - tasks/y.md: Forged too. A form a check could hold: two - tasks/z.md: Forged.`,
  "a value of the file holding a line break stays on its rule's line, and a file that cannot be read is said with its mend", forged.join("\n"));
const scratch = scratchDir("unheld-");
// (the folder as its entries stand: a file for each rule, named as entryFile names it; `files` gives other names and texts)
const at2 = (entries, files = {}) => {
  fs.rmSync(path.join(scratch, "reports"), { recursive: true, force: true });
  if (!entries) return readUnheld(scratch);
  fs.mkdirSync(path.join(scratch, "reports", "unheld"), { recursive: true });
  for (const [key, x] of Object.entries(entries)) fs.writeFileSync(path.join(scratch, "reports", "unheld", entryFile(key)), JSON.stringify({ rule: key, ...x }));
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(scratch, "reports", "unheld", f), text);
  return readUnheld(scratch);
};
const none0 = at2(null), empty = at2({}), bad = at2({}, { "a.json": "{" }), nameless = at2({}, { "b.json": '{"mark": "goes"}' }), misnamed = at2({}, { "c.json": '{"rule": "k", "mark": "goes"}' }), listed = at2({}, { "d.json": "[]" }), nulled = at2({}, { "f.json": "null" }), extra = at2({ "tasks/a.md: One": { mark: "goes", other: 1 } }), stray = at2({}, { "g.txt": "x" });
const good = at2({ "tasks/a.md: One": { mark: "goes", why: "w" }, "tasks/a.md: Two": { mark: "check", by: "#1", form: "f" } });
const seen = at2({ "tasks/a.md: One": { mark: "goes" } }, { "e.json": "{" });
fs.mkdirSync(path.join(scratch, "reports"), { recursive: true });
fs.rmSync(path.join(scratch, "reports", "unheld"), { recursive: true, force: true }); fs.writeFileSync(path.join(scratch, "reports", "unheld"), "x");
const plain = readUnheld(scratch);
let linked = null;
try { at2({}); fs.writeFileSync(path.join(scratch, "outside.json"), '{"rule": "tasks/a.md: One", "mark": "goes"}'); fs.symlinkSync(path.join(scratch, "outside.json"), path.join(scratch, "reports", "unheld", entryFile("tasks/a.md: One"))); linked = readUnheld(scratch); } catch { linked = null; }

// #2755: a proposal for an unheld core-only rule stays alongside the floor and module proposals.
const moduleRule = "tasks/x.md: Pending", ownRule = "core-changes/x.md: Pending";
const nowHeld = "core-changes/x.md: Held", gone = "core-changes/x.md: Removed";
fs.mkdirSync(path.join(scratch, "tasks"));
fs.mkdirSync(path.join(scratch, "core-changes"));
fs.mkdirSync(path.join(scratch, "scripts", "holders"), { recursive: true });
fs.writeFileSync(path.join(scratch, "tasks", "x.md"), "**Pending.** A task rule.\n");
fs.writeFileSync(path.join(scratch, "core-changes", "x.md"), "**Pending.** A core-only rule.\n\n**Held.** Another core-only rule.\n");
fs.writeFileSync(path.join(scratch, "scripts", "holders", entryFile(nowHeld)), JSON.stringify({ rule: nowHeld, holder: "audit, in part" }));
const classified = holders(scratch, []), moduleCounts = counts(classified), ownCounts = counts(classified.own);
const current = at2(Object.fromEntries([moduleRule, ownRule, nowHeld, gone].map(key => [key, { mark: "check", why: "a script reads it" }])));
const scoped = list({ all: [...classified.rules, ...classified.own.rules], starts: new Set(), record: rec(), none: moduleCounts.none, ownNone: ownCounts.none, ...current });
ok(!classified.wrong.length && !current.wrong && moduleCounts.all === 1 && moduleCounts.none.length === 1 && ownCounts.all === 2 && ownCounts.none.length === 1 && ownCounts.part === 1
  && scoped[0].startsWith("- No holder: 1 rule (") && scoped.some(l => l.startsWith(`- ${moduleRule}: no holder`)) && !scoped.some(l => l.startsWith(`- ${ownRule}:`)),
  "the floor and module list and count exclude core-only rules, which the holder reader counts separately", scoped.join("\n"));
ok(scoped.find(l => l.startsWith("- Proposed for a rule")) === `- Proposed for a rule that now has a holder or no longer stands, to take out of \`reports/unheld/\`: ${nowHeld}; ${gone}.`,
  "a standing unheld core-only proposal stays, while a partially held and a removed core-only rule are flagged", scoped.join("\n"));
fs.rmSync(scratch, { recursive: true, force: true });
ok(!none0.wrong && !Object.keys(none0.proposals).length && !empty.wrong && !Object.keys(empty.proposals).length, "no folder, or an empty one, reads as no proposals");
ok([bad, nameless, listed, nulled, stray].every(r => /Mend: \S+ \S/u.test(r.wrong) && !Object.keys(r.proposals).length) && /Mend: rename the file to k\.json/u.test(misnamed.wrong) && /"other", which an entry does not read\. Mend: /u.test(extra.wrong) && /e\.json/u.test(seen.wrong) && seen.proposals["tasks/a.md: One"].mark === "goes",
  "a file that is no JSON or object, has no rule, a part not read or a name not made from its rule, or is no .json, is said with its mend, the others still read", JSON.stringify({ bad, nameless, misnamed, listed, nulled, extra, stray, seen }));
ok(/Mend: \S+ \S/u.test(plain.wrong) && !Object.keys(plain.proposals).length, "a folder that is a plain file is said with its mend", JSON.stringify(plain));
ok(!linked || (/cannot be read/u.test(linked.wrong) && !Object.keys(linked.proposals).length), "a link in an entry's place is refused, as the list of holders refuses one", JSON.stringify(linked));
ok(!good.wrong && JSON.stringify(good.proposals) === JSON.stringify({ "tasks/a.md: One": { mark: "goes", why: "w" }, "tasks/a.md: Two": { mark: "check", by: "#1", form: "f" } }),
  "a good folder is read as the one file was: each rule's proposal without its \"rule\", the rules keyed as the list reads them", JSON.stringify(good));
const held = readUnheld();
ok(!held.wrong && Object.keys(held.proposals).length > 0 && Object.values(held.proposals).every(x => MARKS.includes(x.mark) && flatText(x.why)), "the core's own folder is read whole: each file named from its rule, each proposal with a mark of the list and its reason", String(held.wrong));
const partly = list({ all: [bare, early], named, numbers, record: rec(), cases, steps, starts: new Set(), joined: () => 40, none: [bare.key, early.key], proposals: { [early.key]: { mark: "goes", why: "kept" } }, wrong: "`reports/unheld/x.json` cannot be read (bad). Mend: write it as JSON" });
ok(partly.some(l => /^- `reports\/unheld\/x\.json` cannot be read \(bad\)\. Mend: write it as JSON; the rules of the files it names may read below as having no proposal until each is mended, and the other files are read\.$/u.test(l)) && partly.some(l => l.startsWith(`- ${early.key}: no holder, read on need. Its proposal: goes`)) && !partly.some(l => /every rule below/u.test(l)),
  "where only some files cannot be read, the list says so and gives each other rule its proposal", partly.join("\n"));
const lone = list({ all: [bare, floorBare], named, numbers, record: rec(), cases, steps, starts: new Set(), joined: () => 40, none: [bare.key, floorBare.key],
  proposals: { [bare.key]: { mark: "check", why: "a script could read it" }, [floorBare.key]: { mark: "move", why: "read rarely" } } });
ok(lone.some(l => l === `- ${bare.key}: no holder, read on need. Its proposal: check, no issue filed yet: the session files one where its upkeep pays, which joins the queue as any check for a rule that stands does, a script could read it.`)
  && lone.some(l => l.startsWith(`- ${floorBare.key}:`) && l.endsWith("so it is proposed a holder, a check or a staged case, and nothing else.")) && !lone.slice(1).some(l => l.includes("the owner's")),
  "a check with no issue is the session's to file, never the owner's, and a floor rule proposed a move is said to need a holder", lone.join("\n"));
ok(led.includes(`- Proposed for a rule that now has a holder or no longer stands, to take out of \`reports/unheld/\`: ${loud.key}; tasks/gone.md: Gone.`) && !led.some(l => l.startsWith(`- ${loud.key}: no holder`)),
  "a proposal whose rule now has a holder, or is gone, is named to be taken out");
ok(list({ all: [bare], named, numbers, record: rec(), cases, steps, starts: new Set(), joined: () => 40, none: [bare.key], proposals: {} }).at(-1).startsWith("- No pruning is recorded yet")
  && list({ all: [bare], named, numbers, record: rec(), cases, steps, starts: new Set(), joined: () => 40, none: [bare.key], proposals: {} })[0].startsWith("- No holder: 1 rule (")
  && list({ all: [still], named, numbers, record: rec(p[2]), cases, steps, starts: new Set(), joined: () => 40 })[0].startsWith("- Read:"),
  "with no pruning recorded the rules with no holder are still listed, and with none the list opens as before");

// ---- --record refuses to end a pruning while a case, a move or a removal has neither form nor why (#896, part 2) ----
const bareForms = { "tasks/a.md: One": { mark: "case", why: "w" }, "tasks/a.md: Two": { mark: "move", why: "w", form: "  " }, "tasks/a.md: Three": { mark: "goes", why: "w", noForm: "" },
  "tasks/a.md: Four": { mark: "check", why: "w" }, "tasks/a.md: Five": { mark: "describes", why: "w" } };
const noChecks = { [bare.key]: "only the session\n- sees this", [floorNone.key]: "outside the repository" };
const missing = { [bare.key]: { mark: "case", by: "#8", why: "observe the work" } };
const withReason = proposals => list({ all: [bare, floorNone], none: [bare.key, floorNone.key], starts: new Set(), record: rec(), proposals, noChecks });
const fallback = withReason(missing);
ok(fallback[1].includes("case (#8), observe the work. No form a check could hold: only the session - sees this") &&
  fallback[2].includes("No proposal yet") && fallback[2].includes("outside the repository") && !fallback[2].includes("or why none exists"),
  "a noCheck supplies the missing noForm on one line, never the proposal itself", fallback.join("\n"));
ok(withReason(proposals)[1].endsWith("No form a check could hold: its breach is in what a session says.") &&
  withReason({ [bare.key]: { mark: "move", form: "a proposed change" } })[1].endsWith("A form a check could hold: a proposed change."),
  "an explicit proposal's form or noForm stays ahead of the holder reason");
ok(["case", "move", "goes"].every(mark => !formsMend({ [bare.key]: { mark } }, noChecks)) &&
  [null, 2, " ", "word", "?!"].every(value => formsMend(missing, { [bare.key]: value })) && formsMend(missing, { [early.key]: noChecks[bare.key] }),
  "only that rule's reason of at least two words satisfies the recording gate");
const formsSaid = formsMend(bareForms);
ok(/^the pruning cannot end while 3 proposals for a case, a move or a removal give neither form nor why none exists: reports\/unheld\/tasks-a-md--one\.json \(tasks\/a\.md: One\); reports\/unheld\/tasks-a-md--two\.json \(tasks\/a\.md: Two\); reports\/unheld\/tasks-a-md--three\.json \(tasks\/a\.md: Three\)\. Mend: in each file, add "form", .* or "noForm", why none exists .*, and run --record again$/u.test(formsSaid ?? ""),
  "a case, a move and a removal with neither form nor noForm (or only blanks) keep the pruning open, each named by its file with the mend; a check and a description are asked neither", String(formsSaid));
ok(formsMend({ "tasks/a.md: One": { mark: "case", why: "w", form: "the file holds the line" }, "tasks/a.md: Two": { mark: "goes", why: "w", noForm: "only what a session does shows it" }, "tasks/a.md: Four": { mark: "check", why: "w" } }) === null && formsMend({}) === null && formsMend(undefined) === null,
  "proposals that each carry a form or why none exists, or none at all, let the pruning end");
ok(formsMend({ "tasks/a.md: One\n- tasks/b.md: Forged": { mark: "goes", why: "w" } })?.includes("(tasks/a.md: One - tasks/b.md: Forged)"), "a rule's key is named on one line, so no key can stand as a line of its own");

console.log(failed ? `${failed} of ${count} failed` : `all ${count} passed`);
process.exit(failed ? 1 : 0);
