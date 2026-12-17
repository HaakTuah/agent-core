// Tests of the checks that ask a small model (core-changes/reviews.md, "A check that asks a small model is measured before it
// binds"; #1119), with no model and no network: the model's answers are handed in. Each check of scripts/model-checks/
// has a test set of both kinds and no stale measure, and is named among its rule's holders exactly while its measure
// lets it fail; a check advises until a measure of it as it stands reaches its mark, and fails nothing where it did not
// run (no key, its cap, an answer it could not read); the model's answer is data (floor rule 5), its hostile cases
// refused; a run stops at its cap (floor rule 14). Node's own modules only.
//
//   node tests/model-check-test.mjs
import fs from "node:fs";
import { mended } from "../scripts/mend.mjs";
import { scratchHistory } from "../scripts/scratch-shallow.mjs";
import { accuracy, addedOf, addedSince, answerOf, API, ask, bound, checkOf, checks, CHUNK, DIFF, fingerprintOf, guess, measureOf, onAdded, partsOf, request, standing, textOf, within } from "../scripts/model-check.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const throws = f => { try { f(); return false; } catch { return true; } };

// ---- the checks as they stand ----
const all = checks();
ok(all.some(c => c.name === "personal"), "the folder holds the check of floor rule 11");
for (const { name, check, cases, measure } of all) {
  ok(cases.some(c => c.breaks) && cases.some(c => !c.breaks), `${name}: its test set holds cases that break the rule and cases that do not`);
  ok(cases.filter(c => c.breaks).length >= check.mark.least, `${name}: its test set holds at least its least count of breaking cases, ${check.mark.least}`);
  ok(!standing(check, cases, measure).stale, `${name}: no measure stands of an earlier check, model, question or test set`,
    `Mend: run node scripts/model-check.mjs --measure ${name} with a key, or delete scripts/model-checks/${name}.measure.json, so the check advises until it is measured again`);
  if (!measure) continue;
  const from = Array.isArray(measure.answers) && measure.answers.length === cases.length
    ? measureOf(cases.map((c, i) => ({ breaks: c.breaks, answer: ["yes", "no"].includes(measure.answers[i]) ? measure.answers[i] : undefined }))) : null;
  ok(from !== null && ["tp", "fp", "fn", "tn", "unread", "breaking", "precision", "recall"].every(k => from[k] === measure[k]), `${name}: its measure keeps each case's answer, and its counts are those answers'`,
    `Mend: run node scripts/model-check.mjs --measure ${name} with a key, which writes both`);
}

// (a holder fails a pull request where its rule is broken: core-changes/holders.md; the accuracy is the evidence page's)
const holders = fs.readdirSync(new URL("../scripts/holders/", import.meta.url)).map(f => JSON.parse(fs.readFileSync(new URL(`../scripts/holders/${f}`, import.meta.url), "utf8")));
for (const { name, check, cases, measure } of all) {
  const entry = holders.find(h => h.rule === check.rule), named = [entry?.holder ?? []].flat().includes("check: scripts/model-check.mjs, in part");
  const fails = standing(check, cases, measure).fails;
  ok(Boolean(entry) && named === fails, `${name}: its rule's entry in scripts/holders/ names the runner as a check exactly while its measure lets it fail`,
    `Mend: ${fails ? "add" : "take out"} "check: scripts/model-check.mjs, in part" under "holder" in the entry whose rule is "${check.rule}"`);
}

// ---- a check of its own, for the cases below ----
const check = { rule: "a rule", question: "Does it break the rule?", model: "a-light-model", effort: "low", cap: 100_000, mark: { precision: 0.9, least: 2, why: "a reason" }, skip: ["skipped/", "LICENSE"] };
const cases = [{ lines: ["a:1: bad"], breaks: true, why: "x" }, { lines: ["a:2: bad too"], breaks: true, why: "x" }, { lines: ["a:3: fine"], breaks: false, why: "x" }];
const fingerprint = fingerprintOf(check, cases);
ok(throws(() => checkOf("x", { ...check, cap: 0 }, cases, null)) && throws(() => checkOf("x", { ...check, mark: null }, cases, null)) && throws(() => checkOf("x", check, [{ lines: "one", breaks: true, why: "" }], null)) && !throws(() => checkOf("x", check, cases, null)),
  "a check with no cap, no mark, or a test set out of shape is refused");

// ---- whether it advises or may fail ----
const measured = (over = {}) => ({ fingerprint, ...measureOf([{ breaks: true, answer: "yes" }, { breaks: true, answer: "yes" }, { breaks: false, answer: "no" }]), ...over });
ok(!standing(check, cases, null).fails, "a check not measured advises");
ok(standing(check, cases, measured()).fails, "a check whose measure of it as it stands reaches its mark may fail");
const other = { ...check, question: "Another?" };
ok(standing(other, cases, measured()).stale && !standing(other, cases, measured()).fails, "a measure of another question binds nothing, and is told as stale");
ok(standing({ ...check, model: "another-model" }, cases, measured()).stale && standing(check, [...cases, { lines: ["b"], breaks: false, why: "" }], measured()).stale, "so does a measure of another model or another test set");
ok(!standing(check, cases, measured({ precision: 0.89 })).fails && !standing(check, cases, measured({ breaking: 1 })).fails, "a measure below its mark, or of fewer breaking cases than its least, advises: a later measure below the mark sends it back");
const lone = { fingerprint, ...measureOf([{ breaks: true, answer: "yes" }, { breaks: true, answer: "no" }, { breaks: false, answer: "no" }]) };
ok(lone.precision === 1 && lone.breaking === 2 && !standing(check, cases, lone).fails && /1 yes answers, below its least of 2/u.test(standing(check, cases, lone).says),
  "a measure of fewer yes answers than its least advises, though its precision is 1: one right yes alone earns no failure", standing(check, cases, lone).says);
ok(!standing(check, cases, measured({ precision: "1" })).fails && !standing(check, cases, measured({ precision: null })).fails, "a measure whose precision is no number advises");
ok(standing(check, cases.map((c, i) => (i === 2 ? { ...c, breaks: true } : c)), measured()).stale, "so does a measure of the same cases labelled otherwise");
ok(standing({ ...check, cap: 5 }, cases, measured()).fails && standing({ ...check, mark: { ...check.mark, precision: 0.5 } }, cases, measured()).fails, "a change of the cap or the mark alone asks no new measure");

// ---- the measure ----
const m = measureOf([{ breaks: true, answer: "yes" }, { breaks: true, answer: "no" }, { breaks: true }, { breaks: false, answer: "yes" }, { breaks: false, answer: "no" }, { breaks: false }]);
ok(m.tp === 1 && m.fn === 2 && m.fp === 2 && m.tn === 1 && m.unread === 2 && m.breaking === 3 && m.precision === 0.333 && m.recall === 0.333, "precision and recall are counted, a case left unread counted as answered wrong", JSON.stringify(m));
ok(measureOf([{ breaks: false, answer: "no" }]).precision === 0, "a check that never answers yes has no precision to earn a failure with");

// ---- the model's answer, read as data (floor rule 5) ----
const answer = (text, over = {}) => ({ stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }, { type: "text", text }], usage: { input_tokens: 100, output_tokens: 5 }, ...over });
ok(answerOf(200, answer('{"answer":"yes"}')).answer === "yes" && answerOf(200, answer('{"answer":"no"}')).tokens === 105, "a yes or a no in the asked form is read, with its tokens");
const hostile = [
  ["nothing at all", 200, null], ["no object", 200, ["yes"]], ["a status that is not 200", 500, answer('{"answer":"yes"}')], ["no status", null, null],
  ["a refusal", 200, answer('{"answer":"no"}', { stop_reason: "refusal" })], ["an answer cut by its length", 200, answer('{"answer":"y', { stop_reason: "max_tokens" })],
  ["an answer too long", 200, answer(`{"answer":"yes","x":"${"a".repeat(300)}"}`)], ["an answer of the wrong type", 200, answer('{"answer":true}')],
  ["a number out of range", 200, answer('{"answer":1e999}')], ["an answer that is neither", 200, answer('{"answer":"maybe"}')], ["markup", 200, answer("<b>yes</b>")],
  ["a file path", 200, answer("/etc/passwd")], ["a field beside the answer", 200, answer('{"answer":"yes","because":"x"}')],
  ["two texts", 200, answer("", { content: [{ type: "text", text: '{"answer":' }, { type: "text", text: '"yes"}' }] })],
  ["an answer only in a block of another kind", 200, answer("", { content: [{ type: "tool_use", input: { answer: "yes" } }] })], ["a list of answers", 200, answer('[{"answer":"yes"}]')],
];
for (const [what, status, body] of hostile) ok(answerOf(status, body).unread && !answerOf(status, body).answer, `${what} is read as no answer`);
ok(answerOf(200, answer('{"answer":"yes"}', { usage: { input_tokens: -5, output_tokens: 1e12 } })).tokens === null && answerOf(200, answer('{"answer":"yes"}', { usage: "many" })).tokens === null,
  "a count of tokens out of range, or of the wrong type, is no count");

// ---- one request, its answer read within its bound (Node's fetch handed in, no network) ----
const realFetch = globalThis.fetch;
const answering = async (respond, key = "k") => { globalThis.fetch = respond; try { return await ask({ max_tokens: 1 }, key); } finally { globalThis.fetch = realFetch; } };
let sent = null, pulled = 0;
const small = await answering(async (url, init) => { sent = { url, init }; return new Response('{"answer":"no"}', { status: 200 }); }, "a-made-up-key");
ok(small.status === 200 && small.body?.answer === "no" && sent.url === API && sent.init.headers["x-api-key"] === "a-made-up-key" && sent.init.signal instanceof AbortSignal,
  "a request goes to the API with its key in its header and a time limit, and its JSON is read");
const endless = new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(1 << 16).fill(32)); } });
const flood = await answering(async () => new Response(endless, { status: 200 }));
ok(flood.status === 200 && flood.body === null && pulled < 40, "an endless answer is read no further than its bound, and is no answer", `${pulled} pieces read`);
ok((await answering(async () => new Response("<html>", { status: 502 }))).body === null && (await answering(async () => { throw new Error("down"); })).status === null,
  "an answer that is no JSON, or no answer at all, is read as none");

// ---- a run within its cap (floor rule 14) ----
const reply = text => async () => ({ status: 200, body: answer(text) });
const parts = Array.from({ length: 10 }, (_, i) => ({ lines: [`f:${i}: line`] }));
const one = guess(request(check, parts[0].lines)), most = bound(request(check, parts[0].lines));
// Keep the original JSON numbers through the stub response: JS literals would already be rounded (#2932).
const finished = JSON.stringify(answer('{"answer":"no"}', { usage: null }));
for (const [usage, tokens] of [
  ['{"input_tokens":55.000000000000001,"output_tokens":1e-8900}', null],
  ['{"input_tokens":55.000000000000001,"output_tokens":0}', null],
  ['{"input_tokens":55,"output_tokens":1e-8900}', null],
  [String.raw`{"\u0069nput_tokens":54.999999999999999,"output_tokens":0}`, null],
  [String.raw`{"input_tokens":55,"output_tokens":9,"\u006futput_tokens":0}`, null],
  ['{},"usage":{"input_tokens":55,"output_tokens":0}', null],
  ['{"input_tokens":55,"output_tokens":0}', 55],
  ['{"input_tokens":0,"output_tokens":0}', 0],
  ['{"input_tokens":10000000,"output_tokens":1,"other":{"input_tokens":1e-8900},"extra":0,"extra":1}', 10000001],
  ['{"input_tokens":10000001,"output_tokens":1}', null],
]) {
  const response = await answering(async () => new Response(finished.replace("null", usage)));
  const run = await within(check, parts.slice(0, 1), { key: "k", asking: async () => response });
  ok(run.asked[0]?.answer === "no" && run.asked[0].tokens === tokens && run.used === (tokens ?? most),
    `a finished answer with ${usage} uses ${tokens ?? most} tokens`, JSON.stringify(run));
}
const deep = "[".repeat(201) + "]".repeat(201);
ok((await answering(async () => new Response(deep))).body === null, "an answer past the JSON nesting limit is unread");
let asks = 0;
const capped = await within({ ...check, cap: most * 2 + one }, parts, { key: "k", asking: async () => { asks++; return { status: 200, body: answer('{"answer":"no"}', { usage: {} }) }; } });
ok(capped.unread === 7 && asks === 3 && capped.used === most * 3 && most > one, "a run stops before the request that would pass its cap, one whose answer gives no count held to its bytes and output's limit, and says how many it left",
  JSON.stringify({ asks, unread: capped.unread, used: capped.used, most }));
const wide = [{ lines: ["f:1: " + "名".repeat(2000)] }], ascii = guess(request(check, ["f:1: " + "a".repeat(2000)]));
asks = 0;
const held = await within({ ...check, cap: ascii + 1000 }, wide, { key: "k", asking: async () => { asks++; return { status: 200, body: answer('{"answer":"no"}') }; } });
ok(guess(request(check, ["f:1: " + "7".repeat(2000)])) >= ascii + 2000 * 2 / 3 - 1, "a run of digits is guessed at one a token, so it cannot slip past the cap",
  JSON.stringify({ digits: guess(request(check, ["f:1: " + "7".repeat(2000)])), ascii }));
ok(guess(request(check, wide[0].lines)) >= ascii + 2 * 2000 && held.unread === 1 && asks === 0, "text in another script is guessed by its bytes, so a part of it that would pass the cap is not sent",
  JSON.stringify({ wide: guess(request(check, wide[0].lines)), ascii, asks }));
asks = 0;
const late = await within(check, parts, { key: "k", until: 0, asking: async () => { asks++; return { status: 200, body: answer('{"answer":"no"}') }; } });
ok(late.unread === 10 && late.stopped === "time" && asks === 0, "a run past its time asks nothing more and says how many it left");
const slow = await onAdded([{ name: "x", check, cases, measure: null }], [{ file: "a.md", line: 1, text: "a line" }], { key: "k", until: 0, asking: reply('{"answer":"yes"}') });
ok(!slow.failed && /did not run on 1 parts: its run took its time/u.test(slow.out.join("\n")), "a run that took its time says so, and fails nothing", slow.out.join("\n"));
const counted = await within(check, parts.slice(0, 2), { key: "k", asking: reply('{"answer":"no"}') });
ok(counted.used === 210 && counted.unread === 0, "the tokens an answer counts are what the run has used");

// ---- the lines a pull request adds ----
const diff = ["diff --git a/x.md b/x.md", "--- a/x.md", "+++ b/x.md", "@@ -1,0 +2,2 @@", "+one", "+  ", "@@ -9 +10 @@", "-moved here", "+changed",
  "diff --git a/y.md b/y.md", "--- a/y.md", "+++ b/y.md", "@@ -0,0 +1 @@", "+moved here", "diff --git a/z z.md b/z z.md", "+++ \"b/z z.md\"", "@@ -0,0 +4 @@", "++++ starts with pluses",
  "diff --git a/gone.md b/gone.md", "+++ /dev/null", "@@ -1,2 +0,0 @@", "-taken out", "-  "].join("\n");
const added = addedOf(diff);
ok(JSON.stringify(added) === JSON.stringify([{ file: "x.md", line: 2, text: "one" }, { file: "x.md", line: 3, text: "  " }, { file: "x.md", line: 10, text: "changed" }, { file: "z z.md", line: 4, text: "+++ starts with pluses" }]),
  "the added lines are read with their files and lines, one moved from elsewhere left out but a blank one, a quoted name read whole", JSON.stringify(added));
const escaped = addedOf(["diff --git a/q.md b/q.md", "+++ \"b/q\\\"x\\\\y.md\"", "@@ -0,0 +1 @@", "+new"].join("\n"));
ok(JSON.stringify(escaped) === JSON.stringify([{ file: "q\"x\\y.md", line: 1, text: "new" }]), "a name git writes with escapes (a double quote, a backslash) is read as the file's own name (#2304)", JSON.stringify(escaped));
const binaryEscaped = addedOf(["diff --git a/q.png b/q.png", "Binary files a/q.png and \"b/q\\\"x.png\" differ"].join("\n"));
ok(JSON.stringify(binaryEscaped) === JSON.stringify([{ file: "q\"x.png", line: 0, binary: true }]), "a binary file whose name git writes with escapes is named as the file's own", JSON.stringify(binaryEscaped));
const ps = partsOf([...added, { file: "skipped/a.json", line: 1, text: "x" }, { file: "LICENSE", line: 1, text: "x" }, { file: "w.md", line: 1, text: "a".repeat(CHUNK * 2) }, { file: "w.md", line: 2, text: "b" }], check.skip);
const asked = ps.filter(p => p.file === "w.md").flatMap(p => p.lines).map(l => l.slice(l.indexOf(": ") + 2)).join("");
ok(ps.length === 5 && ps[0].lines.length === 2 && JSON.stringify(ps[0].spans) === "[[2,2],[10,10]]" && !ps.some(p => p.file === "LICENSE" || p.file.startsWith("skipped/")) && ps.every(p => p.lines.join("\n").length <= CHUNK) && asked === "a".repeat(CHUNK * 2) + "b",
  "blank lines and the paths a check skips are left out, each part holds one file within its size, and a long line is split across parts, none of it left unasked", JSON.stringify(ps.map(p => [p.file, p.lines.length])));

ok(DIFF.includes("--text") && DIFF.includes("--no-textconv") && DIFF.includes("--no-ext-diff") && DIFF.at(-1) === "--end-of-options",
  "git's diff reads every file as text, with no driver of the pull request's tree, so no attribute of it hides a line it adds");
const hidden = addedOf(["diff --git a/p.dat b/p.dat", "Binary files a/p.dat and b/p.dat differ", "diff --git a/n.txt b/n.txt", "+++ b/n.txt", "@@ -0,0 +1,2 @@", "+x\0y", "+plain",
  "diff --git a/t.md b/t.md", "+++ b/t.md", "@@ -0,0 +1 @@", "+kept"].join("\n"));
const split = textOf(hidden);
ok(JSON.stringify(split) === JSON.stringify({ notText: ["p.dat", "n.txt"], tooLarge: [], lines: [{ file: "t.md", line: 1, text: "kept" }] }),
  "a file git calls binary, or one with a NUL byte in a line it adds, is set apart whole as not text", JSON.stringify(split));
const named = await onAdded([{ name: "x", check, cases, measure: null }], hidden, { key: "k", asking: reply('{"answer":"no"}') });
ok(/unread: p\.dat: not text/u.test(named.out.join("\n")) && /unread: n\.txt: not text/u.test(named.out.join("\n")) && !named.failed,
  "each file that is not text is named as unread, and fails nothing", named.out.join("\n"));
const { src } = scratchHistory("model-check-", [{ day: "2026-12-01", subject: "base", files: { "keep.md": "old\n" } },
  { day: "2026-12-01", subject: "head", files: { "big.txt": `${"b".repeat(3000)}\n`, "small.md": "a line\n", "a.md": "plain a\n", "[a].md": "bracketed\n" } }]);
const since = addedSince("HEAD~1", { cwd: src, most: 1000 }), read = since.filter(a => !a.tooLarge).map(a => `${a.file}:${a.text}`).sort();
ok(JSON.stringify(read) === JSON.stringify(["[a].md:bracketed", "a.md:plain a", "small.md:a line"]) && JSON.stringify(textOf(since).tooLarge) === JSON.stringify(["big.txt"]),
  "the diff is read file by file, each path taken as it is written, and a file whose diff is past its bound is set apart whole, never failing the run", JSON.stringify(since));
const none = addedSince("HEAD~1", { cwd: src, total: 1 });
const large = await onAdded([{ name: "x", check, cases, measure: null }], since, { key: "k", asking: reply('{"answer":"no"}') });
ok(none.length === 4 && none.every(a => a.tooLarge) && /unread: big\.txt: its diff is past the bytes a run reads/u.test(large.out.join("\n")) && !large.failed,
  "past the bound of all files together, the rest are set apart too, and each is named as unread", large.out.join("\n"));
let bad = "";
try { addedSince("no-such-revision", { cwd: src }); } catch (e) { bad = e.message; }
ok(mended(`FAIL ${bad}`) && !bad.includes("?."), "a base git cannot read fails, saying its mend", bad);

// ---- what a run prints, and when it fails ----
const lines = [{ file: "a.md", line: 1, text: "a line" }];
const entry = (measure = null, over = {}) => ({ name: "x", check: { ...check, ...over }, cases, measure });
const noKey = await onAdded([entry(measured())], lines, { key: "", asking: async () => { throw new Error("asked"); } });
ok(!noKey.failed && /did not run: no key is set/u.test(noKey.out.join("\n")), "with no key a check says it did not run, asks nothing and fails nothing");
const advising = await onAdded([entry()], lines, { key: "k", asking: reply('{"answer":"yes"}') });
ok(!advising.failed && /advice: a\.md, line 1: the model answers yes$/mu.test(advising.out.join("\n")), "a check that advises reports a yes and fails nothing", advising.out.join("\n"));
const spread = await onAdded([entry()], [[2], [3], [4, " "], [5], [9, ""], [10]].map(([line, text = "x"]) => ({ file: "x.md", line, text })), { key: "k", asking: reply('{"answer":"yes"}') });
ok(/advice: x\.md, lines 2 to 5, line 10: the model answers yes$/mu.test(spread.out.join("\n")) && !spread.out.join("\n").includes(check.question),
  "a yes names its part by the spans of the added lines it holds, run on over blank ones added with them, not over the lines between, and does not print the question again", spread.out.join("\n"));
const binding = await onAdded([entry(measured())], lines, { key: "k", asking: reply('{"answer":"yes"}') });
ok(binding.failed && mended(binding.out.join("\n")), "a check whose measure earns it fails on a yes, saying its mend", binding.out.join("\n"));
const clean = await onAdded([entry(measured())], lines, { key: "k", asking: reply('{"answer":"no"}') });
ok(!clean.failed, "a check whose measure earns it passes on a no");
const unanswered = await onAdded([entry(measured())], lines, { key: "k", asking: async () => ({ status: 529, body: null }) });
ok(!unanswered.failed && /unread: a\.md, line 1: the API answered 529/u.test(unanswered.out.join("\n")), "an answer it cannot read is said as unread, and fails nothing", unanswered.out.join("\n"));
const spent = await onAdded([entry(null, { cap: 1 })], lines, { key: "k", asking: reply('{"answer":"yes"}') });
ok(!spent.failed && /did not run on 1 parts: its cap of 1 tokens is reached/u.test(spent.out.join("\n")), "a check whose cap is reached says it did not run on the rest", spent.out.join("\n"));
const shown = await onAdded([entry()], [{ file: "a\u001b[31m.md", line: 1, text: "x" }], { key: "k", asking: reply('{"answer":"yes"}') });
ok(!/\u001b/u.test(shown.out.join("\n")), "a file's name is printed with no control character");

// ---- the evidence page's lines ----
ok(/not measured yet; 3 cases, 2 that break the rule; its mark: precision 0\.9 on 2 breaking cases and 2 yes answers$/u.test(accuracy([entry()])[0]) && /precision 1 \(2 of 2 answered yes\), recall 1 \(2 of 2\), 0 unread/u.test(accuracy([entry(measured({ day: "2026-12-01", model: "m" }))])[0]),
  "each check's line gives its standing, its test set and its mark, and its measure where one stands", accuracy([entry()])[0]);

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
