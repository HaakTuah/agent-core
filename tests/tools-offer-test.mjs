// Tests the check of what the core offers each agent tool (scripts/tools-offer.mjs; core-changes/tools.md, "What the core
// offers one tool, it offers each"; #467): the core's own table passes, and each kind of wrong cell, a tool with no
// column, a file no cell names, a map with no day, a session of its own whose file says no day (#492), a helper that reads a page for another session whose file says none (#2306) and a part that leaves out a way a review is asked, or names the ways
// out of order (#397), fails, saying its mend; and so does a part of tasks/ways.md out of its form (#397); and the table
// is read with its part in the hidden place (#692, point 13's plan, step 4). Its tests workflow runs it on every pull
// request here. Git and Node's own modules.
//
//   node tests/tools-offer-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { strongest } from "../scripts/staged/adviser-starts.mjs";
import { gitExec } from "../scripts/git-entry.mjs";
import { mended } from "../scripts/mend.mjs";
import { readWithHidden } from "../scripts/hidden.mjs";
import { fired } from "../scripts/rule.mjs";
import { scratchDir, scratchRepositories } from "../scripts/scratch-core.mjs";
import { PLACE, WAYS, table, tableFiles, wrong } from "../scripts/tools-offer.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1200)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tools = JSON.parse(fs.readFileSync(path.join(root, "scripts/staged-tools.json"), "utf8")).tools;
// Use the index for path names and the working tree for their contents, as the command does.
const tracked = gitExec(["-C", root, "ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const disk = f => fs.readFileSync(path.join(root, f), "utf8");
const [home] = tableFiles(tracked, disk), text = disk(home);
// (the core's table with the cell of one row and one tool's column written anew)
const cell = (row, tool, to, from = text) => {
  const t = table(from), col = t.tools.findIndex(x => x.name === tool) + 1;
  return from.split("\n").map(l => l.startsWith(`| ${row} |`) ? l.split("|").map((c, i) => (i === col + 1 ? ` ${to} ` : c)).join("|") : l).join("\n");
};
const check = (t, more = {}) => wrong({ root, text: t, tools, tracked, ...more });
const says = (r, what) => r.wrong.length === 1 && r.wrong[0].includes(what) && mended(`FAIL ${r.wrong[0]}`);

const own = check(text);
ok(own.wrong.length === 0 && table(text).tools.map(x => x.name).join() === tools.join(), "the core's own table passes, a column for each tool of the list", own.wrong.join("\n"));
ok(says(check(cell("The orchestrator", "Kiro", "")), "is empty"), "an empty cell fails, saying its mend");
ok(table(text).tools.find(t => t.name === "Kiro").issue === "#680" && !table(text).rows.some(r => /^Its issue/u.test(r.what)), "the last row names each column's issue, and is no row of what is offered");
ok(says(check(cell("The orchestrator", "Kiro", "maybe later")), "in none of the three forms"), "a cell in no form fails");
ok(says(check(cell("The orchestrator", "Kiro", "cannot: kiro.dev, its page on agents")), "in none of the three forms"), "a cannot with no day it was read fails");
ok(check(cell("The orchestrator", "Kiro", "cannot: kiro.dev, its page on agents, read 18 November 2026")).wrong.length === 0, "a cannot with its page and day passes");
// The weekly reader can revisit a new tool with no special case or access to its account.
const extra = "| What the core offers | Example |\n| --- | --- |\n| Review | not yet |\n| Entry | carried: itself |\n| Start | cannot: Guide, read 8 December 2026 |\n| Stop | not yet: #34 |\n| Its issue for what is not yet carried | #12 |";
ok(check(extra).gaps?.join("\n") === "Example: Review — not yet: #12\nExample: Start — cannot: Guide, read 8 December 2026\nExample: Stop — not yet: #34",
  "each unavailable offer retains its evidence or its own or inherited issue, without completed work");
const noIssue = check(cell("Its issue for what is not yet carried", "Kiro", ""));
const kiroNotYet = table(text).rows.filter(r => r.cells[table(text).tools.findIndex(t => t.name === "Kiro")] === "not yet").length;
ok(kiroNotYet > 0 && noIssue.wrong.length === kiroNotYet && noIssue.wrong.every(w => w.includes("names no issue") && mended(`FAIL ${w}`)), "a not yet whose column names no issue fails, each such cell; one that names its own (#400) passes", noIssue.wrong.join("\n"));
ok(says(check(cell("The orchestrator", "Kiro", "not yet: soon")), "in none of the three forms"), "a not yet naming no issue number fails");
{
  // A new repository loses the original's local ignore rules. Copy only regular files named by the index.
  const { fresh, git, run } = scratchRepositories("offer-rules-"), core = fresh("the-core"), script = "scripts/tools-offer.mjs";
  const files = new Set(tracked), directories = new Set([""]);
  for (const file of tracked) {
    for (let dir = path.posix.dirname(file); dir !== "." && !directories.has(dir); dir = path.posix.dirname(dir)) directories.add(dir);
  }
  fs.cpSync(root, core, {
    recursive: true,
    filter: from => {
      const relative = path.relative(root, from).split(path.sep).join("/");
      const file = files.has(relative), directory = directories.has(relative);
      if (!file && !directory) return false;
      const stat = fs.lstatSync(from, { throwIfNoEntry: false });
      return stat !== undefined && ((file && stat.isFile()) || (directory && stat.isDirectory()));
    },
  });
  git(core, "add", "-f", "-A");
  git(core, "commit", "-q", "-m", "the core as it stands");
  const all = fired(script, root);
  ok(all && fired(script, root, "[]") === all, "an empty offer report keeps all rules");
  const bad = cell("The orchestrator", "Kiro", "not yet: soon");
  for (const mixed of [false, true]) {
    fs.writeFileSync(path.join(core, home), mixed ? cell("The map of the tiers to its models", "Codex", "carried: `tools/other-builders.md`", bad) : bad);
    const { status, out } = run(core, "scripts/printer.mjs", process.execPath, script);
    ok(status === 1 && mended(out) && out.includes("**What the core offers one tool, it offers each") && out.includes("What the session")
      && out.includes(mixed ? all.split("\n")[0] : "holds the rule below"),
      mixed ? "a map failure too keeps all rules" : "a malformed cell gives the table rule alone", out);
  }
}
const closed = check(text, { isOpen: n => n !== 680 });
ok(closed.wrong.length > 0 && closed.wrong.every(w => w.includes("#680, which is not open") && mended(`FAIL ${w}`)), "a not yet whose issue is closed fails, each cell that names it, where it can be read", closed.wrong.join("\n"));
ok(check(text, { isOpen: () => null }).unread.includes("680"), "and where it cannot be read, nothing fails for it and it is named as not read");
ok(says(check(text, { tools: [...tools, "Zed"] }), "the tool Zed"), "a tool of the list with no column fails");
ok(says(check(cell("The orchestrator", "Kiro", "carried: `tools/zed.md`")), "names tools/zed.md, which is not there"), "a carried cell that names a file not there fails");
ok(says(check(cell("Enforcement of helper model and effort", "Claude Code", "carried: `tasks/helpers.md`")), "scripts/helper-call.mjs is a file of a tool's own"), "a hook script no cell names fails");
const kit = check(cell("The entry file", "Kiro", "carried: it reads `AGENTS.md` itself"));
ok(kit.wrong.length === 2 && kit.wrong[0].startsWith("setup/template/kiro-steering.md.tmpl is a file of a tool's own") && kit.wrong[1].startsWith(".kiro/steering/core.md is a file") && kit.wrong.every(w => mended(`FAIL ${w}`)),
  "a template of the starter kit for a tool that no cell names fails, and so does the core's own file it writes, which counts as named where its template is", kit.wrong.join("\n"));
ok(says(check(cell("The map of the tiers to its models", "Codex", "carried: `tools/other-builders.md`")), "says no day its documentation was read"), "a map whose part says no day its documentation was read fails");
// The provisional map itself (#2649). Exact requests and evidence can still name versions.
const mapping = readWithHidden(root, "tools/codex.md").split(/\r?\n/u)
  .filter(line => line.startsWith("| ")).slice(2).map(line => line.split("|").slice(1, 5).map(c => c.trim()));
const preferences = [
  ["Strongest or scarce top", "Astra", "high", "Orchestration"],
  ["Middle", "Sol", "high", "Routine implementation"],
  ["Middle", "Sol", "medium", "Straightforward implementation"],
  ["Light", "Luna", "low or medium", "Narrow searches"],
];
ok(mapping.length === preferences.length && mapping.every(([tier, family, effort, work], index) => {
  const [role, model, level, job] = preferences[index];
  return tier === role && family === model && effort === level && work?.includes(job);
}), "the Codex work preferences pair jobs with tiers, families and efforts independently of generation", mapping.join());
// Use the staged reader too: reversing "strongest, Opus" once promoted Sonnet.
ok(strongest().sort().join() === "Astra,Carbon,Neon,Opus", "the adviser reads all strongest families from the shipped maps");
for (const request of ["gemini-4-neon-high", "gemini-4-carbon-high", "opus", "opus[1m]", "claude-opus-5-5", "claude-opus-6-0[1m]", "claude-opus-4-20250514",
  "claude-opus-4-5-20251101", "claude-3-opus-20240229", "claude-3-5-opus", "Astra", "gpt-6-astra", "gpt-6.3-astra"]) {
  ok(strongest(request).length === 1, `the adviser recognises ${request} as a strongest family request`);
}
for (const request of ["gemini-4-neon-low", "gemini-4-hydrogen-high", "gemini-pro-orchestrator-neon", "gemini-4-astra-high", "sonnet", "Sol", "gpt-6.2-sol", "gpt-6-luna", "gpt-6-astra-sol", "gpt-6-sol-astra",
  "0-opus", "opus.1 2 3", "claude-5-5-opus-5-5", "9.8-opus-7-6-5-4-3-2", "claude-opus-0", "claude-05-opus",
  "claude-opus-5-05", "claude-opus-5-5-5", "claude-opus-5-5-20250230", "claude-opus-5-opus", "Opus 4.8",
  "gpt-6-opus", "claude-astra-5", "astra-next", "gpt-6.3-astra2", "new-astra", "auto", "", ["astra"]]) {
  ok(strongest(request).length === 0, `the adviser rejects ${JSON.stringify(request)} as a strongest family request`);
}
// (the row of a session of its own, its file read through `read` with its line written anew: #492)
const startsRow = "Starts a session of its own, for the adviser (`roles/adviser.md`)";
const sessions = readWithHidden(root, "tools/claude-sessions.md");
ok(/^- \*Starts a session:\*/mu.test(sessions) && check(text).wrong.length === 0, "Claude Code's file of a session of its own holds the line with its day, and passes");
ok(says(check(cell(startsRow, "Codex", "carried: `tools/other-builders.md`")), "holds no line *Starts a session:*"), "a carried cell of that row whose file holds no such line fails, saying its mend");
// (with the dated lines *Condenses at:* and *Reads a page for another session:* after it, which their rows read in the same file)
const withSessions = to => check(text, { read: f => (f === "tools/claude-sessions.md" ? `${to}\n\n- *Condenses at:* set, read on 5 December 2026.\n- *Reads a page for another session:* a helper, read on 10 December 2026.\n` : readWithHidden(root, f)) });
ok(says(withSessions("- *Starts a session:* yes, by its command.\n\n- Another item, read on 20 November 2026.\n"), "holds no line *Starts a session:*")
  && says(withSessions("- *Starts a session:* yes, by its command.\n- Another item, read on 20 November 2026.\n"), "holds no line *Starts a session:*"),
  "a line that says no day before its item ends fails, a day in a later item or paragraph not counting for it");
ok(says(withSessions("A note that names *Starts a session:* in its prose, read on 20 November 2026.\n"), "holds no line *Starts a session:*"),
  "a mention of the label in prose, not at a line's or an item's start, does not count as the line");
ok(says(withSessions("A note that names, as its prose wraps,\n*Starts a session:* in a line of its own, read on 20 November 2026.\n"), "holds no line *Starts a session:*")
  && says(withSessions("- *Starts a session:* yes, by its command.\n## A heading\nread on 20 November 2026.\n"), "holds no line *Starts a session:*")
  && withSessions("A paragraph.\n\n*Starts a session:* yes, read on 20 November 2026.\n").wrong.length === 0
  && withSessions("- *Starts a session:* yes, as\n  #492 asks; read on 20 November 2026.\n").wrong.length === 0,
  "the label counts only as a list item's lead or at a paragraph's start, and its item ends at a heading, not at a line that opens with an issue's number");
// (the row of the condensing point: #2147, point 3; #2155)
const condenseRow = "The point a session condenses at, and its hand-off given again after each condense (#2147)";
ok(/^- \*Condenses at:\*/mu.test(sessions) && says(check(cell(condenseRow, "Kiro", "carried: `tools/other-builders.md`")), "holds no line *Condenses at:*"),
  "a carried cell of the condensing point whose file holds no dated line *Condenses at:* fails, saying its mend, and Claude Code's, which holds one, passes");
const condensing = to => check(text, { read: f => (f === "tools/claude-sessions.md" ? to : readWithHidden(root, f)) });
ok(says(condensing(sessions.replace(/\*Condenses at:\*/gu, "Condenses at:")), "setup/template/claude-settings.json.tmpl and scripts/work-saved.sh and tools/claude-sessions.md hold no line *Condenses at:*")
  && says(condensing(sessions.replace(/read on\s+5 December 2026/gu, "read lately")), "hold no line *Condenses at:*")
  && check(cell(condenseRow, "Codex", "cannot: developers.openai.com, its page on configuration, read 5 December 2026")).wrong.length === 0,
  "a cell of several files passes where one holds the dated line, fails naming them all where none does or its day is gone, and a cannot with its page and day passes");
// (the row of the helper an adviser starts to read a page for another session: tasks/ways.md; #2306)
const readsRow = "The helper its adviser starts to read a page for a session whose network refused it (`tasks/ways.md`; #2306)";
ok(/^- \*Reads a page for another session:\*/mu.test(sessions) && table(text).rows.some(r => r.what === readsRow)
  && says(check(cell(readsRow, "Codex", "carried: `tools/codex.md`")), "tools/codex.md holds no line *Reads a page for another session:*")
  && says(condensing(sessions.replace(/read on\s+10 December 2026/gu, "read lately")), "tools/claude-sessions.md holds no line *Reads a page for another session:*")
  && says(check(cell(readsRow, "Kiro", "")), "is empty"),
  "a carried cell of the helper that reads a page whose file holds no dated line *Reads a page for another session:* fails, saying its mend, Claude Code's, which holds one, passes, and a tool's cell left empty there fails");
// (Kiro's part as it stands, read through `read`, with its ways' lines written anew)
const kiro = readWithHidden(root, "tools/kiro.md");
const withKiro = to => check(text, { read: f => (f === "tools/kiro.md" ? to : readWithHidden(root, f)) });
ok(WAYS.every(w => kiro.includes(w)) && withKiro(kiro).wrong.length === 0, "each tool's part says how a review is asked by each way, and passes");
ok(says(withKiro(kiro.replace("*Through a plug-in:*", "Through a plug-in:")), 'by the way "*Through a plug-in:*"'), "a part that leaves out a way fails, naming it and saying its mend");
const swapped = kiro.replace("*Side by side:*", "\u0000").replace("*On the host:*", "*Side by side:*").replace("\u0000", "*On the host:*");
ok(says(withKiro(swapped), "out of order"), "a part that names the ways out of order fails, saying its mend");
const heading = to => text.replace("Kiro (`tools/kiro.md`)", `Kiro (\`${to}\`)`);
ok(says(check(heading("tools")), "which is no file in the repository") && says(check(heading("../outside.md")), "which is no file in the repository"), "a heading that names a folder, or a file outside the repository, as a part fails, saying its mend");
// (tasks/ways.md as it stands, read through `read`, with a part written anew: tasks/ways.md, "A way of running sessions
// has a part of its own")
const waysText = readWithHidden(root, "tasks/ways.md");
const withWays = to => check(text, { read: f => (f === "tasks/ways.md" ? to : readWithHidden(root, f)) });
ok(withWays(waysText).wrong.length === 0 && (waysText.match(/^## /gmu) ?? []).length === 3, "each way's part holds its labels in order, and passes");
ok(says(withWays(waysText.replace("- *Floor:*", "-")), "the part `cloud` holds *Task:*, *State:*, *Review:*, *Installs:*, where each part holds"), "a part that leaves out a label fails, naming it and saying its mend");
ok(says(withWays(waysText.replace("- *Task:* the owner starts", "- *Statex:* x\n- *Task:* the owner starts").replace("- *State:* none given", "- *Task:* none given")), "the part `terminal` holds"), "a part with a label twice or out of order fails");
ok(says(withWays(waysText.replace("## A plain terminal: `terminal`", "## A plain terminal")), "names no way") && says(withWays(waysText.replace("`terminal`", "`cloud`")), "has two parts"), "a heading that names no way, or a way named twice, fails");
ok(says(withWays(waysText.replace("- *Installs:* none: a terminal", "- *Installs:* a terminal")), "line *Installs:* is in no form read here"), "a line *Installs:* in no form read fails");

{
  // (the hidden place, #692 point 13's plan, step 4: the table's file and each tool's part are read with what a trial's
  // setup moved of them there, and a file of tasks/ or core-changes/ that stands there alone is found too)
  const at = scratchDir("tools-offer-hidden-"), put = (f, t) => { fs.mkdirSync(path.dirname(path.join(at, f)), { recursive: true }); fs.writeFileSync(path.join(at, f), t); };
  put(home, "# Tools\n");
  ok(wrong({ root: at, tools, tracked: [home] }).wrong.some(w => w.includes("No file of tasks/ or core-changes/ holds a table")), "a table's file whose table is gone fails");
  put(`hidden/${home}`, text); fs.mkdirSync(path.join(at, "tools"));
  ok(!wrong({ root: at, tools, tracked: [home, `hidden/${home}`] }).wrong.some(w => w.includes("holds a table") || w.includes("holds no table")), "and passes that point where the table stands in its hidden part");
  fs.rmSync(path.join(at, home));
  ok(!wrong({ root: at, tools, tracked: [`hidden/${home}`] }).wrong.some(w => w.includes("holds a table") || w.includes("holds no table")), "and where its file stands in the hidden place alone");
  // (a tool's part a setup moved there whole still stands for the column that names it and the cells that name it)
  const lost = w => w.some(l => l.includes("which is no file in the repository") || /names tools\/\S+, which is not there/u.test(l));
  ok(lost(wrong({ root: at, tools, tracked: [`hidden/${home}`] }).wrong), "a tool's part that stands nowhere fails");
  for (const f of tracked.filter(f => /^tools\/[^/]+\.md$/u.test(f))) put(`hidden/${f}`, readWithHidden(root, f));
  ok(!lost(wrong({ root: at, tools, tracked: [`hidden/${home}`] }).wrong), "and one that stands in the hidden place alone is there");
  fs.rmSync(at, { recursive: true, force: true });
}

// (the table moved out of its file, as a split of the reading may move it (#692, point 5): `to` the files that hold it
// then, each with the text given, every other file of the checkout as it stands, the table's own file without it)
const gone = text.replace(/^\|\s*What the core offers\s*\|/mu, "| What it offers |");
const moved = to => wrong({ root, tools, tracked: [...tracked, ...Object.keys(to).filter(f => !tracked.includes(f))], read: f => to[f] ?? (f === home ? gone : disk(f)) });
// (a file of the places git does not hold, so never the table's own, wherever a split has put it)
const away = ["core-changes/offers.md", "tasks/offers.md"].find(f => !tracked.includes(f));
ok(PLACE.test(home) && moved({ [away]: text }).wrong.length === 0, "the table is found in the file of tasks/ or core-changes/ that holds it, and passes there");
ok(says(moved({ [away]: cell("The orchestrator", "Kiro", "") }), `${away}, the row "The orchestrator", the column Kiro is empty`), "a failure in a moved table names the file it stands in");
ok(says(moved({ [home]: text, [away]: text }), `stands in ${home} and ${away}`), "the table in two files fails, saying its mend");
ok(says(check("nothing"), `${home} holds no table whose first heading is "What the core offers"`), "a file found that then holds no table fails, naming it and saying its mend");
ok(says(moved({ "reports/offers.md": text, "tasks/sub/offers.md": text }), "No file of tasks/ or core-changes/ holds a table"), "a table in no file of tasks/ or core-changes/, one elsewhere or in a subfolder, fails, saying its mend");

console.log(failed ? `${failed} of ${count} failed` : `all ${count} passed`);
process.exit(failed ? 1 : 0);
