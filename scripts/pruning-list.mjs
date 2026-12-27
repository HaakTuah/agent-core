// The list a pruning prints (split from pruning.mjs, #888; core-changes/holders.md, "Rules are pruned by their numbers"; #303): pure
// functions over the rules, their numbers, the checks' steps and the record, which read nothing from the host, and the
// proposals folder UNHELD. pruning.mjs, beside this file, says what the list holds and exports these.
import { UNHELD, ordered, overlapNote } from "./pruning-record.mjs";
import { DELIVERY, changes, reaches, costs, step, costSaid, costOrder, checkFiles, ever, ruleTexts } from "./pruning-questions.mjs";
import { byReason, decisions, note, proposal } from "./pruning-note.mjs";
import { ROOT } from "./rules.mjs";
import { entryFile, readEntries, reason } from "./holder-form.mjs";
import { costLines } from "./check-cost.mjs";
import { own } from "./own-mend.mjs";

export const MARKS = ["check", "case", "move", "goes", "describes"];
export const EARLY = 20;

// The rule files' texts with the rules `keys` taken out, a rule's items with it: { texts: { file: text }, missing },
// from `all` (rules.mjs's rules) and `read(file)`; `missing`, the keys that are no rule as they stand.
export function without(keys, all, read) {
  const texts = {}, missing = [];
  for (const key of keys) {
    const r = all.find(x => x.key === key);
    if (!r) { missing.push(key); continue; }
    texts[r.file] ??= String(read(r.file)).replace(/\r\n/gu, "\n");
    // (a rule inside one already taken out went with it)
    texts[r.file] = texts[r.file].replace(r.text, "").replace(/\n{3,}/gu, "\n\n");
  }
  return { texts, missing };
}

// The steps that directly match the check `by` by script text or workflow path, each "<workflow>#<its name>", from
// `steps` ({ workflow: [{ name, run }] }).
export const stepsOf = (by, steps) => Object.entries(steps).flatMap(([w, list]) => list.filter(st => (by.startsWith(".github/workflows/") ? w === by : String(st.run ?? "").includes(by))).map(st => `${w}#${st.name}`));

// The checks a rule's holders name (the "holder" of an entry of scripts/holders/), each a script or workflow, or GitHub's setting.
const checkHolders = (key, named) => [named[key] ?? []].flat().flatMap(h => {
  const m = /^check: (.+?)(, in part)?$/u.exec(String(h));
  return m ? [{ by: m[1], part: Boolean(m[2]) }] : [];
});
export const checksOf = (key, named) => checkHolders(key, named).map(h => h.by);

// Whether the rule `r`, with its number `n`, guards against rare and severe harm: one of the floor, or one whose number
// says so.
export const rare = (r, n) => r.file.startsWith("floor/") || / ?; rare harm$/u.test(String(n ?? ""));

// The list's closing lines: what was too early or could not be judged, the citations "in use", and who decides.
function closing({ all, numbers, now, early, unjudged, unread }, refs) {
  const cited = Object.entries(now.cited ?? {}).filter(([, k]) => k > 0).sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
  const most = cited.length ? `; the most cited: ${cited.slice(0, 5).map(([k, x]) => `${k} (${x})`).join(", ")}` : "";
  return [
    ...(early.length ? [`- Too early, not judged (merged pull requests since it joined, under ${EARLY}): ${early.join("; ")}.`] : []),
    ...(unread.length ? [`- Not judged, since when it joined could not be read from git: ${unread.join("; ")}.`] : []),
    ...(refs ? byReason(unjudged, refs) : unjudged.length ? [`- Not judged, its record cannot answer whether it changes what happens: ${unjudged.map(x => `${x.key} (${x.why})`).join("; ")}.`] : []),
    `- In use: ${cited.length} of ${all.length} rules cited in the span${most}. A citation says a rule is applied, never that it helps.`,
    `- No number named: ${all.filter(r => !numbers[r.key]).length} rules; each names one when it is next added or widened.`,
    "- The session that takes the pruning decides from these answers and opens one pull request with the moves and removals, a few at a time, the numbers read again before more go, listing each with the question that decided it and its numbers; the owner gets that full list once it merges, and a rule the owner questions comes back at once, its issue marked `correction`. Only a change the pruning makes to a rule of the floor or of the review guidelines (a move, a removal, its text made a check or a hook) waits for the owner's yes (floor rule 3; `floor/topics/protected-files.md`). No session moves or removes a rule by taste.",
  ];
}

// The proposals for the rules with no holder, a file for each rule in UNHELD/ named as holder-form.mjs's entryFile names it
// (#1668), so that two sweeps on different rules never write the same file:
// { proposals: { key: { mark, by, why, form, noForm } }, wrong }, `wrong` the line of why a file that is there cannot be
// read, with its mend, and none where there is no folder. A file is { "rule": the key, ... } and its parts: "mark", "check"
// (a check that never guesses could hold the rule, a maintained linter's rule first where one reads the breach), "case"
// (only a staged case could), "move" (to a module read on need), "goes" (kept in the archive with its reason, free to
// return) or "describes" (it binds no one, and the holders' list should say so); "by", the queued issue that builds the
// check or case, or "project" for a check a project of that kind keeps (none where no issue is filed yet, since its upkeep
// does not pay yet or the owner's answer comes first); "why"; and, beside a case, a move or a removal, "form", a slightly
// different form of the rule whose breach a check reads without guessing, or "noForm", why none exists (tasks/rules.md,
// "A rule is written in the form a check can hold"; #887). A floor rule is never proposed to go. Each pruning's session
// brings the folder up to date (core-changes/holders.md, "Rules are pruned by their numbers"; #545).
export function readUnheld(root = ROOT) {
  const { entries, faults, error } = readEntries(root, UNHELD, ["rule", "mark", "by", "why", "form", "noForm"], `{"rule": "<the rule's file and bold lead>", "mark": "check", "by": "#<issue>", "why": "..."}, beside a case, a move or a removal with its "form" or "noForm"`);
  if (error) return { proposals: {}, wrong: error.code === "ENOENT" ? null : own`\`${UNHELD}/\` cannot be read (${error.message}). Mend: write one file for each rule in it` };
  return { proposals: Object.fromEntries(entries.map(({ rule, ...x }) => [rule, x])), wrong: faults.length ? faults.join("; ") : null };
}

// A value of the file as one line of plain text, so that no value can stand as a line of the list of its own.
const flat = v => String(v ?? "").replace(/\s+/gu, " ").trim();

// Beside a proposal, the form a check could hold (tasks/rules.md, "A rule is written in the form a check can hold"; #887):
// its "form", a slightly different form of the rule whose breach a check reads without guessing, or its "noForm", why
// none exists. A proposal of a check, which holds the rule as worded, and one that it describes, which binds no one,
// need neither, a check's form printed where one is given, as a rewording a check would hold.
const FORM = `a form of the rule a check could hold (\`form\`), or why none exists (\`noForm\`)`;
function form(x, noCheck, brief = false) {
  if (flat(x?.form)) return brief ? ", form" : ` A form a check could hold: ${flat(x.form)}.`;
  if (["check", "describes"].includes(x?.mark)) return "";
  const explicit = flat(x?.noForm);
  if (explicit || reason(noCheck)) {
    if (brief) return explicit ? ", noForm" : ", noCheck";
    return `${x ? "" : "."} No form a check could hold: ${explicit || flat(noCheck)}.`;
  }
  if (!x) return brief ? "" : `, and ${FORM}.`;
  return brief ? ", missing form" : ` No form proposed yet: the session that takes the pruning gives ${FORM}.`;
}

// What keeps --record from ending a pruning (#896, part 2): each proposal of `proposals` (readUnheld's) for a case, a
// move or a removal with neither a "form" nor a "noForm", by its rule; the line of what is wrong with its mend, or null
// where each carries one or its rule gives the reason in "noCheck".
export function formsMend(proposals, noChecks = {}) {
  const lacking = Object.entries(proposals ?? {}).filter(([key, x]) => ["case", "move", "goes"].includes(x?.mark) && !flat(x.form) && !flat(x.noForm) && !reason(noChecks[key])).map(([key]) => key);
  return lacking.length ? own`the pruning cannot end while ${lacking.length} proposal${lacking.length === 1 ? "" : "s"} for a case, a move or a removal give${lacking.length === 1 ? "s" : ""} neither form nor why none exists: ${lacking.map(k => `${UNHELD}/${entryFile(k)} (${flat(k)})`).join("; ")}. Mend: in each file, add "form", a slightly different form of the rule whose breach a check reads without guessing, or "noForm", why none exists (or use "noCheck" in the rule's entry as that reason, tasks/rules.md, "A rule is written in the form a check can hold"), and run --record again` : null;
}

// The list's leading lines: each floor or module rule of `all` whose key `none` (holders.mjs) names, those `starts`
// or `toolStarts` names first, each with its proposal. Proposals outside `none` and `ownNone` (the core's own rules
// with no holder) are stale: their rule has gained a holder or no longer stands.
export function unheldLines({ all, none = [], ownNone = [], noChecks = {}, starts, toolStarts = new Set(), proposals = {}, numbers = {}, wrong = null }, refs) {
  const first = r => starts.has(r.key) || toolStarts.has(r.key);
  const unheld = new Set(none), ownUnheld = new Set(ownNone);
  const keys = all.filter(r => unheld.has(r.key)), rest = Object.keys(proposals).filter(k => !unheld.has(k) && !ownUnheld.has(k));
  const fault = refs?.indexed && wrong ? `Some proposal files could not be read. See --full for each file and its mend` : wrong;
  if (!keys.length && !rest.length) return fault ? [`- ${fault}.`] : [];
  const say = r => {
    const x = MARKS.includes(proposals[r.key]?.mark) ? proposals[r.key] : null;
    const harm = rare(r, numbers[r.key]), at = starts.has(r.key) ? "role" : toolStarts.has(r.key) ? "tool" : "need";
    const why = noChecks[r.key];
    if (refs) return proposal(refs, r.key, at, x, flat(x?.by), harm, form(x, why, true));
    const where = DELIVERY[at];
    if (!x) return `- ${r.key}: no holder, ${where}. No proposal yet: the session that takes the pruning gives it one in \`${UNHELD}/\`, ${harm ? "a check or staged case that could hold it, since it guards against rare and severe harm" : "a check or staged case that could hold it, a move to a module read on need, or that it goes"}${form(x, why)}`;
    const warn = !["check", "case"].includes(x.mark) && harm ? " It guards against rare and severe harm, so it is proposed a holder, a check or a staged case, and nothing else." : "";
    return `- ${r.key}: no holder, ${where}. Its proposal: ${x.mark}${x.by ? ` (${flat(x.by)})` : x.mark === "check" || x.mark === "case" ? ", no issue filed yet: the session files one where its upkeep pays, which joins the queue as any check for a rule that stands does" : ""}, ${flat(x.why) || "with no reason given"}.${form(x, why)}${warn}`;
  };
  return [
    `- No holder: ${keys.length} rule${keys.length === 1 ? "" : "s"} (\`scripts/holders.mjs\`), worst first, each with its proposal (\`${UNHELD}/\`). Each check is filed as an issue, which joins the queue without a further word; a move or a removal follows the three questions below, a few at a time.`,
    ...(fault ? [`- ${fault}; the rules of the files it names may read below as having no proposal until each is mended, and the other files are read.`] : []),
    ...[...keys.filter(first), ...keys.filter(r => !first(r))].map(say),
    ...(rest.length ? [`- Proposed for a rule that now has a holder or no longer stands, to take out of \`${UNHELD}/\`: ${rest.map(flat).join("; ")}.`] : []),
  ];
}

// The three answers of the rule `r` (pruning-questions.mjs), `a`, and the step that follows, `s`, from what list() reads.
function judged(r, { named, numbers, cases, steps, starts, toolStarts, called, hooks, now, seen, texts }) {
  const holders = checkHolders(r.key, named), checks = holders.map(h => h.by);
  const runs = checks.map(by => stepsOf(by, steps)), held = cases.filter(c => c.holds.includes(r.key));
  const where = starts.has(r.key) ? "start" : toolStarts.has(r.key) ? "tool" : "need";
  const a = {
    changes: changes({ key: r.key, checks, partial: holders.every(h => h.part), runs, cases: held, harm: rare(r, numbers[r.key]), now: seen, texts }),
    reaches: reaches({ checks, where, called: called[r.file] ?? null, picks: now.picked ? now.picked[r.file] ?? 0 : null, hooks }),
    cost: costs({ key: r.key, file: r.file, text: r.text, where, steps: runs.flat(), files: checkFiles(checks), now }),
  };
  return { a, s: step(r, a) };
}

// A listed rule's line: its step, the question that decided it, each answer and its numbers.
const lineOf = (r, { a, s }, n, now) => `- ${r.key}: ${s.what} Decided by: ${s.question}. Changes what happens: ${a.changes.answer}, ${a.changes.why.join("; ")}. Reaches the session: ${a.reaches.answer}, ${a.reaches.why.join("; ")}. Costs where it lives: ${costSaid(a.cost)}. Its number: ${n ?? "none named"}; cited ${now.cited?.[r.key] ?? 0} times.`;

const reading = (p, now, seen) => `- Read: the pruning of ${now.at}, against ${p.at(-2)?.at ?? "none before it"}; ${Object.keys(now.without ?? {}).length} staged cases run with their rules taken out; counts from ${now.from ?? "the start"}, over ${now.merged ?? "an uncounted number of"} merged pull requests; step failures counted from ${seen.from ?? "the start"}, ${seen.whole ? "the core's start" : "not reaching back to the core's start"} (\`scripts/pruning.mjs\`).`;

// The list's lines. `all`: the rules (rules.mjs's); `named`: the entries' "holder"; `numbers`: their "number";
// `record`; `cases`: the staged cases ({ name, holds, inPart }); `steps`: the workflows' steps, { path: [{ name, run }] };
// `starts`: the keys of the rules a role reads at its start, and `toolStarts` those a tool's part holds; `since`: the
// day of the core's first commit, or null where git cannot say (the fires counted reach back to it); `called`: for
// each rule file reading.mjs picks for a task, what picks it; `hooks`: the script paths found by hooksOf;
// `joined(r)`: how many merged pull requests came under the rule since it joined, or null, asked only of a rule that
// would move or go; `none`, `ownNone`, `proposals`: the inputs to unheldLines, which lead the list, those of
// `toolStarts` sorted with a role's start. Each rule is answered the three questions
// (pruning-questions.mjs); a rule that moves or goes is listed first, then one that may be made cheaper, costliest
// first (costOrder), then the count of those that stay. Where the list would exceed one note, only the rendering is
// repeated in short form, never the decisions or the calls to git. `full` always prints the detailed list.
export function list(input) {
  const { all, named, numbers, record, cases, steps, starts, toolStarts = new Set(), since = null, called = {}, hooks = new Set(), joined, full } = input;
  const p = ordered(record), now = p.at(-1), first = refs => unheldLines(input, refs);
  const absent = "- No pruning is recorded yet: nothing to answer (`node scripts/pruning.mjs --due`).";
  if (!now) return note(full, refs => [...first(refs), absent], [absent]);
  const goes = [], cheaper = [], early = [], unread = [], unjudged = [], seen = ever(p, since, steps);
  const texts = ruleTexts(all), checks = costLines(p, steps);
  let stays = 0;
  for (const r of all) {
    const j = judged(r, { named, numbers, cases, steps, starts, toolStarts, called, hooks, now, seen, texts });
    if (j.s.step === "stays") stays++;
    else if (j.s.step === "unjudged") unjudged.push({ key: r.key, why: j.a.changes.why.join("; ") });
    else {
      const came = joined(r);
      if (came === null) unread.push(r.key);
      else if (came < EARLY) early.push(`${r.key} (${came})`);
      else (j.s.step === "cheaper" ? cheaper : goes).push({ r, ...j });
    }
  }
  const rows = [...goes, ...cheaper.sort((x, y) => costOrder(x.a.cost, y.a.cost))];
  return note(full, refs => [
    ...first(refs),
    reading(p, now, seen),
    ...(goes.length ? [] : ["- Nothing moves or goes."]),
    "- A yes on reach means possible delivery. The hook lookup reads only Claude settings. A script path alone cannot show whether a hook ran, delivered the rule, intervened or changed an outcome. It says nothing about coverage on other providers.",
    "- Workflow matches include only named steps the reader found. A script match means a command mentions it. A shared step cannot identify which check failed. Step counts alone leave the rule's effect unknown. An intervention alone cannot show harm prevented. Silence cannot rule out deterrence. Compare staged outcomes with and without the rule and examine what corrections attribute to it. Say where the benefit remains unknown.",
    "- The orchestrator looks for missed faults and harmful incentives. Simulate promising changes against current practice and simpler options. Compare errors, effects on good work and upkeep (`tasks/rules.md`). Simulation grants no authority. Keep safeguards and all required approvals.",
    ...(refs ? decisions(rows, refs, now, numbers) : rows.map(x => lineOf(x.r, x, numbers[x.r.key], now))),
    `- Stays: ${stays} rule${stays === 1 ? "" : "s"} read on need with a yes for both change and reach and no recorded check cost, however rare the case.`,
    ...checks,
    ...(now.to ? [`- Runs created from ${now.from} up to but excluding ${now.to}.`] : []),
    ...overlapNote(p),
    ...closing({ all, numbers, now, early, unjudged, unread }, refs),
  ], [`- ${goes.length} move or go, ${cheaper.length} may be made cheaper, ${stays} stay, ${early.length} too early, ${unread.length} unknown joining date, ${unjudged.length} not judged for lack of evidence.`]);
}
