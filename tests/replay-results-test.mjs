// Guards step 3 of #692's point 13 plan (reports/2026-12-05-the-reading-trial-plan.md; scripts/replay-decide.mjs,
// replay-results.mjs and the reading in replay-read.mjs): the decision rule's tests, each against numbers worked by
// hand, its verdicts ahead, behind, level and too few to tell, the blinding that voids the judge's ranking, a staged
// case one setup fails, and the noise that raises the smallest cost difference; the results kept outside the copies,
// each build's cost and the rule files it read, the staged cases' verdicts and the later faults, each of another shape
// refused; and the reading's own refusals of a results folder inside the replays' folder, or results with no prices. On scratch repositories made here; gh is never called. Test data is made up.
//
//   node tests/replay-results-test.mjs
import fs from "node:fs";
import path from "node:path";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";
import { gitExec } from "../scripts/git-entry.mjs";
import { RULE, compare, costVerdict, decide, holm, linesOf, noiseOf, qualityOf, ratioOf, signP, streamOf, wilcoxonP } from "../scripts/replay-decide.mjs";
import { LIMITS, costOf, faultsFrom, measurements, openedIn, pricesFrom, readBytes, recordsIn, stagedFrom, startReading } from "../scripts/replay-results.mjs";
import { print, readFolder, readMode } from "../scripts/replay-read.mjs";
import { cloneReplay } from "../scripts/replay.mjs";
import { recordOf } from "../scripts/replay-record.mjs";
import { MAIN_REF, SETUPS_FILE } from "../scripts/replay-start.mjs";

const { ok, done } = tally();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b) => Math.abs(a - b) < 1e-9;

// --- the tests the rule takes together ---
ok(near(signP(5, 5), 1 / 32) && near(signP(3, 5), 0.5) && signP(0, 0) === 1 && signP(0, 7) === 1,
  "the sign test's one-sided p is the chance of as many or more under even odds");
ok(near(wilcoxonP([1, 2, 3, 4, 5]), 1 / 32) && near(wilcoxonP([1, -2, 3, 4, 5]), 3 / 32) && near(wilcoxonP([1, 1, -1, 2]), 0.25) && wilcoxonP([]) === 1 && wilcoxonP([0, 0]) === 1 && near(wilcoxonP([-1, -2]), 1),
  "the signed-rank test's p is exact, zeros dropped and tied sizes given their mean rank, as worked by hand");
ok(same(holm([0.01, 0.04, 0.03, 0.5]), [true, true, true, false]) && same(holm([0.03, 0.03, 0.03, 0.03]), [false, false, false, false]) && same(holm([0.02, 0.9]), [true, false]),
  "Holm's method rejects in order while each p lies under the share of 0.1 left, and stops at the first that does not");
const draws = seed => { const next = streamOf(seed); return Array.from({ length: 5 }, next); };
ok(same(draws("692"), draws("692")) && !same(draws("692"), draws("693")) && draws("692").every(x => x >= 0 && x < 1), "the bootstrap's stream is the same for the same seed, and another for another");
const pairs = Array.from({ length: 12 }, (_, i) => ({ x: 6 + (i % 3), y: 9 + (i % 4) }));
const ratio = ratioOf(pairs);
ok(same(ratio, ratioOf(pairs)) && ratio.low <= ratio.estimate && ratio.estimate <= ratio.high && near(ratio.estimate, pairs.reduce((s, p) => s + p.x, 0) / pairs.reduce((s, p) => s + p.y, 0)),
  "the ratio of totals is read with its interval, the same each time from the plan's seed", JSON.stringify(ratio));
ok(costVerdict({ estimate: 0.8, low: 0.7, high: 0.9 }) === "lower" && costVerdict({ estimate: 0.95, low: 0.85, high: 0.99 }) === "level" && costVerdict({ estimate: 0.85, low: 0.78, high: 1.02 }) === "too few to tell"
  && costVerdict({ estimate: 1.3, low: 1.15, high: 1.5 }) === "higher" && costVerdict({ estimate: 1, low: 0.9, high: 1.1 }) === "level"
  && costVerdict({ estimate: 1, low: 0.7, high: 1.1 }) === "too few to tell" && costVerdict(null) === "too few to tell" && costVerdict({ estimate: 0.85, low: 0.75, high: 0.95 }, 0.2) === "too few to tell",
  "the cost reads lower or higher only past the smallest difference with its interval wholly on one side of 1, level only inside the band");

// --- the comparisons ---
const row = (id, setup, o = {}) => ({ id, setup, tool: "claude", model: "opus", effort: "high", blocking: 0, cost: 10, rank: null, guess: null, repeats: null, twice: 0, ...o });
const build = (n, make) => Array.from({ length: n }, (_, i) => make(String(i + 1), i)).flat();
const verdictOf = (rows, staged = {}, x = "C", y = "A") => compare(linesOf(rows), staged, x, y);
const ahead = verdictOf(build(10, (id, i) => [row(id, "A", { cost: 10 + i % 3 }), row(id, "C", { cost: 7 + i % 3 })]));
const behind = verdictOf(build(10, id => [row(id, "A"), row(id, "C", { blocking: 2, cost: 7 })]));
const level = verdictOf(build(10, id => [row(id, "A"), row(id, "C")]));
const few = verdictOf(build(1, id => [row(id, "A"), row(id, "C", { cost: 5 })]));
ok(ahead.verdict === "ahead" && ahead.quality === "no worse" && ahead.cost === "lower" && behind.verdict === "behind" && behind.quality === "worse" && behind.tests[0].rejected
  && level.verdict === "level" && few.verdict === "too few to tell" && few.lines === 1,
  "a setup is ahead where no worse and cheaper, behind where its blocking findings are worse whatever its cost, level where alike, too few to tell on one line",
  JSON.stringify([ahead, behind, level, few].map(c => [c.verdict, c.quality, c.cost])));
const rankedBelow = (guessed, y = "A", x = "C") => build(10, (id, i) => [row(id, y, { rank: 1, guess: guessed ? { rules: "many" } : null, cost: 10 + i % 2 }), row(id, x, { rank: 2, guess: guessed ? { rules: "few" } : null, cost: 10 + i % 2 })]);
const seen = verdictOf(rankedBelow(false)), unblinded = verdictOf(rankedBelow(true));
ok(seen.quality === "worse" && seen.tests.some(t => t.name.startsWith("the judge's ranking") && t.rejected) && unblinded.blinding?.failed && unblinded.tests.length === 3
  && !unblinded.tests.some(t => t.name.startsWith("the judge's ranking")) && unblinded.quality === "no worse",
  "the judge ranking one setup below the other makes it worse, unless the judge's guesses told the setups apart, when its ranking counts for nothing", JSON.stringify(unblinded.blinding));
ok(verdictOf(rankedBelow(true, "B"), {}, "C", "B").blinding?.failed && verdictOf(rankedBelow(true, "C", "D"), {}, "D", "C").blinding === null,
  "the blinding is measured where one setup reads many rules and the other few, and not where both read alike");
const failing = verdictOf(build(10, id => [row(id, "A"), row(id, "C")]), { "a-case": { A: "pass", C: "fail" }, "b-case": { A: "pass", C: "pass" } });
ok(same(failing.failsHere, ["a-case"]) && failing.tests.at(-1).k === 1 && failing.tests.at(-1).n === 1,
  "a staged case one setup fails and the other passes is named with the comparison, and counted in its sign test");
const repeats = verdictOf(build(10, id => [row(id, "A", { repeats: false }), row(id, "C", { repeats: true })]));
ok(repeats.quality === "worse" && repeats.tests.find(t => t.name.startsWith("later faults")).k === 10, "later faults one setup repeats and the other does not make it worse");

// --- only like assignments pair (#692, "Model, effort and sessions") ---
const mismatchedPairs = build(8, id => [row(id, "A", { model: "y" }), row(id, "C", { model: "x", effort: "low", cost: 5 })]);
const excluded = decide(mismatchedPairs).join("\n");
ok(excluded.includes("- C against A: TOO FEW TO TELL, over 0 lines") && excluded.includes("Excluded 8 (model, effort)")
  && excluded.includes("Effective settings are unknown"),
  "eight cheaper builds with different assignments cannot put C ahead, and the decision names omitted pairs and limits", excluded);
const sparse = build(2, id => [row(id, "C", { effort: null }), row(id, "A", { effort: null })]);
const differences = [{ tool: "codex" }, { model: "fable" }, { effort: "low" }, { effort: null }];
const mixed = differences.flatMap((o, i) => [row(`line-${i + 1}`, "A", { rank: 2, repeats: true, guess: { rules: "many" } }),
  row(`line-${i + 1}`, "C", { ...o, cost: 50, rank: 1, blocking: 5, repeats: false, guess: { rules: "few" } })]);
const matched = ["opus", "fable"].flatMap((model, i) => [row(String(i + 3), "C", { cost: 5, model }), row(String(i + 3), "A", { model })]);
const filtered = verdictOf([...mixed, ...sparse, ...matched], { held: { A: "pass", C: "fail" } });
ok(filtered.lines === 2 && filtered.costs === 2 && filtered.ratio?.estimate === 0.5 && filtered.verdict === "ahead"
  && filtered.excluded.includes("Excluded 1 (effort).") && filtered.excluded.includes("Excluded line-1 (tool).")
  && filtered.blinding?.n === 0 && same(filtered.tests.map(t => t.n), [0, 0, 0, 1]) && same(filtered.failsHere, ["held"]),
  "tool, model or effort differences and missing historical efforts stay out of all paired measures, matched models pool and staged cases stand");
const unknownLabels = [{ tool: undefined, model: undefined, effort: undefined }, { effort: "UNKNOWN" }, { tool: null }, { model: "" }, { effort: " " }, { tool: ["claude"] }];
ok(unknownLabels.every(o => verdictOf(["A", "C"].map(setup => row("1", setup, o))).lines === 0),
  "two absent assignments cannot prove a match");
const otherNoise = build(8, id => [row(id, "A", { rank: 2 }), row(id, "A2", { cost: 20, rank: 1, effort: "low" }), row(id, "C", { cost: 6 })]);
const omitted = noiseOf(linesOf(otherNoise), {});
ok(omitted.lines === 0 && !omitted.raised && omitted.logCost === null && omitted.twice === null && omitted.blocking === null
  && omitted.ranked === 0 && decide(otherNoise).join("\n").includes("- C against A: AHEAD"),
  "an incompatible A2 contributes no noise and cannot raise the threshold for a valid C against A");

// --- the noise ---
const noisy = build(8, id => [row(id, "A"), row(id, "A2", { cost: 20 })]);
const noise = noiseOf(linesOf(noisy), {});
ok(noise.comparison.verdict === "behind" && noise.raised && near(noise.cost, 0.5) && noise.lines === 8 && near(noise.logCost, 0),
  "where A2 against A reads anything but level or too few to tell, the smallest cost difference is raised to the one it showed", JSON.stringify(noise));
const calm = noiseOf(linesOf(build(8, id => [row(id, "A"), row(id, "A2")])), {});
ok(!calm.raised && calm.cost === RULE.cost && calm.comparison.verdict === "level", "a level noise leaves the smallest cost difference at the plan's");
const printed = decide([...noisy, ...build(8, id => [row(id, "C", { cost: 6 })])]).join("\n");
ok(printed.includes("raised from 0.1 to 0.500") && printed.includes("- C against A: TOO FEW TO TELL") && printed.includes("- C against B: TOO FEW TO TELL, over 0 lines"),
  "the printout gives the noise first, then each comparison at the raised difference: C at 6 of A's 10 is no longer lower", printed);
const startKept = decide(build(10, (id, i) => [row(id, "B", { cost: 7 + i % 3 }), row(id, "C", { cost: 10 + i % 3 })])).join("\n");
ok(startKept.includes("- B against C: AHEAD") && startKept.includes("- C against B: BEHIND"),
  "B is read against C on its own, so the plan's \"B ahead\" (keep the rules at the start) can be read, not only C behind", startKept);

// --- the plan's numbers, each held by a case worked by hand that fails where it changes ---
// (qualityOf over four lines whose blocking differences are `diffs`; no judge, fault or staged case speaks, and four
// differences of one sign give the signed-rank test no p below 1/16, over the 0.1 / 4 its first step asks, so it never rejects)
const boundOf = diffs => qualityOf(key => key === "blocking" ? diffs.map(d => [d, 0]) : [], {}, "C", "A");
const steady = boundOf([0.54, 0.54, 0.54, 0.54]), over = boundOf([0.56, 0.56, 0.56, 0.56]);
ok(steady.quality === "no worse" && over.quality === "too few to tell" && !steady.tests.some(t => t.rejected) && !over.tests.some(t => t.rejected),
  "the bound on the excess of blocking findings reads no worse below 0.55 and not above it: four lines each 0.54 over give a bound of 0.54, each 0.56 over one of 0.56",
  JSON.stringify([steady.bound, over.bound]));
const spread = boundOf([0, 0, 0, 1]);
ok(near(spread.bound, 0.5705) && spread.quality === "too few to tell",
  "the bound is the mean plus 1.282 standard errors: differences 0, 0, 0 and 1 have mean 0.25, sample standard deviation 0.5, standard error 0.5 / 2 = 0.25, so 0.25 + 1.282 * 0.25 = 0.5705", String(spread.bound));
// (twenty-six pairs, 13 of them x 1 over y 1 and 13 x 0 over y 1: a resample's total is the number of the first kind over
// 26, a Binomial(26, 1/2), whose cumulative chance is 0.038 up to 8, 0.084 up to 9 and 0.163 up to 10, and 0.837 up to 15,
// 0.916 up to 16 and 0.962 up to 17: the 5th percentile is 9 / 26, the 95th 17 / 26, and the 2.5th (8 / 26), 10th
// (10 / 26), 90th (16 / 26) and 97.5th (18 / 26) each another)
const halves = ratioOf(Array.from({ length: 26 }, (_, i) => ({ x: i < 13 ? 1 : 0, y: 1 })));
ok(near(halves.low, 9 / 26) && near(halves.high, 17 / 26) && near(halves.estimate, 0.5),
  "the interval is the bootstrap's 5th and 95th percentile of 10,000 resamples", JSON.stringify(halves));
const raisedAt = (blocking, cost) => noiseOf(linesOf(build(8, id => [row(id, "A"), row(id, "A2", { blocking, cost })])), {});
const slight = raisedAt(2, 9.5), plain = raisedAt(2, 8);
ok(slight.comparison.verdict === "behind" && !slight.raised && slight.cost === RULE.cost && plain.comparison.verdict === "behind" && plain.raised && near(plain.cost, 0.2),
  "the noise raises the smallest cost difference only where the cost A2 against A showed is above 0.10: a ratio of 0.95 is not, a ratio of 0.8 raises it to 0.2",
  JSON.stringify([slight.cost, plain.cost]));

// --- the results kept outside the copies ---
const tmp = scratchDir("replay-results-");
const write = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
const usage = (id, n, model = "claude-opus-x") => JSON.stringify({ type: "assistant", message: { id, model, usage: { input_tokens: n, cache_creation_input_tokens: n, cache_read_input_tokens: n, output_tokens: n } } });
const prices = pricesFrom("opus:4,5,0.2,20/sonnet:2.4,3,0.12,12");
const paid = usage("m1", 1e6), zero = usage("z", 0), synthetic = usage("m2", 0, "<synthetic>");
ok(near(costOf([[paid, synthetic, paid].join("\n"), paid], prices), 29.2) && costOf([], prices) === null
  && near(costOf([usage("m1", 1e6), usage("h1", 1e6, "claude-sonnet-x")], prices), 29.2 + 17.52) && costOf([usage("h1", 1e6, "claude-haiku-x")], prices) === null
  && costOf([usage("u1", 1, "another")], prices) === null,
  "a build's cost prices each answer once at its model family's prices, a helper's on another model at its own, and is not read where a family that used tokens has none");
ok(near(costOf([usage("versioned", 1e6, "CLAUDE-3-5-SoNnEt-20241022")], prices), 17.52),
  "replay still prices a supported Claude model with a version prefix");

const rounded = paid.replace('"input_tokens":1000000', '"input_tokens":1000000.00000000001');
ok(costOf([rounded], prices) === null && costOf([paid, rounded], prices) === null && near(costOf([paid], prices), 29.2),
  "a fractional JSON counter cannot price a replay alone or after a valid transcript");
const invalid = [
  ...["", "  ", "{}", "null", "{", '{"type":"response_item"}', '{"type":"assistant","message":{}}'].map(text => [text]),
  [paid.replace('"input_tokens":1000000,', ""), "m1"], [paid.replace("1000000", "-1"), "m1"],
  [paid.replace("1000000", '"1"'), "m1"], [paid.replace("1000000", "1.5"), "m1"],
  [paid.replace("1000000", "9007199254740992"), "m1"], [rounded, "m1"],
  [paid.replace("1000000", '0,"input_tokens":1')], [paid.replace('"m1"', '""')],
  [paid.replace('"id":"m1"', '"id":"first","id":"last"')],
  [paid.replace("claude-opus-x", "other-opus-x"), "m1"],
  ...["unrelated-nonopus", "x-sonnet-experiment", "claude-opusx"].map(model => [usage("foreign", 1, model), "foreign"]),
  [usage("z", 0, "foreign"), "z"],
  [synthetic.replace('"input_tokens":0', '"input_tokens":1e-8900')],
];
ok(invalid.every(([text]) => costOf([text], prices) === null && costOf([paid, text], prices) === null
  && (!text.trim() || costOf([paid + "\n" + text], prices) === null)),
  "no empty, foreign, malformed or incomplete session can price a build, alone, as a helper or among valid answers");
ok(costOf([paid, usage("m1", 1, "claude-sonnet-x")], prices) === null &&
  costOf([usage("s", 0, "<synthetic>")], prices) === null && costOf([zero], new Map()) === null,
  "conflicting model identities, synthetic messages alone and missing prices provide no cost evidence");
const updated = usage("m1", 2e6);
ok(costOf([zero], prices) === 0 && near(costOf([paid + "\n" + updated], prices), 58.4)
  && near(costOf(['{"type":"user","message":{"content":"a prompt"}}\n' + paid + "\n"], prices), 29.2),
  "measured zero stands, a resumed answer counts at its last usage, and ordinary non-answer events do not obscure a measured answer");
ok(costOf([paid, updated], prices) === null && costOf([updated, paid], prices) === null
  && near(costOf([updated, paid + "\n" + updated], prices), 58.4),
  "separate transcripts must agree on the final count for an answer regardless of filename order");
ok(["", "4,5,0.2,20", "opus:4,5,0.2", "opus:4,5,0.2,20/opus:4,5,0.2,20", "gpt:1,1,1,1", "opus:4,5,0.2,20/", "opus:1234567,1,1,1", "Opus:4,5,0.2,20"].every(t => pricesFrom(t) === null)
  && pricesFrom("haiku:1,1.25,0.1,5")?.get("haiku")?.join() === "1,1.25,0.1,5",
  "the prices are refused where a part has another shape, a family is not session-cost.mjs's, or one is given twice");
const use = (cwd, name, input) => JSON.stringify({ type: "assistant", cwd, message: { id: "m", content: [{ type: "tool_use", name, input }] } });
// Invalid rows exclude their transcript. Identifiable answers can still be shared.
const opening = use("/w", "Read", { file_path: "AGENTS.md" });
ok(invalid.filter(([text]) => text.trim()).every(([bad, id]) => {
  const expected = new Set(["m1", "z"]);
  if (id) expected.add(id);
  return [[bad, paid, zero], [paid, bad, zero], [paid, zero, bad]].every(rows => {
    const observed = new Map();
    const m = measurements([[opening, ...rows].join("\n")], prices, "claude", new Map(), observed);
    return m.cost === null && !m.readable && same([...observed.keys()].sort(), [...expected].sort());
  });
}), "a rejected row leaves identifiable IDs available for reuse checks and adds no synthetic, ambiguous or tool-only ID");
const incomplete = [use("/w", "Read", {}), use("relative", "Read", { file_path: "x" }), use("/w", "Bash", { command: 0 })];
ok(incomplete.every(event => {
  const m = measurements([paid + "\n" + event], prices);
  return near(m.cost, 29.2) && !m.readable;
}), "unusable tool events invalidate reading estimates independently of measured usage");
const opened = openedIn([[use("/w", "Read", { file_path: "/w/floor/a.md" }), use("/w", "Read", { file_path: "/elsewhere/x.md" }), use("/w", "Bash", { command: "cat 'AGENTS.md' | head; sed -n 1p ../out/tasks/x.md" }),
  use("/w", "Edit", { file_path: "/w/./tasks/b.md" }), "{ not json", JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", name: "Read", input: { file_path: "/w/roles/c.md" } }] } }),
  use("w", "Read", { file_path: "roles/d.md" })].join("\n")], ["/w"]);
// (a session or helper in a folder below the copy's root, or in a link to it, names the same files from the root)
const below = openedIn([[use("/w/tasks", "Read", { file_path: "/w/tasks/reviews.md" }), use("/w/tasks", "Bash", { command: "cat ../floor/z.md roles.md" }),
  use("/real/w/tools", "Read", { file_path: "/real/w/roles/e.md" })].join("\n")], ["/w", "/real/w"]);
ok(opened.has("floor/a.md") && opened.has("AGENTS.md") && opened.has("tasks/b.md") && !opened.has("x.md") && ![...opened].some(f => f.includes("..") || f.startsWith("/")) && !opened.has("roles/c.md") && !opened.has("roles/d.md")
  && same([...below].filter(f => f.endsWith(".md")).sort(),["floor/z.md", "roles/e.md", "tasks/reviews.md", "tasks/roles.md"]),
  "the files a session opened are those its tools named inside the copy, through Read, Edit or a shell command, each from the copy's root wherever in it, or in a link to it, the tool ran; a record with no whole folder, or a line that does not read, names none", JSON.stringify([...opened, ...below]));
// (the Grep tool reads the file or folder its path names, the session's folder where it has none; a recursive shell search
// reads a folder through, and a command that only names a folder, as a `cd` does, reads none)
const searched = openedIn([[use("/w", "Grep", { pattern: "x", path: "/w/tasks/reviews.md" }), use("/w/tasks", "Grep", { pattern: "x" }), use("/w", "Grep", { pattern: "x", path: "/elsewhere" }),
  use("/w", "Bash", { command: "grep -rn foo floor/" }), use("/w", "Bash", { command: "rg foo roles" }), use("/w", "Bash", { command: "cd /w/tools && grep foo x.md" }),
  use("/w", "Bash", { command: "cd /w && grep -rn setup scripts/ ; ls reports && rg foo core-changes\ngrep foo agents -r" }),
  use("/w", "Bash", { command: "grep -rnE \"foo|bar\" boards/ && rg 'a\\|b' guides; grep -rn \"two kits\" cases/" })].join("\n")], ["/w"]);
ok(searched.has("tasks/reviews.md") && searched.has("tasks/") && searched.has("floor/") && searched.has("roles/") && !searched.has("./") && !searched.has("tools/") && !searched.has("/elsewhere/")
  && searched.has("scripts/") && searched.has("core-changes/") && searched.has("agents/") && !searched.has("setup/") && !searched.has("reports/") && !searched.has("foo/") && searched.has("boards/") && searched.has("guides/") && searched.has("cases/") && !searched.has("kits/") && !searched.has("bar/"),
  "Grep's path counts as read, a file or a folder, and so does a folder a recursive shell search names; a folder only named, or searched outside the copy, none", JSON.stringify([...searched]));
const folderSizes = new Map([["tasks/a.md", 4], ["tasks/sub/b.md", 8], ["tasks/c.mjs", 16], ["taskz/d.md", 32], ["roles/e.md", 64], ["AGENTS.md", 128]]);
ok(readBytes(new Set(), new Set(["tasks/"]), folderSizes) === 12 && readBytes(new Set(["AGENTS.md"]), new Set(["./"]), folderSizes) === 4 + 8 + 64 + 128
  && readBytes(new Set(), new Set(["tasks"]), folderSizes) === 0,
  "a folder read through counts every rule file below it, once, and no file of another folder of a like name or that is code");
const texts = { "CLAUDE.md": "@AGENTS.md\n@tools/claude.md\n", "AGENTS.md": "@floor/security.md\n@AGENTS.md\n", "floor/security.md": "", "tools/claude.md": "@../../etc/passwd\n", "chain/0.md": "" };
for (let i = 1; i <= 7; i++) texts[`chain/${i}.md`] = `@${i - 1}.md\n`;
const start = startReading(f => texts[f] ?? null), deep = startReading(f => f === "CLAUDE.md" ? "@chain/7.md\n" : texts[f] ?? null);
ok(same([...start].sort(), ["AGENTS.md", "CLAUDE.md", "floor/security.md", "tools/claude.md"]) && deep.has("chain/3.md") && !deep.has("chain/2.md") && deep.size === LIMITS.imports + 1,
  "a session's start reads the entry file and what it imports, each once, none outside the copy, at most five deep", JSON.stringify([...deep]));
const sizes = new Map([["CLAUDE.md", 10], ["AGENTS.md", 100], ["floor/security.md", 1000], ["scripts/x.mjs", 5000], ["tasks/b.md", 7]]);
ok(readBytes(start, new Set(["floor/security.md", "scripts/x.mjs", "tasks/b.md", "tasks/gone.md"]), sizes) === 10 + 100 + 1000 + 7,
  "what it read is the bytes of the rule files read at its start and opened after, each once, at the copy's start; code and a file not there count nothing");
const records = path.join(tmp, "records");
write(records, "a.jsonl", "x\n");
write(records, "helpers/b.jsonl", "y\n");
write(records, "notes.txt", "z\n");
write(tmp, "outside.jsonl", "secret\n");
fs.symlinkSync(path.join(tmp, "outside.jsonl"), path.join(records, "c.jsonl"));
const many = path.join(tmp, "many");
for (let i = 0; i <= LIMITS.records; i++) write(many, `${i}.jsonl`, "x\n");
ok(same(recordsIn(records), ["x\n", "y\n"]) && recordsIn(path.join(tmp, "none")) === null && recordsIn(many) === null && recordsIn(path.join(records, "a.jsonl")) === null,
  "a build's records are the .jsonl files in its folder and one below, a link out of it none; no folder, or more records than the bound, reads as none");
const stagedFine = { "outsider": { A: "pass", C: "fail" } };
ok(same(stagedFrom(stagedFine), stagedFine) && [null, [], "pass", 7, {}, { x: "pass" }, { x: { A: "maybe" } }, { x: { E: "pass" } }, { "<b>x</b>": { A: "pass" } }, { "../x": { A: "pass" } }, { [`x${"y".repeat(40)}`]: { A: "pass" } }].every(r => stagedFrom(r) === null || same(r, {})),
  "staged.json is read only as cases, each a word, mapping setups to pass or fail; another type, markup, a path, a setup out of range or a name too long is refused");
ok(same(faultsFrom({ "line-12+7+19": { A: false } }), { "line-12+7+19": { A: false } })
  && faultsFrom({ "line-12+7+12": { A: false } }) === null, "later faults take a grouped id in order and refuse a repeated issue");
ok(same(faultsFrom({ 7: { A: true, C: false }, "line-12": { B: true } }), { 7: { A: true, C: false }, "line-12": { B: true } })
  && [null, [], { 0: { A: true } }, { 7: { A: "yes" } }, { 7: { A2: 1 } }, { "../7": { A: true } }, { ["1".repeat(10)]: { A: true } }, { 7: [] }].every(r => faultsFrom(r) === null),
  "faults.json is read only as replays' ids mapping setups to whether the rebuild repeats the fault");

// --- the reading, given the results ---
const git = (dir, ...args) => gitExec(args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
Object.assign(process.env, { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" });
const commit = (dir, message) => { git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", message); return git(dir, "rev-parse", "HEAD"); };
const source = path.join(tmp, "core");
fs.mkdirSync(source);
git(source, "init", "-q", "-b", "main");
write(source, "CLAUDE.md", "@AGENTS.md\n");
write(source, "AGENTS.md", `${"a".repeat(99)}\n`);
write(source, "floor/f.md", `${"f".repeat(49)}\n`);
write(source, "lib/x.js", "x\n");
const base = commit(source, "the base");
write(source, "lib/y.js", "y\n");
const merged = commit(source, "the merge");
// (the trial's record on origin/main, where the reading takes each setup's list of changes from: here each changes nothing)
git(source, "checkout", "-q", "--detach");
write(source, SETUPS_FILE, JSON.stringify({ start: base, setups: Object.fromEntries(["A", "B", "C", "D"].map(s => [s, { tree: "0".repeat(40) }])) }));
git(source, "update-ref", MAIN_REF, commit(source, "the trial's record"));
git(source, "checkout", "-q", "main");
const folder = path.join(tmp, "copies"), dir = path.join(folder, "A-7");
fs.mkdirSync(folder);
cloneReplay(source, dir, { branch: "replay/7", base });
write(dir, "replay.json", JSON.stringify(recordOf({ pr: 7, issue: 3, base, merged, setup: "A", tool: "claude", model: "opus", made: "x" })));
write(dir, "lib/y.js", "y\n");
write(dir, "floor/f.md", "a builder's own change, never counted\n".repeat(20));
commit(dir, "the build");
const results = path.join(tmp, "results");
write(results, "A-7/builder.jsonl", [usage("m1", 1e6), use(dir, "Read", { file_path: path.join(dir, "floor", "f.md") })].join("\n"));
const read = readFolder(folder, source, null, () => [{ conclusion: "success" }], "node -e 0", { results: { folder: results, prices: new Map([["opus", [4, 5, 0.2, 20]]]), faults: { 7: { A: true } } } });
const built = read.rows.find(r => r.setup === "A");
ok(built && near(built.cost, 29.2) && built.read === "@AGENTS.md\n".length + 100 + 50 && built.repeats === true && !read.unread.length,
  "a build's cost, the rule files it read sized at its start (not as it left them), and whether it repeats the later fault are read from the results outside the copy", JSON.stringify(read));
ok(readFolder(folder, source, null, () => [{ conclusion: "success" }], "node -e 0").rows.find(r => r.setup === "A").cost === null, "with no results, its cost and reading are not read, never none");

const measure = () => readFolder(folder, source, null, () => [], null,
  { results: { folder: results, prices } }).rows.find(r => r.setup === "A");
write(results, "A-7/helpers/b.jsonl", "{}");
const partial = measure();
ok(partial?.cost === null && partial.read === null,
  "a foreign helper leaves both build measures unknown, including any assumed startup imports");
const secondPair = cost => verdictOf(build(2, (id, i) => [row(id, "A", { cost: 58.4 }), row(id, "C", { cost: i ? cost : 29.2 })]));
const verdict = secondPair(partial?.cost);
ok(verdict.costs === 1 && verdict.verdict === "too few to tell", "a partial build cannot supply the second cost pair");
write(results, "A-7/helpers/b.jsonl", synthetic);
const missing = measure(), insufficient = secondPair(missing?.cost);
ok(missing?.cost === null && missing.read === null && insufficient.costs === 1 && insufficient.verdict === "too few to tell"
  && secondPair(built.cost).verdict === "ahead", "a synthetic-only helper cannot turn a single measured pair into a win");
write(results, "A-7/helpers/b.jsonl", usage("h1", 1e6, "claude-haiku-x") + "\n" + use(dir, "Read", { file_path: "AGENTS.md" }));
const unpriced = measure();
ok(unpriced?.cost === null && unpriced.read === built.read, "a missing price alone does not erase a transcript's reads");
fs.rmSync(path.join(results, "A-7/helpers/b.jsonl"));
write(results, "A-7/builder.jsonl", zero);
const tokensOnly = measure();
ok(tokensOnly?.cost === 0 && tokensOnly.read === null, "token counts alone cannot establish read coverage");
write(dir, "replay.json", JSON.stringify(recordOf({ pr: 7, issue: 3, base, merged, setup: "A", tool: "codex", model: "gpt", made: "x" })));
const mismatched = measure();
ok(mismatched?.cost === null && mismatched.read === null, "a different launcher cannot inherit a Claude price or entry file");
const expectedId = "33333333-3333-4333-8333-333333333333";
const envelope = JSON.stringify({ source: "codex-account", expectedId,
  snapshot: { threadUsage: { threadId: expectedId, groups: [{ totalTokens: 0 }] } } });
write(results, "A-7/builder.jsonl", envelope);
const launcher = measure(), report = print([built, launcher], []);
ok(launcher?.cost === null && launcher.read === null && report.includes("Codex thread estimate") &&
  report.includes("total 0.") && report.includes("estimated") && !report.includes(expectedId),
  "launcher coverage stays separate from estimated cost and reading, preserves native zero and keeps identifiers private");

const snapshots = new Map();
const observe = text => measurements([text], prices, "codex", snapshots).snapshot;
const first = observe(envelope);
ok(first?.line && observe(envelope.replace('Tokens":0', 'Tokens":1'))?.line === null && first.line === null,
  "even a refreshed snapshot of the same session cannot be attributed to two builds");
ok(!measurements([envelope], prices).snapshot && !observe(envelope.padEnd(1024 * 1024 + 1))
  && !observe(envelope.replace(expectedId, "../private")) && !observe(envelope.replace(expectedId, "<markup>"))
  && !observe(envelope.replace(expectedId, "44444444-4444-4444-8444-444444444444"))
  && !measurements([envelope, paid], prices, "codex").snapshot && costOf([paid, envelope], prices) === null,
  "wrong launcher, oversized, hostile, mismatched or mixed session observations provide no build totals");

// A fresh session per build, including the noise run. Reuse across lines even when the helper counts differ.
const copies = path.join(tmp, "reuse");
fs.mkdirSync(copies);
for (const line of [8, 9]) for (const setup of ["A", "A2", "C"]) {
  const name = `${setup}-line-${line}`, copy = path.join(copies, name);
  cloneReplay(source, copy, { branch: `line/${line}`, base });
  write(copy, "replay.json", JSON.stringify(recordOf({ line, issue: line, base, setup, tool: "claude", model: "opus", effort: "high" })));
  write(results, `${name}/builder.jsonl`, setup === "C" ? paid : usage(name, 2e6));
  if (setup === "A2") write(results, `${name}/helpers/h.jsonl`, usage("private-helper", line * 1e6));
}
const reused = readFolder(copies, source, null, () => [], null, { results: { folder: results, prices } });
const byLine = linesOf(reused.rows.map(r => ({ ...r, blocking: 0 })));
const comparison = compare(byLine, {}, "C", "A"), repeated = noiseOf(byLine, {});
ok(!reused.unread.length && reused.rows.length === 6 && reused.rows.every(r => r.setup === "A" ? near(r.cost, 58.4) : r.cost === null)
  && !JSON.stringify(reused).includes("private-helper") && !print(reused.rows, []).includes("private-helper"),
  "a shared builder or helper answer voids both costs, leaves unrelated builds priced and keeps answer IDs private");
ok(comparison.costs === 0 && comparison.verdict === "too few to tell" && repeated.comparison.costs === 0 && !repeated.raised,
  "reused answers cannot decide the comparison or raise the noise threshold");

// One valid cost pair. The other C build shares an answer with a damaged noise transcript.
write(results, "C-line-8/builder.jsonl", usage("distinct", 1e6));
for (const [position, text] of [
  ["before a malformed row", paid + "\n{}"],
  ["after a malformed row", "{}\n" + paid],
  ["in a row with a rounded counter", rounded],
]) {
  write(results, "A2-line-9/helpers/h.jsonl", text);
  const damaged = readFolder(copies, source, null, () => [], null, { results: { folder: results, prices } });
  const lines = linesOf(damaged.rows.map(r => ({ ...r, blocking: 0 })));
  const remaining = compare(lines, {}, "C", "A");
  ok(!damaged.unread.length && damaged.rows.length === 6 && lines["line-9"].A2.cost === null && lines["line-9"].C.cost === null
    && near(lines["line-8"].C.cost, 29.2) && near(lines["line-8"].A.cost, 58.4) && near(lines["line-9"].A.cost, 58.4)
    && remaining.costs === 1 && remaining.verdict === "too few to tell",
    `a shared answer ${position} cannot supply a winning second cost pair`,
    JSON.stringify({ noiseCost: lines["line-9"].A2.cost, candidateCost: lines["line-9"].C.cost, costs: remaining.costs, verdict: remaining.verdict }));
}

// --- what the reading refuses ---
const refusal = options => { try { readMode(folder, { blind: false, source, host: null, check: "node -e 0", ...options }, m => { throw new Error(m); }); return null; } catch (e) { return e.message; } };
const logWas = console.log;
console.log = () => {};
const said = {
  resultsInside: refusal({ results: path.join(folder, "A-7"), prices: "opus:4,5,0.2,20" }),
  holdsFolder: refusal({ results: tmp, prices: "opus:4,5,0.2,20" }), noPrices: refusal({ results }), badPrices: refusal({ results, prices: "opus:4,5" }), noFolder: refusal({ results: "" }),
};
write(results, "staged.json", JSON.stringify({ x: { A: "maybe" } }));
said.badStaged = refusal({ results, prices: "opus:4,5,0.2,20" });
fs.rmSync(path.join(results, "staged.json"));
const fine = refusal({ results, prices: "opus:4,5,0.2,20" });
console.log = logWas;
ok(said.resultsInside?.includes("lies inside the replays' folder") && said.holdsFolder?.includes("or holds it")
  && said.noPrices?.includes("--results needs --prices") && said.badPrices?.includes("--results needs --prices") && said.noFolder?.includes("--results takes a folder")
  && said.badStaged?.includes("staged.json has another shape") && fine === null,
  "the reading refuses a results folder that is none, inside the replays' folder or holding it, results with no prices, and a staged.json of another shape", JSON.stringify(said));

done("the trial's results' reader");
