// #2697, #1106: the scheduled look sees late expected wakes before and after another record, and unclaimed succession.
import assert from "node:assert/strict";
import { ISSUE_TITLE, PAGES, PER_PAGE, TITLE, dueIssue, handOverText, hostOf, leaseText, main, optionsOf } from "../scripts/lease.mjs";
import { DUE, dueContext, dueNow, plan } from "../scripts/look.mjs";
import { keepIssues } from "../scripts/look-keep.mjs";

const owner = "example-owner", repo = owner + "/example-project", root = "repos/" + repo;
const at = minute => new Date(Date.UTC(2026, 11, 18, 4, 34 + minute)).toISOString().replace(".000Z", "Z");
const note = (body, when = 0, login = owner) => ({ user: { login }, created_at: at(when), updated_at: at(when), body });
const start = note("Builder start: #42 " + at(6), 12);
const old = note(leaseText({ session: "first", tool: "codex", builders: 0 }));
const hand = note(handOverText("next"), 61);
const stop = "refs/heads/agents-stop";
const wake = (session, builders = 0) => ["--session", session, "--tool", "codex", "--builders", String(builders)];

// Exercise the real host adapter with local pages and a clock supplied to both commands.
function fixture(rows, minute, refs = [], count = rows.length, login = owner) {
  const lines = [], writes = [];
  const read = route => {
    if (route === root) return { has_issues: true };
    if (route === "user") return { login };
    if (route.startsWith(root + "/issues?")) return [{ number: 7, title: ISSUE_TITLE, user: { login: owner }, locked: true, comments: count }];
    if (route === root + "/git/matching-refs/heads/agents-stop") return refs;
    if (!route.startsWith(root + "/issues/7/comments?")) throw new Error("unexpected route");
    const page = Number(route.split("=").at(-1));
    return rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  };
  const host = () => hostOf(repo, read, (route, payload) => {
    writes.push(route);
    rows.push(note(payload.body, minute));
  });
  return { host, writes, lines, repo, owner, now: Date.parse(at(minute)), print: line => lines.push(line) };
}

function look(rows, minute, refs = [], count = rows.length) {
  const ctx = dueContext({ owner, repo, manifest: null, at: at(minute) });
  const { host, writes } = fixture(rows, minute, refs, count);
  const [finding] = dueNow(ctx, DUE.filter(read => read === dueIssue).map(read => c => read(c, host)));
  assert.deepEqual(writes, []);
  assert.equal(finding.title, TITLE);
  return finding;
}

function run(rows, minute, args, code = 0) {
  const f = fixture(rows, minute);
  assert.equal(main(args, f), code);
  assert.deepEqual(f.writes, code || !args.length ? [] : [root + "/issues/7/comments"]);
  return f.lines.join("\n");
}

const quiet = f => assert.deepEqual([f.what, f.unread], [null, null]);
const unknown = f => assert.ok(f.unread && f.what === null);
const due = at(90);
const expected = note(old.body.replace("Builders: 0", "Builders: 0\nExpected wake: " + due));
const missed = look([expected, start], 96);
const stranded = look([old, hand], 241);
assert.deepEqual([missed.what?.includes(due), stranded.what?.includes("next")], [true, true]);
assert.equal(missed.owner, false);
assert.match(missed.what, /first/u);
assert.match(stranded.what, /hand-over/u);
quiet(look([expected, start], 95));
quiet(look([old, hand], 240));
const delayed = note(handOverText("next"), 200);
assert.match(look([old, delayed, note(leaseText({ session: "another", tool: "codex", builders: 0 }), 201)], 205).what, /next/u);
quiet(look([old, start], 400));
quiet(look([note(leaseText({ session: "first", tool: "codex", builders: 3 }))], 400));
quiet(look([expected, hand], 120));
quiet(look([expected, note(handOverText("any"), 70)], 400));
quiet(look([old, hand, note(handOverText("any"), 80)], 400));

// A later lease must leave evidence of the earlier gap, even with no builders recorded.
const expectedAt = "2026-12-18T22:38:41Z";
const after = "2026-12-19T04:30:51Z";
function leaseAt(when, builders, expect = null) {
  return { ...note(leaseText({ session: "first", tool: "codex", builders, expect })), created_at: when, updated_at: when };
}
const recorded = leaseAt("2026-12-18T22:37:00Z", 0, expectedAt);
const resumed = leaseAt(after, 0);
const lookAfter = 1480;
quiet(look([recorded, leaseAt("2026-12-18T22:43:41Z", 0), resumed], lookAfter));
for (const builders of [0, 2]) {
  const earlier = { ...recorded, body: recorded.body.replace("Builders: 0", `Builders: ${builders}`) };
  for (const next of [leaseAt("2026-12-18T22:43:42Z", 0), resumed]) {
    const finding = look([earlier, next], lookAfter);
    assert.match(finding.what ?? "", /first expected a wake at 2026-12-18T22:38:41Z/u);
    assert.ok(finding.what.includes(next.created_at));
    assert.equal(finding.what.match(/^- /gmu)?.length, 1);
  }
}
const closedGap = look([recorded, resumed], lookAfter);
assert.equal(closedGap.owner, false);
assert.equal(look([recorded, resumed], lookAfter, [{ ref: stop }]).what, closedGap.what);
quiet(look([recorded, resumed], 3050));
quiet(look([recorded, { ...leaseAt("2026-12-18T22:43:41Z", 0), body: handOverText("any") }], lookAfter));
const lateHand = { ...resumed, body: handOverText("next") };
const claimed = note(leaseText({ session: "next", tool: "codex", builders: 0 }), 1439);
assert.match(look([recorded, lateHand, claimed], lookAfter).what, /hand-over to next recorded at 2026-12-19T04:30:51Z/u);

const ambiguous = { ...leaseAt("2026-12-18T22:41:00Z", 0), body: "Hand-over:" };
const uncertainGap = look([recorded, ambiguous, resumed], lookAfter);
unknown(uncertainGap);
assert.equal(plan(uncertainGap.what, { state: "open", body: closedGap.what }, uncertainGap.unread), "nothing");
unknown(look([recorded, resumed], lookAfter, [], 3));
for (const ignored of [{ ...ambiguous, user: { login: "other" } }, { ...ambiguous, updated_at: after }]) {
  assert.equal(look([recorded, ignored, resumed], lookAfter).what, closedGap.what);
}

// A remark crossing the page cutoff proves neither the previous wake nor its absence.
const longResumed = note(old.body, 31 * 60);
const remark = note("a remark", 1);
const filler = Array.from({ length: PER_PAGE - 1 }, () => note("an older remark"));
const crossing = look([...filler, expected, remark, longResumed], 31 * 60 + 1);
assert.match(crossing.what, /first expected a wake at/u);
assert.equal(crossing.what, look([expected, remark, longResumed], 31 * 60 + 1).what);
unknown(look([expected, ...Array(PER_PAGE * PAGES - 1).fill(remark), longResumed], 31 * 60 + 1));
const unclearCrossing = look([expected, note("Hand-over:", 10), note(old.body, 26 * 60 + 19)], 26 * 60 + 20);
unknown(unclearCrossing);
assert.equal(plan(unclearCrossing.what, { state: "open", body: missed.what }, unclearCrossing.unread), "nothing");

// A real CLI round trip. Another renewal may carry, move, or clear the expectation.
const rows = [old, start];
assert.ok(run(rows, 13, [...wake("first", 1), "--expect", due]).includes(due));
assert.ok(run(rows, 20, []).includes(due));
assert.ok(look(rows, 96).what.includes(due));
run(rows, 25, [...wake("first", 1), "--expect", due]);
assert.ok(look(rows, 96).what.includes(due));
run(rows, 30, [...wake("first", 1), "--expect", at(130)]);
quiet(look(rows, 96));
assert.ok(look(rows, 136).what.includes(at(130)));
run(rows, 45, wake("first"));
quiet(look(rows, 150));
for (const value of ["", "../file", "<i>", "2026-02-30T12:00:00Z", "0", due + "x", "x".repeat(4001)])
  assert.ok(optionsOf([...wake("first"), "--expect", value]).fail);
assert.ok(optionsOf(["--expect", due]).fail);
assert.ok(optionsOf(["--hand-over", "new", "--expect", due]).fail);
assert.ok(optionsOf([...wake("first"), "--expect", due, "--expect", due]).fail);
run([old], 91, [...wake("first"), "--expect", due], 1);

// A stop or missing facts never license a second session. No foreign or edited note can cancel a finding.
quiet(look([expected], 96, [{ ref: stop }]));
quiet(look([old, hand], 250, [{ ref: stop }]));
assert.equal(look([expected], 96, [{ ref: stop + "-copy" }]).what, missed.what);
for (const refs of [null, [null], [{ ref: 7 }], [{ ref: "../path" }], [{ ref: "<b>" }]])
  unknown(look([expected], 96, refs));
unknown(look([expected, { ...note(old.body, 94), created_at: null }], 96));
unknown(look([note(old.body, 94), expected], 96));
unknown(look([expected, note(old.body, 97)], 96));
unknown(look([expected], 96, [], 2));
for (const extra of [note(old.body, 12, "other"), note(old.body, 12, [owner]), { ...note(old.body, 12), updated_at: at(13) },
  note("Expected wake: " + due, 12), note(handOverText("any"), 13, "other")])
  assert.equal(look([expected, extra], 96).what, missed.what);
for (const body of ["Expected wake: " + due, "Builder start: #42 " + at(1), hand.body, expected.body]) {
  quiet(look([old, note(body, 12, "other")], 400));
  quiet(look([old, { ...note(body, 12), updated_at: at(20) }], 400));
}
for (const value of ["../file", "0", "<i>", at(-1), due + "\nExpected wake: " + due])
  unknown(look([note(expected.body.replace(due, value))], 400));

// One unresolved finding survives a delayed look and ordinary activity beyond the history window.
const long = [expected, ...Array.from({ length: PER_PAGE }, (_, i) => note("a remark", i + 1))];
const later = look(long, 3000);
assert.equal(later.what, missed.what);
assert.ok(run(long, 3000, []).includes(due));

// Confirm consistent ownership through a complete hand-over, including equal host times across pages.
const tied = [...Array.from({ length: PER_PAGE - 1 }, () => note("remark", -1)),
  { ...old, id: 10 }, { ...note(hand.body), id: 11 }];
const reversed = [...tied.slice(0, -2), tied.at(-1), tied.at(-2)];
unknown(look(reversed, 181));
run(reversed, 1, wake("first"), 1);
assert.match(look(tied, 181).what, /next/u);
assert.match(run(tied, 1, wake("first"), 2), /^Stop:/u);
run(tied, 0, wake("next"));
quiet(look(tied, 181));
assert.match(run(tied, 1, []), /Held by next/u);

// An unknown advisory check cannot undo independent evidence of conflicting holders.
const earlier = note(leaseText({ session: "earlier", tool: "codex", builders: 0 }), -2);
for (const partial of [look([earlier, expected], 96, null), look([earlier, note(expected.body.replace(due, "invalid"))], 96)]) {
  assert.match(partial.what, /renewed by two sessions/u);
  assert.doesNotMatch(partial.what, /expected a wake at/u);
  assert.equal(partial.unread, null);
}

// No fresh authority from incomplete history or contradictory fields.
for (const args of [[], wake("another"), ["--hand-over", "another"]]) {
  const f = fixture([], 5, [], 1);
  assert.equal(main(args, f), 1);
  assert.deepEqual(f.writes, []);
  assert.deepEqual(f.lines, []);
}
const incomplete = note("Lease: first\nTool: codex");
const mixed = note("Lease: x\nLease: y\nHand-over: another", 2);
for (const invalid of [incomplete, mixed, note(old.body + "\nBuilders: 1")]) {
  run([invalid], 5, wake("another"), 1);
  unknown(look([invalid], 10));
}
for (const body of [mixed.body, old.body.replace("first", "another") + "\nHand-over: x\nHand-over: y"]) {
  const active = [old, note(body, 2)];
  run(active, 5, wake("another"), 2);
  run(active, 6, wake("first"));
}

// Incomplete owner records cannot grant a claim by falling back to expired or released authority.
for (const minute of [170, 200]) {
  const pending = [old, note(incomplete.body, minute), note("remark", 201), note(old.body, 202, "outsider")];
  for (const args of [wake("another"), [], ["--hand-over", "another"]]) run(pending, 210, args, 1);
  const other = fixture(pending, 210, [], pending.length, "outsider");
  assert.equal(main(wake("another"), other), 1);
  assert.deepEqual(other.writes, []);
  unknown(look(pending, 210));
  assert.match(look([earlier, ...pending], 210).what, /renewed by two sessions/u);
  run([...pending, note(old.body, 203)], 210, wake("another"), 2);
}
assert.equal(look([expected, mixed], 96).what, missed.what);
const released = [old, note(handOverText("any"), 1), mixed];
run(released, 3, wake("first"), 2);
run(released, 3, wake("another"), 1);
run([...released, note(handOverText("another"), 2)], 3, wake("another"));

// The same finding is kept over successive looks.
const ctx = { owner, repo, at: at(96), carrier: "scheduled job", say() {} };
const writes = [];
const keep = (finding, kept) => keepIssues(ctx, kept, { number: 9 }, [finding], {}, (method, route, payload) => {
  if (route !== root + "/issues/9") writes.push({ method, route, payload });
});
keep(missed, new Map());
assert.equal(writes.length, 1);
assert.deepEqual(writes[0].payload.labels, ["queued", "by:look"]);
const issue = { ...writes[0].payload, state: "open", number: 8 };
keep(later, new Map([[TITLE, issue]]));
assert.equal(writes.length, 1);

// The kept issue has room for its signature and points to the full lease history.
const manyLeases = Array.from({ length: 240 }, (_, i) => note(leaseText({
  session: "z".repeat(100), tool: "codex", builders: 0, expect: at(i * 6).replace(":00Z", ":30Z"),
}), i * 6));
keep(look(manyLeases, 239 * 6), new Map());
const longBody = writes.at(-1).payload.body;
assert.ok(Buffer.byteLength(longBody) <= 65536);
assert.match(longBody, /Showing the latest \d+ of 239 findings\. See lease issue #7/u);
assert.ok(longBody.includes(at(239 * 6)) && longBody.includes("This report grants no authority."));

// Cold succession. The observer never claims. The replaced holder and an uninvited session stop.
const cold = [expected, start];
run(cold, 95, ["--hand-over", "next"]);
assert.match(run(cold, 101, wake("first"), 2), /^Stop:/u);
assert.match(run(cold, 102, wake("another"), 2), /^Stop:/u);
assert.match(look(cold, 290).what, /next/u);
assert.match(run(cold, 291, [], 0), /stale/u);
assert.match(run(cold, 292, wake("first"), 2), /^Stop:/u);
run(cold, 293, wake("next"));
const recovered = look(cold, 294);
quiet(recovered);
assert.equal(plan(recovered.what, issue, recovered.unread), "close");
assert.match(run(cold, 295, wake("first"), 2), /^Stop:/u);
console.log("ok   expected wake, scheduled look, single named succession, stop and recovery");

// #3063. Same lease and host, including the old caller's wake and the independent look.
const release = ["--hand-over", "next", "--from", "first"];
for (const args of [["--from", "first"], [...release, "--from", "other"], [...release, "--hand-over", "other"],
  ["--hand-over", "first", "--from", "first"], ["--hand-over", "next", "--from", "../first"]])
  assert.ok(optionsOf(args).fail);

const active = note(leaseText({ session: "first", tool: "codex", builders: 1 }));
const other = note(leaseText({ session: "other", tool: "codex", builders: 0 }), 1);
for (const f of [fixture([old], 10, [{ ref: stop }]), fixture([old], 10, null),
  fixture([old], 10, [], 1, "other"), fixture([old], 10, [], 2), fixture([old], 180), fixture([old], -1),
  fixture([old, other], 10), fixture([active], 10), fixture([expected], 10), fixture([old, hand], 62)]) {
  assert.equal(main(release, f), 1);
  assert.deepEqual(f.writes, []);
}

// A lost reply is ambiguous to the writer even though the record reached the host.
const sequence = [old];
run(sequence, 1, wake("first"));
const disconnected = fixture(sequence, 2);
const bridge = disconnected.host();
const post = bridge.comment;
bridge.comment = (...args) => { post(...args); throw new Error("lost reply"); };
assert.equal(main(release, { ...disconnected, host: () => bridge }), 1);
assert.equal(disconnected.writes.length, 1);
assert.match(run(sequence, 3, []), /Handed over to next/u);
run(sequence, 4, release, 1);
run(sequence, 4, wake("first"), 2);
run(sequence, 4, wake("other"), 2);
run(sequence, 5, wake("next"));
run(sequence, 6, release, 1);
run(sequence, 6, wake("first"), 2);
assert.equal(sequence.filter(r => r.body.includes("Hand-over:")).length, 1);
quiet(look(sequence, 7));
run(sequence, 187, wake("first"), 2);
run(sequence, 187, wake("fresh"));
const unnamed = [old];
run(unnamed, 1, ["--hand-over", "any", "--from", "first"]);
run(unnamed, 2, wake("first"), 2);
run(unnamed, 3, wake("other"));
// A previous holder cannot accept a named transfer. Both paths must leave the lease claimable.
const succession = [old];
run(succession, 1, release);
run(succession, 2, wake("next"));
for (const guard of [["--from", "next"], []]) {
  run(succession, 3, ["--hand-over", "first", ...guard], 1);
  run(succession, 3, wake("first"), 2);
  assert.match(run(succession, 3, wake("next")), /^Renewed/u);
}
run(succession, 4, ["--hand-over", "third", "--from", "next"]);
run(succession, 5, wake("first"), 2);
run(succession, 5, wake("next"), 2);
run(succession, 5, wake("third"));

// "any" as the destination is always open, even if a session has the same ID.
const keyword = [];
run(keyword, 1, wake("any"));
run(keyword, 2, ["--from", "any", "--hand-over", "any"]);
run(keyword, 3, wake("any"), 2);
run(keyword, 4, wake("other"));
run(keyword, 5, ["--from", "other", "--hand-over", "any"]);
run(keyword, 6, wake("any"), 2);
run(keyword, 7, wake("fresh"));
console.log("ok   guarded hand-over, lost reply, independent look and resumption by one successor");
