// Tests the shape check (scripts/shape.mjs): the verdict against a base: what a baseline lists, a baseline that only
// shrinks against the base, an entry that joins because the check reads more, one given its reason, a raised mark
// and a reader the baseline does not name yet. Each failure is read for its mend (mend.mjs). The other parts of its
// cases: tests/shape-*-test.mjs, which share scripts/shape-scratch.mjs. Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/shape-verdict-test.mjs
import path from "node:path";
import { parseBaseline, survey, unclaimed, where } from "../scripts/shape.mjs";
import { verdict } from "../scripts/shape-verdict.mjs";
import { READERS } from "../scripts/shape-readers.mjs";
import { LARGEST } from "../scripts/tree-walk.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { config, cfg, csLong, long, lostBaseline, mended, same, two, screenCfg, reachCfg, fn, lostJsx, nested, loose, dn, stale, listed, pairs, paired } from "../scripts/shape-scratch.mjs";

const { ok, done } = tally();

// ---- the verdict, against a base ----
// (a baseline written when the check read JavaScript and TypeScript alone, their functions on the parser)
const f100 = fn("src/a.js#tall", 100);
const judge = ({ now, baseline, base, conf = cfg({}) }) => verdict({ config: conf, at: "checks/shape.json", self: "core/scripts/shape.mjs", found: survey(now, conf), baselineText: baseline, base });
const said = v => v.fail.flat().join("\n");
let v = judge({ now: { "src/a.js": long("tall", 100) }, baseline: listed([f100]) });
ok(v.fail.length === 0 && v.listed === 1, "what the baseline lists passes");
v = judge({ now: { "src/a.js": long("tall", 101) + long("other", 61) }, baseline: listed([f100]) });
ok(mended(said(v)) && v.fail.length === 1 && /2 functions pass/.test(said(v)) && /src\/a\.js#other \(line 102\): 61 lines/.test(said(v)), "a listed function that grew and a new one past a mark fail, each named with its line and its numbers", said(v));
const baseOf = (baseline, texts, conf = config({})) => ({ name: "origin/main", baseline, config: conf, standing: () => ({ texts, tests: new Set() }) });
// (#750, point 5: a change that only improves on the baseline passes and says what --write takes out; one that writes
// the baseline writes it whole)
const gone = listed([f100, ["cycle: x.js -> y.js", true]]), noted = v => v.notes.join("\n");
const improved = [{}, { base: baseOf(gone, { "src/a.js": long("tall", 100) }) }, { base: baseOf(gone.replace(/\n?$/u, "\r\n"), { "src/a.js": long("tall", 100) }) }].map(b => judge({ now: { "src/a.js": long("tall", 90) }, baseline: gone, ...b }));
ok(improved.every(v => v.fail.length === 0 && /lists 1 entry that is gone or moved now, which fails nothing/.test(noted(v)) && /--write writes it/.test(noted(v)) && /: x\.js -> y\.js$/m.test(noted(v)) && !/tall/.test(noted(v))),
  "an entry that is gone, where the change leaves the baseline as its base holds it or names no base, passes and is said with the --write that takes it out; one that only shrank is not named", improved.map(noted).join("\n"));
v = judge({ now: { "src/a.js": long("tall", 90) }, baseline: gone.replace("}}", "}, \"grown\": {}}"), base: baseOf(gone, { "src/a.js": long("tall", 100) }) });
ok(mended(said(v)) && /lists 1 entry that is gone or moved now, and this change writes the baseline/.test(said(v)) && /--write/.test(said(v)) && !/tall/.test(said(v)) && !/gone or moved/.test(noted(v)), "where the change writes the baseline, an entry it leaves that is gone fails until --write lowers it", said(v));
const cycle = (a, b) => ({ [a]: `import "./${path.basename(b)}";\n`, [b]: `import "./${path.basename(a)}";\n` });
const loop = JSON.stringify({ reads: Object.keys(READERS), listed: { "cycle: src/x.js -> src/y.js": true, "cycle: src/y.js -> src/x.js": true } });
v = judge({ now: cycle("src/p.js", "src/q.js"), baseline: loop, base: baseOf(loop, {}) });
ok(mended(said(v)) && /src\/p\.js/.test(said(v)), "an entry the base's code no longer held, left listed by an earlier pull request, covers no new breach of its kind", said(v));
v = judge({ now: cycle("src/p.js", "src/q.js"), baseline: loop, base: baseOf(loop, cycle("src/x.js", "src/y.js")) });
ok(v.fail.length === 0, "one the base held, which this change moves, still covers it", said(v));
v = judge({ now: { "src/b.js": long("tall", 100) }, baseline: listed([f100]), base: baseOf(listed([f100]), { "src/b.js": long("tall", 100) }) });
ok(v.fail.length === 0 && /gone or moved/.test(noted(v)), "one an earlier pull request moved, the baseline left as it was, still covers it where it stands now (Codex's finding on #751)", said(v));
v = judge({ now: { "src/b.js": long("tall", 100), "src/c.js": long("tall", 100) }, baseline: listed([f100]), base: baseOf(listed([f100]), { "src/b.js": long("tall", 100) }) });
ok(mended(said(v)) && /src\/c\.js#tall/.test(said(v)), "and covers that one alone: a second of its name fails", said(v));
const pair = listed([fn("src/a.js#tall", 300), fn("src/x.js#tall", 100)]);
v = judge({ now: { "src/y.js": long("tall", 300) }, baseline: pair, base: baseOf(pair, { "src/y.js": long("tall", 100) }) });
ok(mended(said(v)) && /src\/y\.js#tall/.test(said(v)), "a moved one claims the smallest entry that covers it, never a mended one's larger numbers to grow into (the fallback reviewer's finding on #751's fix)", said(v));
const even = listed([fn("src/a.js#tall", 100), fn("src/x.js#tall", 100)]);
v = judge({ now: { "src/y.js": long("tall", 100), "src/x.js": long("tall", 100) }, baseline: even, base: baseOf(even, { "src/y.js": long("tall", 100) }) });
ok(mended(said(v)) && !/writes the baseline/.test(said(v)), "a breach new at a moved entry's old id takes no mended entry's place: the base held one of the name, and two fail", said(v));
const py = n => `def tall(a):\n${"    if a: a += 1\n".repeat(n - 45)}${"    a += 1\n".repeat(44)}`, jsOnly = JSON.stringify({ reads: ["javascript", "javascript-tree"], listed: Object.fromEntries([fn("src/a.js#tall", 100)]) });
v = judge({ now: { "src/b.js": long("tall", 100), "src/z.py": py(100) }, baseline: jsOnly, base: baseOf(jsOnly, { "src/z.py": py(100) }) });
ok(mended(said(v)) && /src\/b\.js#tall/.test(said(v)), "a breach the base holds of a reader the baseline does not name moves no entry of another's", said(v));
const smallPythonLimit = listed([f100, fn("src/z.py#tall", 61)]);
v = judge({ now: { "src/b.js": long("tall", 100) }, baseline: smallPythonLimit, base: baseOf(smallPythonLimit, { "src/z.py": py(62) }) });
ok(mended(said(v)) && /src\/b\.js#tall/.test(said(v)), "before Python is a named reader, a function over its own limit cannot revive a larger JavaScript allowance", said(v));
// (what the base's code covers is matched as a breach claims an entry, all the base's breaches at once: #751's fifth round)
const grew = listed([fn("src/b.js#tall", 100), fn("src/c.js#tall", 300)]);
v = judge({ now: { "src/b.js": long("tall", 250) }, baseline: grew, base: baseOf(grew, { "src/b.js": long("tall", 250) }) });
ok(v.fail.length === 0 && /gone or moved/.test(noted(v)), "an entry a group-mate's grown breach stands by at the base still covers it: a change that changes no code passes", said(v));
v = judge({ now: { "src/a.js": long("tall", 100), "src/x.js": long("tall", 100) }, baseline: even, base: baseOf(even, { "src/a.js": long("tall", 100) }) });
ok(mended(said(v)) && /1 function passes/.test(said(v)) && /src\/x\.js#tall/.test(said(v)), "a mended entry an earlier pull request left listed covers no breach in its own place either, though no other entry is gone", said(v));
const wide = listed([fn("src/y.js#tall", 300)]), both = listed([fn("src/y.js#tall", 300), fn("src/z.js#tall", 300)]);
v = judge({ now: { "src/y.js": long("tall", 300), "src/z.js": long("tall", 300) }, baseline: wide, base: baseOf(wide, { "src/y.js": long("tall", 300) }) });
ok(mended(said(v)) && /1 function passes/.test(said(v)) && /src\/z\.js#tall/.test(said(v)) && !/held already/.test(said(v)), "a new breach takes no base breach's place that still stands and covers itself: it fails as new", said(v));
v = judge({ now: { "src/y.js": long("tall", 300), "src/z.js": long("tall", 300) }, baseline: both, base: baseOf(wide, { "src/y.js": long("tall", 300) }) });
ok(mended(said(v)) && /src\/z\.js#tall/.test(said(v)) && /neither listed nor held/.test(said(v)), "nor does an entry listed for it, as --write once wrote it", said(v));
v = judge({ now: { "src/b.js": long("tall", 100) }, baseline: jsOnly, base: baseOf(jsOnly, { "src/z.py": py(100) }) });
ok(mended(said(v)) && /src\/b\.js#tall/.test(said(v)), "nor where the change takes that breach out: the entry it would have claimed is mended", said(v));
v = judge({ now: { "src/b.js": long("tall", 250), "src/z.js": long("tall", 100) }, baseline: grew, base: baseOf(grew, { "src/b.js": long("tall", 250), "src/q.js": long("tall", 400) }) });
ok(mended(said(v)) && /src\/z\.js#tall/.test(said(v)), "the entry of a breach that grew at the base, which it lends to no other there, covers no other breach of the base's either", said(v));
const lowered = listed([fn("src/b.js#tall", 80)]);
v = judge({ now: { "src/b.js": long("tall", 80) }, baseline: lowered, base: baseOf(listed([f100]), { "src/a.js": long("tall", 100) }) });
ok(v.fail.length === 0, "a baseline this change lowered, of a breach it moved and shrank, still covers it", said(v));
// (an entry covers no more than the base held: #751's sixth round. `nested`: a function of so many lines, so deep, with
// enough branch points to cross the default limit above 60 lines)
const low = cfg({ marks: { branches: 15 } });
const flat = { "src/s.js": nested("tall", 100, 1) };
const lowering = (now, baseline = stale, was = flat) => judge({ now, conf: low, baseline, base: baseOf(stale, was, loose) });
v = lowering({ "src/s.js": nested("tall", 65, 6) });
ok(mended(said(v)) && /1 function passes/.test(said(v)) && /src\/s\.js#tall \(line 1\): 65 lines, 6 deep/.test(said(v)) && [100, 65].every(n => /held already/.test(said(lowering({ "src/s.js": nested("tall", n, 1) })))),
  "a breach the base held that no entry covers, the check reading more than it did, takes no mended entry's numbers to grow into: it fails as new where it nests deeper, and is to be listed, under no mended entry, where it stands as it stood or shrank (the fallback reviewer's finding on #751's sixth round)", said(v));
const asTest = { "src/t.test.js": nested("tall", 62, 1) }, wasTest = { ...baseOf(stale, asTest, config({ tests: ["src/t.test.js"] })), own: () => ({ texts: asTest, tests: new Set(Object.keys(asTest)) }) };
v = lowering({ "src/s.js": nested("tall", 65, 6) }, stale, { "src/s.js": nested("tall", 62, 1) });
ok(mended(said(v)) && /1 function passes/.test(said(v)) && /src\/s\.js#tall/.test(said(v)) && /src\/t\.test\.js#tall \(line 1\): 65 lines, 6 deep/.test(said(judge({ now: { "src/t.test.js": nested("tall", 65, 6) }, baseline: stale, base: wasTest }))),
  "nor where a mended entry's numbers would cover it: what a baseline left as it is covers is what the base's own check read under it, by the base's config, with its marks and its tests", said(v));
v = lowering({ "src/s.js": nested("tall", 65, 6) }, listed([dn("src/s.js#tall", 65, 6)]));
ok(mended(said(v)) && /1 function passes/.test(said(v)) && /neither listed nor held/.test(said(v)) && lowering({ "src/s.js": nested("tall", 65, 1) }, listed([dn("src/s.js#tall", 65, 1)])).fail.length === 0,
  "nor where the change lists it so: the entry it writes covers it only within what the base held of it", said(v));
v = lowering({ "src/m.js": nested("tall", 64, 6) }, listed([dn("src/m.js#tall", 64, 6)]));
ok(mended(said(v)) && /src\/m\.js#tall/.test(said(v)) && [pairs, listed([dn("src/a.js#tall", 80, 6)])].every(b => judge({ now: { "src/a.js": nested("tall", 80, 6) }, baseline: b, base: baseOf(pairs, paired) }).fail.length === 0),
  "an entry the change wrote covers a breach within what one of the base's stood under there, its entry in the base's baseline, as it did before --write wrote it; a mended one that comes back, listed a line lower, takes no other's place past what that one held", said(v));
const crossed = listed([dn("src/e1.js#tall", 100, 6), dn("src/e2.js#tall", 120, 1)]), cross = { "src/s1.js": nested("tall", 100, 1), "src/s2.js": nested("tall", 60, 6) };
v = judge({ now: { ...cross, "src/s2.js": nested("tall", 120, 6) }, baseline: crossed, base: baseOf(crossed, cross) });
ok(mended(said(v)) && /src\/s2\.js#tall \(line 1\): 120 lines/.test(said(v)) && [judge({ now: cross, baseline: crossed, base: baseOf(crossed, cross) }), judge({ now: cross, baseline: crossed })].every(r => r.fail.length === 0),
  "the order of claiming leaves no breach of the base's without an entry where each can have one: a change that changes no code passes, and one that grows a breach past every entry of its name fails", said(v));
const reason = { grown: { "function: src/g.js#tall": "no other way" } }, why = entries => JSON.stringify({ reads: ["javascript", "javascript-tree"], ...reason, listed: Object.fromEntries(entries) });
const elsewhere = baseline => judge({ now: { "src/h.js": long("tall", 200), "src/g.js": long("tall", 200) }, baseline, base: baseOf(why([fn("src/g.js#tall", 200)]), { "src/h.js": long("tall", 200) }) });
v = elsewhere(why([fn("src/g.js#tall", 200)]));
const kept = elsewhere(why([fn("src/g.js#tall", 200), fn("src/h.js#tall", 200)]));
ok(mended(said(v)) && v.fail.length === 1 && /held already/.test(said(v)) && /src\/h\.js#tall/.test(said(v)) && mended(said(kept)) && /1 function passes/.test(said(kept)) && /src\/g\.js#tall/.test(said(kept)),
  "an entry \"grown\" gives a reason for, its breach moved by an earlier pull request, covers one breach and no second: with a new one at its id, the moved one is to be listed where it stands, and once --write has kept the new one under the old reason, that one fails as new", `${said(v)}\n${said(kept)}`);
const adds = (now, entries) => judge({ now: { "src/g.js": long("tall", 200), ...now }, baseline: why([fn("src/g.js#tall", 200), ...entries]), base: baseOf(listed([fn("src/s.js#tall", 150)]), { "src/s.js": long("tall", 150) }) });
const raised = judge({ now: { "src/g.js": long("tall", 250), "src/t.js": long("tall", 220) }, baseline: why([fn("src/g.js#tall", 250), fn("src/t.js#tall", 220)]), base: baseOf(listed([fn("src/g.js#tall", 200), fn("src/s.js#tall", 220)]), { "src/g.js": long("tall", 200), "src/s.js": long("tall", 220) }) });
const second = judge({ now: { "src/g.js": long("tall", 250), "src/z.js": long("tall", 190) }, baseline: why([fn("src/g.js#tall", 250), fn("src/z.js#tall", 190)]), base: baseOf(listed([fn("src/g.js#tall", 200)]), { "src/g.js": long("tall", 200) }) });
v = adds({ "src/z.js": long("tall", 200) }, []);
ok(mended(said(v)) && /1 function passes/.test(said(v)) && /src\/z\.js#tall/.test(said(v)) && adds({ "src/t.js": long("tall", 140) }, [fn("src/t.js#tall", 140)]).fail.length === 0 && raised.fail.length === 0 && /1 function passes/.test(said(second)) && /src\/z\.js#tall/.test(said(second)),
  "one the change adds with its reason covers its own breach and no second in the place of a breach of the base's that the change mended; one of the base's that moved and shrank beside it is covered by the entry listed for it, as is one that moved beside an entry raised with its reason, whose breach of the base's backs no second entry", `${said(v)}\n${said(raised)}\n${said(second)}`);
// (a pull request that only improves passes told a base and told none: each breach finds an entry wherever a
// one-to-one match exists, whatever the order, and a baseline left as it is reads the same told a base, less the
// entries the base's check read no breach under: #751's eighth round)
{
  const n = (branches, depth) => ({ branches, depth }), crossing = new Map([["function: a1.mjs#main", n(5, 1)], ["function: a2.mjs#main", n(1, 6)], ["function: a3.mjs#main", n(5, 5)]]);
  const shrunk = [5, 1].map(branches => unclaimed(new Map([["function: b1.mjs#main", n(branches, 5)], ["function: b2.mjs#main", n(1, 6)]]), crossing));
  ok(shrunk.every(left => left.length === 0), "a breach that shrinks takes no entry another needs: both are covered as before (the design check's finding on #751)", JSON.stringify(shrunk));
  const two = listed([dn("src/a.js#tall", 100, 1), dn("src/x.js#tall", 65, 6)]), moved = { "src/a.js": nested("tall", 100, 1), "src/z.js": nested("tall", 62, 6) };
  const both = now => [judge({ now, baseline: two, base: baseOf(two, moved) }), judge({ now, baseline: two })];
  let runs = both({ "src/d.js": nested("tall", 63, 1), "src/z.js": nested("tall", 62, 6) });
  ok(runs.every(r => r.fail.length === 0), "a breach moved and shrunk, onto no other's id, passes told the base and told none though a smaller entry of another's would cover it too (the fallback reviewer's finding on #751's seventh round)", runs.map(said).join("\n"));
  runs = both({ "src/z.js": nested("tall", 90, 1), "src/y.js": nested("tall", 62, 6) });
  ok(runs.every(r => r.fail.length === 0), "nor does one moved to where a breach of the base's stood, itself moved on, its entry listed elsewhere, fail told the base", runs.map(said).join("\n"));
  const stands = listed([dn("src/c.js#tall", 90, 6), dn("src/f.js#tall", 150, 5)]), grown = { "src/c.js": nested("tall", 150, 5) };
  runs = [judge({ now: grown, baseline: stands, base: baseOf(stands, grown) }), judge({ now: grown, baseline: stands })];
  ok(runs.every(r => r.fail.length === 0), "nor does a change that changes no code, where a breach of the base's stands under another's entry that its own would not fit under: a baseline left as it is lists nothing the base did not", runs.map(said).join("\n"));
  const first = JSON.stringify({ reads: ["javascript", "javascript-tree"], listed: Object.fromEntries([fn("src/a.js#tall", 100)]) });
  v = judge({ now: { "src/0.py": py(100), "src/b.js": long("tall", 100) }, baseline: first });
  ok(v.fail.length === 0 && /1 breach that stood before is not listed yet/.test(noted(v)), "what a reader the baseline does not name finds claims an entry after every other: it is said, and the moved breach of a reader it names keeps its entry", `${said(v)}\n${noted(v)}`);
}
// (a pull request that passes leaves the check told no base passing, as the push to the branch runs it: #751's seventh round)
{
  const two = listed([dn("src/a.js#tall", 100, 1), dn("src/x.js#tall", 65, 6)]), first = { "src/a.js": nested("tall", 100, 1), "src/c.js": nested("tall", 62, 6) }, then = { "src/x.js": nested("tall", 90, 1), "src/c.js": nested("tall", 62, 6) };
  // (the last: a breach of a reader the baseline does not name, which the check told no base says and does not fail)
  const other = JSON.stringify({ reads: ["javascript", "javascript-tree"], listed: Object.fromEntries([dn("src/a.js#tall", 100, 1), dn("src/z.py#tall", 65, 6)]) }), flatter = { "src/c.js": nested("tall", 62, 1) };
  const steps = [[first, { "src/a.js": nested("tall", 100, 1), "src/x.js": nested("tall", 65, 6) }, two], [then, first, two], [then, first, listed([dn("src/c.js#tall", 62, 6), dn("src/x.js#tall", 90, 1)])], [{ ...flatter, "src/z.py": py(90) }, { ...flatter, "src/a.js": nested("tall", 100, 1) }, other, other]]
    .map(([now, was, baseline, before = two]) => [judge({ now, baseline, base: baseOf(before, was) }), judge({ now, baseline })]);
  v = steps[1][0];
  ok(steps.every(([told, untold]) => (told.fail.length === 0) === (untold.fail.length === 0)) && [0, 2, 3].every(n => steps[n][0].fail.length === 0) && v.fail.length === 1 && mended(said(v)) && /held already/.test(said(v)) && /listed under another id/.test(said(v)) && /SHAPE_BASE=origin\/main node scripts\/shape\.mjs checks\/shape\.json --write/.test(said(v)) && /src\/c\.js#tall \(line 1\): 62 lines, 6 deep/.test(said(v)),
    "a breach left without an entry by one that moved to where its entry is listed fails told the base as it would told none, with --write as its mend, and what passes told the base passes told none: after two pull requests that only improve, the push's own check passes (the fallback reviewer's finding on #751's seventh round)", steps.map(([told, untold]) => `${said(told)}\n${said(untold)}`).join("\n"));
}
v = judge({ now: { "src/b.js": long("tall", 100) }, baseline: listed([f100]) });
ok(v.fail.length === 0 && /gone or moved/.test(noted(v)) && !/functions? pass/.test(said(v)), "a listed function that moved is no new breach: its old entry is said, for --write to list where it stands", noted(v));
ok(mended(`FAIL: ${(() => { try { judge({ now: {}, baseline: "{}" }); return ""; } catch (e) { return e.message; } })()}`), "a baseline that is none is refused, with its mend");
v = judge({ now: { "src/a.js": long("tall", 100) + long("mid", 50) + long("fresh", 51) }, conf: cfg({ marks: { branches: 4 } }), baseline: listed([f100]), base: baseOf(listed([f100]), { "src/a.js": long("tall", 100) + long("mid", 50) }) });
ok(mended(said(v)) && v.fail.length === 2 && /1 breach that origin\/main held already is not in/.test(v.fail[0][0]) && /SHAPE_BASE=origin\/main node scripts\/shape\.mjs checks\/shape\.json --write/.test(v.fail[0][0]) && /#mid/.test(v.fail[0][1]) && /1 function passes/.test(v.fail[1][0]) && /#fresh/.test(v.fail[1][1]),
  "where the config reads more than it did, what the base held already is told from what is new, and its mend is to list it", said(v));
v = judge({ now: { "src/a.js": long("tall", 100) + long("other", 70) }, baseline: listed([f100, fn("src/a.js#other", 70)]), base: baseOf(listed([f100]), { "src/a.js": long("tall", 100) + long("other", 60) }) });
ok(mended(said(v)) && /lists 1 entry that origin\/main neither listed nor held/.test(said(v)) && /"grown"/.test(said(v)), "an entry that joins the baseline, of code that got worse, fails against the base", said(v));
v = judge({ now: { "src/a.js": long("tall", 100) + long("other", 70) }, baseline: JSON.stringify({ reads: ["javascript", "javascript-tree"], grown: { "function: src/a.js#other": "it mirrors the table of the standard, which a split would hide" }, listed: { [f100[0]]: f100[1], "function: src/a.js#other": { lines: 70, depth: 0, branches: 25 } } }), base: baseOf(listed([f100]), { "src/a.js": long("tall", 100) + long("other", 60) }) });
ok(v.fail.length === 0, "and passes where the baseline gives its reason under \"grown\"", said(v));
v = judge({ now: { "src/a.js": long("tall", 100) }, baseline: listed([f100]), base: baseOf(null, { "src/a.js": long("tall", 100) }, null) });
ok(v.fail.length === 0, "a first baseline lists what the base already held: the check has come, and nothing got worse", said(v));
v = judge({ now: { "src/a.js": long("tall", 100) + long("mid", 50) }, conf: cfg({ marks: { branches: 4 } }), baseline: listed([f100, fn("src/a.js#mid", 50)]), base: baseOf(listed([f100]), { "src/a.js": long("tall", 100) + long("mid", 50) }) });
ok(v.fail.length === 0, "an entry joins where the check reads more (a mark lowered) and the base held it already", said(v));
v = judge({ now: {}, conf: cfg({ marks: { lines: 80 }, suites: { unit: 90, win: { linux: 10, win32: 50 }, loose: { linux: 5 } } }), baseline: listed([]), base: baseOf(listed([]), {}, config({ suites: { unit: 60, win: { linux: 10, win32: 40 }, gone: 5, loose: 9 } })) });
ok(mended(said(v)) && same(v.fail[0].slice(1), ["  mark: lines", "  mark: suite unit", "  mark: suite win", "  mark: suite gone", "  mark: suite loose"]), "a mark raised, a suite's raised on one platform, and one dropped or left unmarked on a platform, fail against the base", said(v));
v = judge({ now: {}, conf: cfg({ wait: 900 }), baseline: listed([]), base: baseOf(listed([]), {}, config({ wait: 600 })) });
ok(mended(said(v)) && same(v.fail[0]?.slice(1), ["  mark: wait"]), "the wait's mark on a push's checks raised fails against the base, as a suite's does", said(v));
v = judge({ now: {}, conf: cfg({ wait: 500 }), baseline: listed([]), base: baseOf(listed([]), {}, config({ wait: 600 })) });
ok(v.fail.length === 0, "and lowered, passes", said(v));
v = judge({ now: {}, conf: cfg({ "merge-wait": 12 }), baseline: listed([]), base: baseOf(listed([]), {}, config({})) });
ok(mended(said(v)) && same(v.fail[0]?.slice(1), ["  mark: merge-wait"]), "the mark on the wait from ready to merge raised past its default fails against the base, as the wait's does (#2217)", said(v));
v = judge({ now: {}, conf: cfg({ "merge-wait": 6 }), baseline: listed([]), base: baseOf(listed([]), {}, config({ "merge-wait": 12 })) });
ok(v.fail.length === 0, "and lowered, passes", said(v));
v = judge({ now: {}, conf: cfg({ "bug-age": 10 }), baseline: listed([]), base: baseOf(listed([]), {}, config({})) });
ok(mended(said(v)) && same(v.fail[0]?.slice(1), ["  mark: bug-age"]), "the mark on a bug's age raised past its default fails against the base, as the wait's does (#2222)", said(v));
v = judge({ now: {}, conf: cfg({ "bug-age": 5 }), baseline: listed([]), base: baseOf(listed([]), {}, config({ "bug-age": 10 })) });
ok(v.fail.length === 0, "and lowered, passes", said(v));
const view = { "src/view/b.js": "export const b = 1;\n" }, viewTest = { ...view, "src/view/b.test.js": "import { b } from './b.js';\nimport { chromium } from 'playwright';\n" };
const screenJudge = (now, reads, baseTexts) => verdict({ config: screenCfg, at: "checks/shape.json", self: "core/scripts/shape.mjs", found: survey(now, screenCfg, new Set(Object.keys(now).filter(f => f.endsWith(".test.js")))), baselineText: JSON.stringify({ reads, listed: {} }),
  base: { name: "origin/main", baseline: JSON.stringify({ reads, listed: {} }), config: JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"] }), standing: () => ({ texts: baseTexts, tests: new Set(Object.keys(baseTexts).filter(f => f.endsWith(".test.js"))) }) } });
v = screenJudge(viewTest, ["javascript", "jsx", "csharp", "python", "scripts"], viewTest);
ok(v.fail.length === 0 && v.notes.some(n => /1 test file of 1 imports a configured screen module/.test(n)) && v.notes.some(n => /tests that open a screen.*1 breach that stood before/.test(n)), "a screen import alone is counted and reported as an import before the baseline names the reader", JSON.stringify(v));
v = screenJudge(viewTest, Object.keys(READERS), view);
ok(mended(said(v)) && /1 test imports what opens a screen/.test(said(v)) && /beneath the screen/.test(said(v)), "once it does, a new test that opens one fails, its mend to test beneath the screen or give its reason", said(v));
const timedTest = { "src/view/b.js": "export const b = 1;\n", "src/view/b.test.js": "import { b } from './b.js';\nimport { execFileSync } from 'node:child_process';\nconst t = Date.now();\n" };
const reachJudge = (now, reads, baseTexts) => verdict({ config: reachCfg, at: "checks/shape.json", self: "core/scripts/shape.mjs", found: survey(now, reachCfg, new Set(Object.keys(now).filter(f => f.endsWith(".test.js")))), baselineText: JSON.stringify({ reads, listed: {} }),
  base: { name: "origin/main", baseline: JSON.stringify({ reads, listed: {} }), config: JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"] }), standing: () => ({ texts: baseTexts, tests: new Set(Object.keys(baseTexts).filter(f => f.endsWith(".test.js"))) }) } });
const before = reachJudge(timedTest, Object.keys(READERS).filter(r => r !== "clocks" && r !== "processes"), timedTest);
ok(before.fail.length === 0 && before.notes.some(n => /1 test file of 1 matches a clock name or import/.test(n)) && before.notes.some(n => /1 test file of 1 matches a process name or import/.test(n)) && before.notes.some(n => /reach a real clock, the tests that start another process: 2 breaches that stood before/.test(n)),
  "a clock call and an unused process import are reported as matches before the baseline names the readers", JSON.stringify(before));
const after = said(reachJudge(timedTest, Object.keys(READERS), { "src/view/b.js": timedTest["src/view/b.js"] }));
ok(mended(after) && /1 test file matches a clock name or import/.test(after) && /beneath the clock/.test(after) && /a fake clock it installs/.test(after) && /1 test file matches a process name or import/.test(after) && /beneath the process/.test(after),
  "once it does, a new one of each fails, its mend to test beneath the clock or the process, or give its reason under \"grown\"", after);
// (the tests that may not run, #457, point 3: held as the clocks' are)
const skipTest = { "src/view/b.js": "export const b = 1;\n", "src/view/b.test.js": "import { b } from './b.js';\nit.skip('b', () => {});\n" }, skipId = `${"not run"}: src/view/b.test.js -> it.skip`; // (built so that the reader does not read this test as one that says "not run:")
const skipJudge = ({ reads = Object.keys(READERS), listed = {}, grown = {}, baseListed = {}, baseTexts = { "src/view/b.js": skipTest["src/view/b.js"] } } = {}) => verdict({ config: reachCfg, at: "checks/shape.json", self: "core/scripts/shape.mjs", found: survey(skipTest, reachCfg, new Set(["src/view/b.test.js"])), baselineText: JSON.stringify({ reads, grown, listed }),
  base: { name: "origin/main", baseline: JSON.stringify({ reads, listed: baseListed }), config: JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"] }), standing: () => ({ texts: baseTexts, tests: new Set(Object.keys(baseTexts).filter(f => f.endsWith(".test.js"))) }) } });
const skipBefore = skipJudge({ reads: Object.keys(READERS).filter(r => r !== "skips"), baseTexts: skipTest });
ok(skipBefore.fail.length === 0 && skipBefore.notes.some(n => /1 test file of 1 may not run/.test(n)) && skipBefore.notes.some(n => /the tests that may not run: 1 breach that stood before/.test(n)),
  "a test that skipped a case before the baseline named the reader \"skips\" is counted and said, never failed (a sync turns nothing red)", JSON.stringify(skipBefore));
const skipAfter = said(skipJudge());
ok(mended(skipAfter) && /1 test skips a case or says "not run:"/.test(skipAfter) && /make the test run, or fail where it cannot find what it needs/.test(skipAfter) && skipAfter.includes("src/view/b.test.js -> it.skip"),
  "once it does, a new one fails, its mend to make it run, or fail, or give its reason under \"grown\"", skipAfter);
const skipGrown = skipJudge({ listed: { [skipId]: true }, grown: { [skipId]: "a test of Windows alone" } }), skipListed = skipJudge({ listed: { [skipId]: true }, baseListed: { [skipId]: true }, baseTexts: skipTest }), skipUnsaid = skipJudge({ listed: { [skipId]: true } });
ok(skipGrown.fail.length === 0 && skipListed.fail.length === 0 && skipUnsaid.fail.some(f => /neither listed nor held/.test(f[0])) && mended(said(skipUnsaid)),
  "one listed with its reason under \"grown\" passes, and so does one the base's baseline listed; one listed with neither fails", JSON.stringify([skipGrown.fail, skipListed.fail, skipUnsaid.fail]));
v = judge({ now: {}, conf: cfg({ marks: { lines: 80 } }), baseline: JSON.stringify({ reads: ["javascript", "javascript-tree"], grown: { "mark: lines": "the generated tables run to 75 lines each" }, listed: {} }), base: baseOf(listed([]), {}, config({})) });
ok(v.fail.length === 0, "and pass where \"grown\" gives the raise its reason");
const named = cfg({ systems: { rules: { paths: ["src/rules/"] } } });
v = judge({ now: { "src/rules/a.js": "export const a = 1;\n", "src/old.js": "export const o = 1;\n", "src/new.js": "export const n = 1;\n" }, conf: named, baseline: listed([]), base: baseOf(listed([]), { "src/old.js": "export const o = 1;\n" }) });
ok(mended(said(v)) && v.fail.length === 1 && /1 new file of code lies in no system/.test(said(v)) && v.fail[0].slice(1).join() === "  src/new.js", "once a system is named, a file of code the pull request adds that lies in none fails; one the base held does not", said(v));
v = judge({ now: { "src/new.js": "export const n = 1;\n" }, baseline: listed([]), base: baseOf(listed([]), {}) });
ok(v.fail.length === 0, "where no system is named yet, none does");
v = judge({ now: { "src/rules/a.js": "import '../view/b.js';\n", "src/view/b.js": "export const b = 1;\n" }, conf: cfg(two({ uses: ["view"] }, {})), baseline: listed([]), base: baseOf(listed([]), { "src/view/b.js": "export const b = 1;\n" }, config(two({}, {}))) });
ok(v.fail.length === 0, "a use declared in the config with its first import passes: declaring is how a dependency is allowed, and the reviews read the config's change", said(v));
ok(parseBaseline(JSON.stringify({ audited: { day: "2026-11-15", listed: 3, read: 90 }, listed: {} }), "b.json", "").audited.listed === 3, "a baseline keeps the day and the counts of its last audit");

// a reader the baseline does not name yet: what the base held of it is said, never failed (a sync turns nothing red)
const csBig = { "src/A.cs": `namespace N;\nclass A {\n${csLong("Big", 70)}}\n` }, allReads = { reads: Object.keys(READERS) };
v = judge({ now: csBig, baseline: listed([]), base: baseOf(listed([]), csBig) });
ok(v.fail.length === 0 && v.notes.some(n => /written before the check read files that hold JSX, C#, its functions by the lexer, C#, by the parser, Python, its functions by the lexer, Python, by the parser, scripts that share one global space, the tests that open a screen, a window or a device, the tests that reach a real clock, the tests that start another process, the tests that may not run, the comments that mark a change: 1 breach that stood before is not listed yet/.test(n) && /--write/.test(n)),
  "a baseline written before a reader came: what the base held of it is said, not failed", JSON.stringify(v));
v = judge({ now: { ...csBig, "src/B.cs": `namespace N;\nclass B {\n${csLong("New", 70)}}\n` }, baseline: listed([]), base: baseOf(listed([]), csBig) });
ok(mended(said(v)) && v.fail.length === 1 && /1 function passes/.test(said(v)) && /B\.cs#New/.test(said(v)) && !/A\.cs/.test(said(v)), "and what is new of it fails, from the sync on", said(v));
v = judge({ now: csBig, baseline: listed([]) });
ok(v.fail.length === 0 && v.notes.some(n => /1 breach that stood before/.test(n)), "with no base told, what it finds is said, never failed", said(v));
// (#862: a file a reader comes to take less of, as one past the smaller size it now takes, turns nothing red on the
// sync that brings it, nor on main's push, where no base is told; a new one still fails)
const lostLarge = { "src/Big.cs": `class Big { int[] W = { ${"1, ".repeat(LARGEST.csharp / 3)}1 }; void M() { } }\n`, "src/a.js": long("fine", 10) };
const lostThen = [{ base: baseOf(lostBaseline, lostLarge) }, {}].map(b => judge({ now: lostLarge, baseline: lostBaseline, ...b }));
v = judge({ now: { ...lostLarge, "src/New.cs": lostLarge["src/Big.cs"] }, baseline: lostBaseline, base: baseOf(lostBaseline, lostLarge) });
// (the fallback security review of #879: a file the base held lost, whether by its size or by a parse past its budget
// on that run, excuses nothing a change brings to it)
const grownLost = judge({ now: { ...lostLarge, "src/Big.cs": lostLarge["src/Big.cs"].replace("void M() { }", `void M() {\n${"  x++;\n".repeat(400)}}`) }, baseline: lostBaseline, base: baseOf(lostBaseline, lostLarge) });
ok(grownLost.fail.length === 1 && /held already/.test(said(grownLost)) && /src\/Big\.cs/.test(said(grownLost)) && mended(said(grownLost)), "a file lost that the base held, its text changed, fails as a breach the base held, with its mend", said(grownLost));
ok(lostThen.every(t => t.fail.length === 0 && t.notes.some(n => /1 file of code holds what the reader cannot follow/.test(n) && /src\/Big\.cs/.test(n) && /--write/.test(n))) && v.fail.length === 1 && /src\/New\.cs/.test(said(v)) && !/Big\.cs/.test(said(v)),
  "a file lost that the base held, or with no base told, is said, never failed, and one a pull request adds fails", JSON.stringify([...lostThen.map(t => t.notes), said(v)]));
v = judge({ now: { "src/v.js": `export const V = () => <p>{x}</p>;\n${long("tall", 70)}` }, baseline: JSON.stringify({ listed: { "function: src/v.js#V": { lines: 90, depth: 0, branches: 45 } } }), base: baseOf(listed([]), {}) });
ok(!v.fail.some(f => /gone or moved/.test(f[0])) && v.notes.some(n => /1 entry listed there reads otherwise now/.test(n)), "an entry listed of a file a new reader reads otherwise is said, not failed", said(v));
v = judge({ now: csBig, baseline: JSON.stringify({ ...allReads, listed: {} }), base: baseOf(listed([]), csBig) });
ok(mended(said(v)) && /held already is not in/.test(said(v)) && !v.notes.some(n => /written before/.test(n)), "once the baseline names the reader, what it does not list fails as any other", said(v));
v = judge({ now: { "src/a.tsx": "export const a = 1;\n", "src/b.tsx": lostJsx }, baseline: JSON.stringify({ ...allReads, listed: { "lost: src/a.tsx": true } }), base: baseOf(JSON.stringify({ ...allReads, listed: { "lost: src/a.tsx": true } }), { "src/a.tsx": lostJsx }) });
ok(mended(said(v)) && /src\/b\.tsx/.test(said(v)) && /cannot follow/.test(said(v)), "a file lost covers itself alone: another one lost in its place fails", said(v));
const refusedReads = reads => { try { parseBaseline(JSON.stringify({ reads, listed: {} }), "b.json", ""); return ""; } catch (e) { return `FAIL: ${e.message}`; } };
ok(mended(refusedReads("all")) && mended(refusedReads(["javascript", "cobol"])), "readers that are no list, or a name no reader has, are refused, with their mend");
v = judge({ now: csBig, baseline: JSON.stringify({ reads: ["javascript"], listed: {} }), base: baseOf(JSON.stringify({ ...allReads, listed: { "function: src/A.cs#Big": { lines: 70, depth: 1, branches: 68 } } }), csBig) });
ok(mended(said(v)) && /no longer names 13 readers that origin\/main's names: jsx, javascript-tree, csharp, csharp-tree, python, python-tree, scripts, screens, clocks, processes, skips, changes, inputs/.test(said(v)), "a baseline that drops a reader its base named fails, so that what it lists cannot go unlisted while it stands", said(v));


done("the shape check: verdict");
