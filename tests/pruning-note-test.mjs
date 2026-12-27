// The pruning fits one GitHub note without dropping a rule, a proposal or a judgement (#2552).
//   node tests/pruning-note-test.mjs
import assert from "node:assert/strict";
import { EVERY } from "../scripts/pruning.mjs";
import { list } from "../scripts/pruning-list.mjs";
import { spanOf } from "../scripts/pruning-record.mjs";
import { R, agents, cases, floor, loud, named, numbers, p, passed, quiet, still, unknown, unreached, young } from "../scripts/pruning-scratch.mjs";
import { calledOf, hooksOf, removalOf, ruleTexts } from "../scripts/pruning-questions.mjs";
import { regular, whenOf } from "../scripts/reading.mjs";
import { ROOT, rulesOf } from "../scripts/rules.mjs";

const rules = Array.from({ length: 200 }, (_, i) => R("tasks/test.md", `A rule read when the task calls for it ${i}`));
const first = rules.at(-1), tool = R("tools/test.md", "A tool's rule");
const none = [...rules, tool, floor].map(r => r.key);
const proposals = Object.fromEntries(none.map(key => [key, { mark: "case", why: "why ".repeat(250), noForm: "a judgement" }]));
proposals[first.key] = { mark: "check", by: "#9", why: "one line", form: "a line" };
proposals[floor.key] = { mark: "goes", why: "never fired" };
proposals["tasks/old.md: Gone"] = { mark: "move" };
delete proposals[tool.key];
const steps = { ".github/workflows/tests.yml": [{ name: "A and B", run: "node scripts/a.mjs" }], ".github/workflows/own.yml": [{ name: "C", run: "node scripts/c.mjs" }] };
const input = { all: [...rules, tool, floor, quiet, loud, agents, still, young, unknown, unreached, passed], none, proposals, steps, named, numbers, cases,
  starts: new Set([first.key, agents.key, still.key]), toolStarts: new Set([tool.key]), record: { prunings: p }, since: "2026-09-01",
  joined: r => r === young ? 3 : r === unknown ? null : 40 };
// A path outside any hook command gives no evidence of delivery. A correction names Loud independently.
const pathOnly = { ...input, hooks: hooksOf('{"env":{"EXAMPLE":"scripts/a.mjs"}}') };
const note = list(pathOnly), text = note.join("\n"), full = list({ ...pathOnly, full: true }).join("\n");
assert.deepEqual(note, list(input), "the path affects only the detailed reason");
for (const report of [text, full]) assert.match(report, /2026-11-01 has no exact end.*overlap.*twice/u);
const explained = list({ ...input, noChecks: { [floor.key]: "only a session sees the breach" } });
assert.match(explained.join("\n"), /1\. Floor .*goes.*noCheck.*rare and severe harm/u);
const cutoff = "2026-11-03T10:00:00Z", later = "2026-11-03T12:00:00Z";
const exact = { ...p.at(-1), to: cutoff }, next = { at: "2026-11-03" };
const record = { prunings: [exact, next] };
assert.ok(list({ ...input, record: { prunings: [exact] }, full: true })
  .some(line => line.includes(quiet.key) && line.includes(`no recorded step failure from ${exact.from} to ${cutoff}`)));
const initial = spanOf({ prunings: [] }, Date.parse(later));
assert.deepEqual(initial, { from: "2026-09-02T12:00:00Z", to: later });
assert.equal((Date.parse(initial.to) - Date.parse(initial.from)) / 864e5, EVERY * 31,
  "the first span covers 31 days per month of the published pruning interval");
const span = spanOf(record, Date.parse(later));
assert.deepEqual(span, { from: cutoff, to: later });
Object.assign(next, span, { recorded: true });
assert.equal(spanOf(record, Date.parse(later) + 1000).from, later);
const current = list({ ...input, record }).join("\n");
assert.ok(current.includes(cutoff) && current.includes(later) && !current.includes("overlap"));
const old = structuredClone(input.record);
assert.deepEqual(spanOf(old, Date.parse(later)), { from: "2026-11-01T00:00:00Z", to: later });
assert.deepEqual(old, input.record);
assert.match(list({ ...input, record: { prunings: [...p, next] } }).join("\n"), /2026-11-01 has no exact end.*overlap/u);
assert.ok(full.length > 65536 && text.length <= 64000, `note ${text.length}, full ${full.length}`);
assert.match(full, /Its proposal: case, .*why why .*No form a check could hold: a judgement/u);
assert.match(text, /node scripts\/pruning\.mjs --full/u);
assert.match(note[0], /^- No holder: 202 rules .*reports\/unheld/u);
assert.match(note[1], /A rule read when the task calls for it 199 .*role.*check.*#9.*form/u);
assert.match(note[2], /A tool's rule .*tool.*no proposal/u);
assert.match(text, /1\. Floor .*goes.*missing form.*rare and severe harm/u);
assert.match(text, /take out .*tasks\/old.md: Gone/u);
assert.equal(text.split("no check or staged case holds it").length, 2);
for (const { key } of input.all) assert.ok(text.includes(key), key);
assert.match(text, /A process rule .*moves.*no.*yes/u);
assert.match(text, /Quiet .*goes.*no.*yes/u);
assert.match(text, /Unreached .*goes.*yes.*no/u);
assert.match(text, /Loud .*cheaper.*yes.*yes.*9s.*2.*3.*1/u);
assert.ok(text.indexOf(loud.key) < text.indexOf(still.key));
assert.match(text, /Too early.*Young \(3\)/u);
assert.match(text, /could not be read from git.*Unknown/u);
assert.match(text, /review guidelines.*owner's yes/u);
assert.match(text, /guards against rare and severe harm, judged by its staged case alone/u);
for (const report of [text, full]) {
  assert.match(report, /reach means possible delivery.*only Claude settings/u);
  assert.match(report, /path alone cannot show whether a hook ran, delivered the rule, intervened or changed an outcome.*coverage on other providers/u);
  assert.match(report, /A shared step cannot identify which check failed/u);
  // #3353. Check the mention and the old misstatement. Review judges the explanation.
  const words = report.toLowerCase().replace(/\s+/gu, " ");
  assert.ok(words.includes("workflow") && words.includes(" named steps"), "mention named steps in the workflow guidance");
  assert.ok(!words.includes("workflow match covers every step"));
  assert.ok(report.includes("tasks/rules.md") && report.includes("orchestrator"), "route comparisons to the orchestrator");
  assert.match(report, /An intervention alone cannot show harm prevented/u);
  assert.match(report, /Silence cannot rule out deterrence/u);
  assert.doesNotMatch(report, /its check fired|its check never fired|it changes nothing/u);
}
assert.match(full, /Loud: it stays,.*Reaches the session: yes, Claude settings mention scripts\/a\.mjs\. Costs/u);
assert.match(text, /Loud — cheaper \| yes yes \(correction\)/u);
assert.match(text, /Still — cheaper \| yes yes \(case\)/u);
assert.match(text, /Quiet .*need 21×5=105 /u);
assert.match(text, /A process rule .*start 30×40=1200 /u);
const listings = picked => ({ ...input, called: { [quiet.file]: "the kinds bug" }, record: { prunings: [{ ...exact, merged: 10, picked }] } });
assert.match(list(listings({})).join("\n"), /Quiet .*need 21×0=0 /u);
assert.match(list(listings(undefined)).join("\n"), /Quiet .*need 21×\?=\? /u);
assert.match(list({ ...listings({}), full: true }).join("\n"), /Quiet: .*yes, scripts\/reading\.mjs can select it for the kinds bug \(0 merged PRs listed the file\).*21 bytes on need × 0 merged PRs listing the file under "Read for it:".*Span estimate 0 bytes/u);

const file = "tools/claude-auto-mode.md", guide = regular(ROOT, file), when = whenOf(guide);
const auto = rulesOf(file, guide).find(r => r.lead === "Auto mode may refuse");
assert.equal(when.start, false);
const conditional = { ...input, all: [...input.all, auto], toolStarts: new Set([...input.toolStarts, auto.key]),
  called: { [file]: calledOf(when) }, joined: () => 20,
  record: { prunings: [{ ...exact, merged: 20, picked: {}, prevented: { [auto.key]: 1 } }] } };
const bytes = Buffer.byteLength(auto.text);
const detailAuto = list({ ...conditional, full: true }).find(line => line.startsWith(`- ${auto.key}:`));
assert.match(detailAuto, /1 correction names it.*Reaches the session: yes, tool startup assumed from the file path; scripts\/reading\.mjs can select it for the kinds cloud, host \(0 merged PRs listed the file\)/u);
assert.ok(detailAuto.includes(`${bytes} bytes assuming tool startup × 20 merged PRs. Estimated maximum ${bytes * 20} bytes at one copy per PR`));
assert.ok(list(conditional).some(line => line.includes(`${auto.key} — cheaper | yes yes (correction) | tool ${bytes}×20=${bytes * 20} `)));
assert.match(text, /bytes × merged PRs = estimated span bytes.*For need, count only PRs listing the file under "Read for it:".*For start and tool, assume one copy per PR \(the tool maximum\).*\? means uncounted/u);

// #2551: a scheduled check, a project workflow and a review exemption. No staged pass fills the gap.
const exemptions = R("tasks/reviews.md", "Review exemption"), project = R("tasks/setup.md", "Checkout");
const silence = { ...input, cases: [], all: [...input.all, exemptions, project],
  steps: { ...steps, ".github/workflows/core.yml": [{ name: "Checkout" }],
    ".github/workflows/queue-only.yml": [{ name: "Proof", run: "node scripts/queue-only.mjs" }],
    ".github/workflows/look.yml": [{ name: "Look", run: "node scripts/look.mjs" }] },
  named: { ...named, [agents.key]: "check: scripts/look.mjs, in part", [project.key]: "check: .github/workflows/core.yml",
    [exemptions.key]: "check: scripts/queue-only.mjs" },
  joined: r => { assert.equal(r, loud, `unexpected candidate: ${r.key}`); return 40; } };
for (const full of [true, false]) {
  const report = list({ ...silence, full }).join("\n");
  for (const r of [agents, quiet, project, exemptions]) assert.ok(report.includes(r.key));
  assert.match(report, /its checks hold it only in part/u);
  assert.match(report, /core pull request.*exemption/u);
  assert.match(report, /Loud.*cheaper/u);
}

// Both renderings keep the rule's coverage gap beside its independent workflow gap.
const security = R("tasks/reviews.md", "Security"), look = ".github/workflows/look.yml";
const withGaps = { ...silence, all: [...silence.all, security],
  steps: { ...silence.steps, ".github/workflows/security-review.yml": [{ name: "Review", run: "node scripts/security-review.mjs" }] },
  named: { ...silence.named, [security.key]: ["check: scripts/security-review.mjs, in part", "check: scripts/review-assessment.mjs, in part"] },
  record: { prunings: [{ ...p.at(-1), unreadFires: [look] }] } };
const gapsFull = list({ ...withGaps, full: true }).join("\n"), gapsShort = list(withGaps).join("\n");
for (const [rule, why] of [
  [agents, "the workflow history cannot identify every failed step for scripts/look.mjs"],
  [security, "the workflow lookup found no direct step match for scripts/review-assessment.mjs"],
]) {
  const gaps = `${why}; its checks hold it only in part`;
  assert.ok(gapsFull.includes(`${rule.key} (${gaps})`), `full report: ${rule.key}`);
  assert.ok(gapsShort.includes(`- Not judged (1) because ${gaps}.\n  - ${rule.key}\n`), `short report: ${rule.key}`);
}
// #3357. A job gate shares the workflow with a heading check. Two rules share a script.
const shared = R("tasks/b.md", "Shared"), heading = R("AGENTS.md", "Project impact");
const workflow = ".github/workflows/tests.yml";
const same = { ...input, all: [...input.all, shared, heading],
  steps: { ...steps, [workflow]: [{ name: "A and B", run: "node scripts/a.mjs && node scripts/b.mjs" },
    { name: "Heading", run: "node scripts/heading.mjs" }, { name: "Gate", run: "test $result = success" }] },
  named: { ...named, [shared.key]: ["check: scripts/a.mjs", "check: scripts/b.mjs"], [heading.key]: "check: " + workflow },
  record: { prunings: [{ ...p.at(-1), prevented: { [shared.key]: 1 } }] } };
const short = list(same).join("\n"), details = list({ ...same, full: true });
assert.match(short, /Shared — cheaper \| yes yes \(correction\)/u);
assert.match(short, /Not judged .*2 recorded step failures.*#A and B.*cannot identify.*\n  - tasks\/b.md: Loud/u);
assert.match(details.find(l => l.startsWith("- " + shared.key + ":")), /yes, 1 correction names it.*2 recorded step failures.*#A and B.*cannot identify/u);
assert.match(details.join("\n"), /Loud \(2 recorded step failures.*#A and B.*cannot identify.*only in part/u);
// The gate must also hold back the move and removal otherwise supported by a whole case passing.
const gate = { ...same, record: { prunings: [{ ...exact, fired: { [workflow + "#Gate"]: 1 }, prevented: {} }] },
  named: { ...same.named, [quiet.key]: "check: " + workflow, [agents.key]: "check: " + workflow },
  joined: rule => { assert.ok(![heading, quiet, agents].includes(rule), rule.key); return input.joined(rule); } };
for (const full of [false, true]) {
  const report = list({ ...gate, full }).join("\n");
  const observation = "1 recorded step failure on pull requests (" + workflow + "#Gate)";
  for (const rule of [quiet, agents, heading]) {
    assert.ok(report.includes(full ? rule.key + " (" + observation : "  - " + rule.key + "\n"), rule.key);
  }
  if (!full) assert.ok(report.includes("- Not judged (3) because " + observation));
  assert.doesNotMatch(report, /Project impact (—|: it stays)|1 recorded step failure.*#Heading/u);
}
const empty = { ...input, record: { prunings: [] } };
assert.ok(list(empty).join("\n").length < 65536 && list(empty).at(-1).startsWith("- No pruning is recorded"));
const one = { ...empty, none: [tool.key], proposals: { [tool.key]: { mark: "check", why: "a short reason" } } };
assert.deepEqual(list(one), list({ ...one, full: true }));
assert.match(text, /U3, U4, U5.*U1, U2/u);
assert.match(text, /A process rule .*findings; outcome: robust/u);
assert.match(text, /U3 .*case \(no issue\), noForm/u);

// Many judgement rows alongside the long proposals and unjudged rules. Even the final row must remain addressable.
const mixed = Array.from({ length: 350 }, (_, i) => R("tasks/test.md", `A different rule that names its own question ${i}`));
const additional = Object.fromEntries(mixed.slice(0, 140).map((r, i) => [r.key, i % 2 ? named[loud.key] : named[quiet.key]]));
const all = [...input.all, ...mixed], extended = { ...cases[0], holds: [...cases[0].holds, ...Object.keys(additional)] };
const expanded = structuredClone(input.record);
for (const [key, holder] of Object.entries(additional)) if (holder === named[loud.key]) expanded.prunings.at(-1).prevented[key] = 1;
expanded.prunings.at(-1).without[extended.name].removal = removalOf(extended, ruleTexts(all));
const batch = list({ ...input, all, named: { ...named, ...additional }, record: expanded,
  cases: [extended, ...cases.slice(1)] }).join("\n");
assert.ok(batch.length < 65536 && mixed.every(r => batch.includes(r.key)), `mixed note ${batch.length}`);
assert.match(batch, /question 139 — cheaper/u);
assert.match(batch, /question 138 — goes/u);

// The unjudged line alone exceeds the limit, even with no proposals.
const unheld = Array.from({ length: 410 }, (_, i) => R("tasks/b.md", `Rule ${i}`));
const many = { ...input, none: [], proposals: {}, all: unheld };
assert.ok(list({ ...many, full: true }).some(l => l.length > 65536));
assert.ok(list(many).join("\n").length < 65536 && list(many).includes("  - tasks/b.md: Rule 409"));
const indexed = list({ ...input, wrong: "a".repeat(65536) }).join("\n");
assert.ok(indexed.length < 65536 && indexed.includes("--full for each file") && indexed.includes("U and J number"));
for (const brief of [text, indexed, list(empty).join("\n")]) {
  assert.match(brief, /Role and start mark role startup\. Tool assumes startup based on the file path\. Need means on demand\. Actual reading is unknown\./u);
}
assert.match(indexed, /U1 — role, check #9, form/u);
assert.match(indexed, /J1 — goes \| no yes/u);
assert.match(indexed, /J2 — moves \| no yes/u);
assert.match(indexed, /J3 — goes \| yes no/u);
const huge = list({ ...many, all: unheld.map(r => R(r.file, r.lead.repeat(40))) });
assert.ok(huge.join("\n").length < 65536 && huge.includes("  - N410"));
const past = list({ ...many, all: Array.from({ length: 7000 }, (_, i) => R("tasks/b.md", `Rule ${i}`)) });
assert.ok(past.join("\n").length < 65536 && past[0].includes("--full") && past[1].includes("7000 not judged"));

// #3124. The short and detailed notes must both keep a lead from the previous span.
const check = ".github/workflows/own.yml#C";
const checkSpan = (at, checks, unreadWeak = []) => ({ at, checks, unreadWeak, recorded: true });
const before = checkSpan("2026-09-01", { [check]: { weak: 2 } }, [3]);
const now = checkSpan("2026-11-01", {});
const costsIn = (prunings, full = false) => list({ ...input, record: { prunings }, full });
const detail = lines => lines.find(l => l.startsWith(`- Check ${check}:`));
for (const verbose of [false, true]) {
  const rows = costsIn([now, before], verbose);
  assert.match(detail(rows), /no current row.*previously weak on 2 PRs.*[Ww]eigh.*maintained tool/u);
  assert.ok(rows.some(l => l.includes("0 steps, 0 failures")));
  const empty = { ...now, unreadFires: [] };
  const historical = costsIn([empty, { at: before.at, checks: before.checks }], verbose);
  assert.ok(historical.some(l => l.includes("Previous") && l.includes("unreadWeak unavailable") && l.includes("unreadFires unavailable")));
  assert.ok(historical.some(l => l.includes("Current") && l.includes("unreadWeak empty") && l.includes("unreadFires empty")));
  const partial = costsIn([before, { ...now, unreadWeak: null, unreadFires: ["unknown"] }], verbose);
  assert.ok(partial.some(l => l.includes("Current") && l.includes("unreadWeak unavailable") && l.includes("unreadFires") && l.includes("failures")));
  assert.ok(partial.some(l => l.includes("Previous") && l.includes("unassigned") && l.includes("unreadFires unavailable")));
  assert.ok(rows.some(l => l.includes("unassigned") && l.includes("unreadWeak")));
}
assert.match(detail(costsIn([before, checkSpan(now.at, undefined)])), /current counts unread.*previously weak on 2 PRs/u);
assert.match(detail(costsIn([checkSpan(before.at, {}), checkSpan(now.at, before.checks)])), /weak on 2 PRs.*[Ww]eigh/u);
assert.equal(detail(costsIn([before, now, checkSpan("2026-12-01", {})])), undefined);

// Even in disjoint time windows, the same PR can have a new finding in each.
const row = { [check]: { weak: 1, fired: 1, stopped: 1, wrongly: 2, rounds: 1 } };
for (const from of ["2026-09-15", "2026-10-01"]) {
  const spans = [
    { ...before, checks: row, from: "2026-09-01T00:00:00Z", to: "2026-10-01T00:00:00Z" },
    { ...now, checks: row, from: from + "T00:00:00Z", to: "2026-12-01T00:00:00Z" },
  ];
  const copy = structuredClone(spans), lines = costsIn(spans);
  assert.match(detail(lines), /1 stop identifier, 2 reports.*weak on 1 PR.*previously weak on 1 PR.*verify.*distinct PRs/u);
  assert.doesNotMatch(lines.join("\n"), /2 of the 1|weak on 2 PRs|NaN|undefined/u);
  assert.match(lines.join("\n"), /most stops were wrong is unknown.*count each distinct stopped PR once/u);
  assert.deepEqual(spans, copy);
}
const partial = costsIn([{ ...now, checks: { ...row, [".github/workflows/tests.yml#A and B"]: { fired: 4 } }, unreadFires: ["unresolved"] }]);
assert.match(partial.join("\n"), /2 steps, 5 failures, 2 \+ unread check\/report pairs.*1 \+ unread check\/stop identifier pairs/u);
assert.ok(partial.some(l => l.includes("unreadFires")) && !partial.some(l => l.includes("unresolved")));

console.log(`Pruning note ${text.length} characters, detailed list ${full.length}. Mixed note ${batch.length}. All assertions passed.`);
