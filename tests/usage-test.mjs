// #534: only consistent observations of the intended session count, once and without a PR allocation.
// Invented App Server v2 and ccusage 20.1.3 reports.
// The CLI and its isolation from the Claude tally are in session-cost-test.mjs.
import { observation, observedLine, usageLine } from "../scripts/usage.mjs";
import { costMend, NO_COST } from "../scripts/pr-cost.mjs";
import { priced, print, reading, readings, summed, sumOf, table } from "../scripts/core-cost.mjs";
import { builderOf, familiesOf } from "../scripts/builder-trial.mjs";
import { dollarsOf } from "../scripts/cheaper-trial.mjs";
import { HEADING, MEASURES, outcomesFrom } from "../scripts/outcomes.mjs";
import { gather, report as monthly } from "../scripts/outcomes-read.mjs";
import { mended } from "../scripts/mend.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const expectedId = "33333333-3333-4333-8333-333333333333";
const wrap = (source, snapshot) => ({ source, snapshot, expectedId });
const line = envelope => usageLine(JSON.stringify(envelope));
const total = { inputTokens: 4100, cachedInputTokens: 1100, outputTokens: 300, totalTokens: 4400, reasoningOutputTokens: 75 };
const thread = (counts = total) => wrap("codex-thread", { threadId: expectedId, turnId: "private",
  tokenUsage: { total: counts, last: { ...total, outputTokens: 250, totalTokens: 4350 }, modelContextWindow: 12000 } });
const whole = line(thread());
ok(whole === "Observed tokens (Codex thread): input 4100, read 1100, written unknown, output 300, reasoning 75, total 4400." &&
  observedLine(whole), "the cumulative thread snapshot alone, including reasoning once, with no inferred cache write count");
ok(line(thread({ ...total, cacheWriteInputTokens: 44 })) === whole.replace("written unknown", "written 44"),
  "a cache write is a breakdown of input, never added again");
const account = (...groups) => wrap("codex-account", { summary: { lifetimeTokens: 125000 },
  threadUsage: { threadId: expectedId, estimatedUsageCreditsMicros: 7000, nativeUsageUsdMicros: 40, groups } });
const group = { model: "model-one", reasoningEffort: "high", speed: "normal", inputTokens: 10, cachedInputTokens: 6,
  netNewInputTokens: 4, outputTokens: 2, totalTokens: 12, estimatedUsageCreditsMicros: 5000 };
const other = { ...group, reasoningEffort: "low", outputTokens: 3, totalTokens: 13, cachedInputTokens: null };
const mixed = account(group, other), details = observation(mixed);
ok(line(mixed) === "Observed tokens (Codex thread estimate): input 20, read unknown, written unknown, output 5, reasoning unknown, total 25." &&
  details?.groups[0].model === group.model && details.groups[1].effort === "low" && !JSON.stringify(details).includes(expectedId),
"distinct account groups, partial cache unknown, no credits, account totals or private identifiers, local observed settings");
ok(line(account({ totalTokens: 0 })).includes("output unknown, reasoning unknown, total 0.") &&
  line(account({ inputTokens: 1 })).endsWith("total unknown."), "measured zero and missing counts stay distinct");
ok(!line(account(group, group)) && !line(account(group, { ...group, totalTokens: 50 })) &&
  !line(account({ ...group, netNewInputTokens: 0 })) && !line(account({ ...group, model: "../../private" })),
"conflicting totals, duplicate groups, inconsistent net input or unsafe metadata cannot supply evidence");

const partial = { cachedInputTokens: 9, outputTokens: 4, totalTokens: 13 };
const fits = line(account(partial));
ok(fits.includes("input unknown, read 9") && observedLine(fits) &&
  !line(account({ ...partial, totalTokens: 10 })) && !observedLine(fits.replace("total 13", "total 10")),
"known cache and output must together fit the total even with unknown input, on receipt and in a description");
const incomplete = { cachedInputTokens: 50, netNewInputTokens: 60, totalTokens: 110 };
ok(line(account(incomplete)).includes("input unknown") && !line(account({ ...incomplete, totalTokens: 80 })) &&
  !line(account({ ...incomplete, outputTokens: 1 })) && !line(account({ netNewInputTokens: 101, totalTokens: 0 })),
"net new and cached input are disjoint lower bounds when the input measurement is absent");

ok(!line(account({ ...incomplete, outputTokens: 5, totalTokens: 116 })) &&
  line(account({ ...incomplete, outputTokens: 5, totalTokens: 115 })).includes("input unknown"),
"known net new, cached and output counts must account for the full total without inventing missing input");

const claudeModel = { modelName: "claude-sonnet-4", cacheCreationTokens: 950, cacheReadTokens: 1800, inputTokens: 6000, outputTokens: 600 };
const claude = wrap("ccusage-claude", { sessionId: expectedId, totalTokens: 9350, modelBreakdowns: [claudeModel],
  entries: [{ ...claudeModel, model: "private" }] });
const sessionFile = "rollout-2026-10-01T12-00-00-" + expectedId, directory = "2026/10/01";
const row = { inputTokens: 3000, cacheReadTokens: 1100, cacheCreationTokens: 0, outputTokens: 300, reasoningOutputTokens: 75, totalTokens: 4400 };
const selected = (counts, isFallback) => wrap("ccusage-codex", { sessionId: directory + "/" + sessionFile, directory, sessionFile,
  ...counts, models: { "gpt-5.2-codex": { ...counts, isFallback } } });
const codex = selected(row, false);
function rawCount(report, field, value, replacement) {
  const text = JSON.stringify(report);
  const wire = text.replace(`"${field}":${JSON.stringify(value)}`, `"${field}":${replacement}`);
  if (wire === text) throw new Error(`fixture has no matching ${field}`);
  return wire;
}
const rawAdjust = (report, field, replacement) => rawCount(report, field, "raw", replacement);
ok(usageLine(rawAdjust(account({ ...group, netNewInputTokens: "raw" }), "netNewInputTokens", "4.00000000000000000001")) === "" &&
  usageLine(rawCount(thread({ ...total, cacheWriteInputTokens: 0 }), "cacheWriteInputTokens", 0, "1e-700")) === "",
  "the native wire check also covers optional cached-write and fresh-input measurements");
ok(usageLine(rawCount(codex, "cacheCreationTokens", 0, "-9e-8000")) === "" &&
  usageLine(rawAdjust(wrap(codex.source, { ...codex.snapshot, models: { sample: { ...row, isFallback: false,
    inputTokens: "raw" } } }), "inputTokens", "3000.000000000000000001")) === "" &&
  usageLine(rawCount(claude, "totalTokens", 9350, "9350.000000000000000001")) === "" &&
  usageLine(rawCount(claude, "inputTokens", 6000, "6000.000000000000000001")) === "",
  "both selected-report totals and model rows check the raw spelling of their token counters");
ok(usageLine(rawAdjust(account({ ...group, estimatedUsageCreditsMicros: "raw" }), "estimatedUsageCreditsMicros", "1.5")) === line(account(group)) &&
  usageLine(rawAdjust(wrap(claude.source, { ...claude.snapshot, entries: [{ inputTokens: "raw" }] }),
    "inputTokens", "1e-8000")) === line(claude) &&
  usageLine(rawAdjust(wrap(claude.source, { ...claude.snapshot, modelBreakdowns: [{ ...claudeModel, totalTokens: "raw" }] }),
    "totalTokens", "1.5")) === line(claude), "amounts, overlapping Claude entries and unused row fields keep their existing meaning");
const selectionLine = text => !observedLine(text) && observedLine(text, { includeSelections: true });
ok(line(claude) === "Selected tokens (ccusage Claude, session and completeness unverified): input 8750, read 1800, written 950, output 600, reasoning unknown, subtotal 9350." &&
  line(codex) === "Selected tokens (ccusage Codex, session and completeness unverified): input 4100, read 1100, written unknown, output 300, reasoning 75, subtotal 4400.",
"the selected ccusage models counted once, never their overlapping entries or totals");
const observed = observation(codex)?.selection;
ok(observed?.groups[0].written === null && observed.counts.written === null && observed.counts.total === 4400 &&
  selectionLine(line(codex)) && !selectionLine(line(codex).replace("written unknown", "written 0")),
"ccusage emits zero for absent Codex cache writes, so both readers keep them unknown and preserve the reported subtotal");
ok([true, "true", "false", null, undefined, 0, {}].every(flag => !line(selected(row, flag))) && line(codex),
"each selected Codex model requires an explicit false fallback flag");
const writes = selected({ ...row, inputTokens: 2900, cacheCreationTokens: 100 }, false);
const missing = selected({ ...row, inputTokens: 4100, cacheReadTokens: 0, reasoningOutputTokens: 0 }, false);
ok(line(writes).includes("written 100") && selectionLine(line(writes)) &&
  line(missing).endsWith("input 4100, read unknown, written unknown, output 300, reasoning unknown, subtotal 4400.") &&
  selectionLine(line(missing)) && observation(missing).selection.groups[0].fresh === null,
"positive cache writes count once, and defaults for reads and reasoning cannot prove zero or uncached input");
const zeroOut = selected({ ...row, outputTokens: 0, reasoningOutputTokens: 0, totalTokens: 4100 }, false);
ok(line(zeroOut).endsWith("output unknown, reasoning unknown, subtotal 4100.") && selectionLine(line(zeroOut)) &&
  !selectionLine(line(codex).replace("subtotal 4400", "subtotal unknown")) &&
  !selectionLine(line(codex).replace("input 4100", "input unknown")) &&
  !selectionLine(line(codex).replace("output 300", "output unknown")) &&
  !line(selected({ ...row, outputTokens: 0 }, false)),
"Codex defaults never hide contradictory counts or allow a public breakdown without the required counters");
const noCache = wrap(claude.source, { sessionId: expectedId, totalTokens: 8400,
  modelBreakdowns: [{ ...claudeModel, cacheCreationTokens: 0 }] });
ok(line(noCache).endsWith("input unknown, read 1800, written unknown, output 600, reasoning unknown, subtotal unknown.") &&
  selectionLine(line(noCache)) && !selectionLine(line(noCache).replace("written unknown", "written 0")),
"Claude omits defaulted cache counters from its computed total, leaving the input and total uncertain");
const another = { ...row, inputTokens: 2900, cacheCreationTokens: 100, isFallback: false };
const twoModels = wrap(codex.source, { ...codex.snapshot, inputTokens: 5900, cacheCreationTokens: 100, cacheReadTokens: 2200,
  outputTokens: 600, reasoningOutputTokens: 150, totalTokens: 8800, models: { ...codex.snapshot.models, another } });
ok(line(twoModels).includes("written unknown") && line(twoModels).endsWith("subtotal 8800.") && selectionLine(line(twoModels)) &&
  !line(wrap(codex.source, { ...twoModels.snapshot, cacheCreationTokens: 0, inputTokens: 6000 })) &&
  !line(wrap(claude.source, { ...claude.snapshot, modelBreakdowns: [{ ...claudeModel, isFallback: true }] })),
"one uncertain model keeps its sum unknown only after the raw totals agree and each model uses the provider's fields");
ok(!line(wrap(codex.source, { ...codex.snapshot, sessionId: expectedId })) &&
  !line(wrap(codex.source, { ...codex.snapshot, reasoningOutputTokens: 0 })) &&
  !line(wrap(claude.source, { ...claude.snapshot, totalTokens: 0 })), "a session file, a session id and counts must agree");
for (const e of [thread(), mixed, claude, codex]) {
  const one = line(e);
  ok(one && costMend("text\r\n" + one) === null && !reading(one) && !line({ ...e, expectedId: expectedId.replace("3", "4") }) &&
    !line({ ...e, requested: "high" }) && !line({ ...e, snapshot: { ...e.snapshot, ...account(group).snapshot, ...thread().snapshot } }),
  e.source + " checks the expected ID, gives no answers or allocation and rejects mixed sources");
}
ok([null, [], true, {}, thread({}), account(), account(null), account({ totalTokens: null }), wrap("codex-account", { summary: {} }),
  wrap("codex-thread", { rateLimits: {} }), wrap("other", thread().snapshot)].every(v => !line(v)),
"missing evidence, non-objects, limits, summaries and unfamiliar sources are unknown");
ok(["", "{", JSON.stringify(thread()) + "\n" + JSON.stringify(thread()), JSON.stringify(thread()).replace('"total":', '"total":null,"total":')]
  .every(text => usageLine(text) === ""), "empty, broken, concatenated or duplicate-key JSON gives no line");
ok(["<script>", "../../etc", -1, 1.5, Number.MAX_SAFE_INTEGER + 1, "1", {}, null, 301].every(reasoningOutputTokens =>
  !line(thread({ ...total, reasoningOutputTokens }))) && !line(thread({ ...total, cachedInputTokens: 4101 })),
"markup, paths, non-counts, unsafe numbers and impossible subtotals are refused");
ok(!line(account({ model: "a", totalTokens: Number.MAX_SAFE_INTEGER }, { model: "b", totalTokens: 1 })) &&
  !line(account({ model: "a", inputTokens: 1 }, { model: "b", outputTokens: 1 })) &&
  !line(wrap(codex.source, { ...codex.snapshot, reasoningOutputTokens: null, models: { x: { ...row, isFallback: false, reasoningOutputTokens: null } } })),
"overflow, disjoint partial evidence and a missing required count never turn into measured totals");
const legacy = "Session so far: 3 answers; tokens in 10, cache written 1, cache read 1, out 5.";
ok([whole.slice(0, -1), whole.replace("4400", "zero"), whole.replace("300", "75"), whole.replace("75", "unknown"),
  whole + "\n" + legacy, whole + "\n" + whole, whole + "\n" + NO_COST].every(body => costMend(body) && !reading(body)),
"neither a cut or impossible line nor overlapping evidence passes as a report");
const remedy = costMend(whole + "\n" + NO_COST);
ok(remedy && remedy.includes("paste one line") && remedy.includes("--usage") && remedy.includes(NO_COST) && mended("FAIL " + remedy),
"the conflict mend names the command and the mark for missing evidence");
const own = legacy + " This pull request: 1 answers; tokens in 3, cache written 1, cache read 0, out 1.";
const prose = "Observed tokens (estimated) in local fixtures.\n";
ok(!reading(own + "\n" + NO_COST) && !reading(own + "\n " + own), "a second record contradicts a single share");
ok(costMend(prose + NO_COST) === null && costMend(prose + whole) === null && reading(prose + own)?.own?.answers === 1,
"ordinary prose about tokens leaves the actual record intact");
const repo = "owner/project";
const pulls = readings([[1, repo, legacy], [2, repo, whole], [3, repo, NO_COST], [4, "fork/project", whole]], repo, 1);
const allocations = priced(pulls);
const rows = table(pulls.map(p => ({ kind: "own", lines: 1, observed: p.observed || p.reading, took: allocations.get(p.number) })), () => "all");
ok(!allocations.size && pulls.length === 3 && pulls[1].observed && rows[0].observed === 2 &&
  /0 of 3 +2 +1$/u.test(print(rows, true)) && summed("cost", sumOf(allocations, [2])).includes("unknown"),
"coverage distinguishes two scoped readings from missing evidence without pricing any or taking a fork's report");
const history = readings([legacy, whole, legacy.replace("3 answers", "6 answers"), legacy.replace("3 answers", "9 answers")]
  .map((body, i) => [i + 1, repo, body + "\nclaude.ai/code/session_private"]), repo, 1);
const later = priced(history);
ok(!later.size, "a snapshot and rising session totals give no PR allocation");
ok(costMend("Observed tokens (Codex thread): cut\n" + NO_COST) && !reading("Observed tokens (Codex thread): cut\n" + own),
"a malformed reserved line cannot sit beside the mark or an older charge");
const page = (n, body, session = "a") => readings([[n, repo, body + "\nclaude.ai/code/session_" + session]], repo, 1)[0];
const raised = legacy.replace("3 answers", "6 answers");
const prior = [page(1, legacy), page(2, legacy, "b")];
const conflict = [page(3, own), page(3, whole, "b")];
const next = [page(4, raised), page(5, raised, "b")];
const seen = new Set();
ok(!priced([...prior, ...conflict, ...next], seen).size && !priced([...prior, ...conflict.reverse(), ...next]).size &&
  !seen.has(3) && seen.size === 4 && priced([page(3, own), page(3, own)]).get(3)?.answers === 1,
"pages that disagree leave that PR unknown, in either order, while an identical replay counts once");
const coverage = new Set();
priced([page(1, whole), page(1, whole.replace("75", "74")), page(2, whole), page(2, whole)], coverage);
ok(!coverage.has(1) && coverage.has(2), "conflicting snapshots lose coverage, while agreeing pages keep it");
const badSource = whole.replace("Codex thread", "unknown");
ok(costMend(badSource + "\n" + whole) && !reading(badSource + "\n" + own),
"a report with an unfamiliar source cannot accompany a valid reading");
const named = sumOf(priced([page(3, own)]), [3, 3]);
ok(named.priced === 1 && named.of === 1 && named.answers === 1, "a PR named twice in one sum also counts once");
const family = name => own.replaceAll("answers;", "answers (" + name + ");");
const same = page(3, family("Sonnet")), changed = page(3, family("Opus"));
const prices = new Map([["sonnet", [1, 1, 1, 1]], ["opus", [2, 2, 2, 2]]]);
for (const pages of [[same, changed], [changed, same], [same, same]]) {
  const bodies = new Map(), counted = new Set();
  const historyRows = [prior[0], ...pages, next[0]];
  const took = priced(historyRows, counted, bodies);
  const pulls = historyRows.map(p => ({ number: p.number, body: p.body, merged_at: "2026-10-12T00:00:00Z", head: { repo: { full_name: repo } } }));
  const result = gather({ repo, owner: "owner", pulls, issues: [] }).merged;
  ok(result.length === 3 && result.filter(p => p.took).length === (pages[0] === pages[1] ? 1 : 0),
    "outcome comparisons count an agreed PR once without pricing the next session rise");
  const body = bodies.get(3), cost = dollarsOf(took.get(3), familiesOf(body), prices);
  if (pages[0] === pages[1]) ok(counted.has(3) && !took.has(4) && builderOf(body) === "Sonnet" && cost === 5e-6,
    "identical pages keep one family and one allocation");
  else ok(!counted.has(3) && !took.size && !body && builderOf(body) === null && cost === null,
    "a family conflict suppresses coverage, comparison price and attribution in either order");
}
const mending = MEASURES.find(m => m.key === "mending");
const merged = (body, number = 23) => ({ number, body, merged_at: "2026-10-12T00:00:00Z", head: { repo: { full_name: repo } } });
const fixes = merged("Fixes #7\n" + own), otherWork = merged(own);
const gathered = pulls => gather({ repo, owner: "owner", pulls, issues: [{ number: 7, labels: ["bug"] }] });
const mendingOf = pulls => mending.of(gathered(pulls), { from: 0, to: Infinity }).text;
ok([[fixes, otherWork], [otherWork, fixes]].every(pulls => {
  const { merged } = gathered(pulls);
  return merged.length === 1 && merged[0].mends === null && merged[0].took === null;
}) && gathered([fixes, fixes]).merged[0].took?.answers === 1,
"one disputed merge has no allocation or classification, while a replay keeps its charge");
ok([[fixes, otherWork], [otherWork, fixes], [fixes, otherWork, fixes]].every(pulls => mendingOf(pulls) === "none read, of 1") &&
  mendingOf([fixes, fixes]) === "1 (± 2) of 1, 100%" && mendingOf([otherWork, otherWork]) === "0 (± 0) of 1, 0%",
"repeated pages cannot decide a disputed bug closure by arrival order, while agreeing copies count once");
const mixedRate = mendingOf([fixes, otherWork, merged("Fixes #7", 24)]);
ok(mixedRate === "1 (± 2) of 1, 100% (1 not read)" &&
  outcomesFrom(`**${HEADING} in 2026-10**\n  - ${mending.label}: ${mixedRate}.`)?.includes(mixedRate),
"a disputed closure stays outside the rate and its missing count survives the project report");
const dated = { ...fixes, created_at: "2026-10-05T00:00:00Z" };
for (const [key, field] of [["merged_at", "when"], ["created_at", "created"]]) {
  const different = { ...dated, [key]: "2026-10-08T00:00:00Z" };
  ok([[dated, different], [different, dated, different]].every(pulls => {
    const d = gathered(pulls);
    return !d.sample.length && d.merged.length === 1 && d.merged[0][field] === null;
  }), "contradictory " + key + " stays unknown across reordering and replay");
}
const gh = route => JSON.stringify(route.includes("/pulls?") ? [dated, { ...dated, merged_at: "2026-11-03T00:00:00Z" }] : []);
ok(monthly({ repo, month: "2026-10", manifest: "", gh }).some(l => l.includes("1 merged task") && l.includes("conflicting dates")),
"a merge with no reliable reporting month is disclosed in the report");
const failure = MEASURES.find(m => m.key === "failed");
const failureOf = (pages, corrections = []) => failure.of({ ...gathered([dated, ...pages]), corrections },
  { from: Date.parse(dated.merged_at), to: Date.parse("2026-10-13T00:00:00Z") }).text;
const early = { ...merged("Reverts owner/project#23", 24), merged_at: "2026-10-13T00:00:00Z", title: 'Revert "x"' };
const late = { ...early, merged_at: "2026-11-20T00:00:00Z" };
const failedOnce = "1 (± 2) of 1, 100%";
ok([[early, late], [late, early], [early, late, early], [early, { ...early, title: "Other" }],
  [early, { ...early, body: "Reverts owner/project#22" }]].every(pages => failureOf(pages) === "none read, of 1"),
"disputed revert timing, title or target cannot prove or disprove failure in either page order");
ok(failureOf([early, early]) === failedOnce && failureOf([early, { ...early, merged_at: "2026-10-26T00:00:00Z" }]) === failedOnce &&
  failureOf([late, { ...late, merged_at: "2026-10-26T00:00:01Z" }]) === "0 (± 0) of 1, 0%",
"an identical replay and dates agreeing on the inclusive two-week decision keep a known result");
ok(failureOf([early, late], [{ pull: dated.number, at: early.merged_at }]) === failedOnce &&
  failureOf([early, late, { ...early, number: 25 }]) === failedOnce &&
  failureOf([early, late, { ...early, number: 25, user: { login: "dependabot[bot]" } }]) === failedOnce &&
  failureOf([early, late, { ...early, number: 25, head: { repo: { full_name: "fork/project" } } }]) === failedOnce,
"an independent correction or confirmed revert still proves failure, including bot or fork reverts");
const partiallyKnown = failureOf([early, late, { ...dated, number: 26 }]);
ok(partiallyKnown === "0 (± 0) of 1, 0% (1 not read)" &&
  outcomesFrom(`**${HEADING} in 2026-10**\n  - ${failure.label}: ${partiallyKnown}.`)?.includes(partiallyKnown),
"the failure percentage excludes disputed evidence and the count of missing outcomes reaches the summary");
ok([[early, late], [late, early]].every(pages => monthly({ repo, month: "2026-10", manifest: "",
  gh: route => JSON.stringify(route.includes("/pulls?") ? [dated, ...pages] : []) })
  .some(l => l.includes(failure.label + ": none read, of 1"))),
"October reports the affected failure as unknown when only one of two revert dates falls within two weeks");
done("usage snapshots");
