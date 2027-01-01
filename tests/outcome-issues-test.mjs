// #2043. Missing and repeated issue records must not establish a rate, a duration or a correction count.
import { CORE as repo, OWNER as owner } from "../scripts/core-address.mjs";
import { tally, root } from "../scripts/scratch-core.mjs";
import { MEASURES, lines, measure, outcomesFrom, windowOf } from "../scripts/outcomes.mjs";
import * as reader from "../scripts/outcomes-read.mjs";
import { counts } from "../scripts/pruning-read.mjs";
import { changes, removalOf, step } from "../scripts/pruning-questions.mjs";
import { issueFacts, reconcile } from "../scripts/outcome-issues.mjs";
import { attemptLines, correctionEvidence } from "../scripts/usage-attempts.mjs";
import { countsFrom } from "../scripts/state-report.mjs";

const { ok, done } = tally();
const month = "2026-10", window = windowOf(month), first = reader.firstOf(repo, root);
const user = { login: owner }, at = h => "2026-10-01T" + h + ":00:00Z";
const pull = { user, number: 1, created_at: at("00"), merged_at: at("01"), updated_at: at("01"), body: "Fixes #2", head: { repo: { full_name: repo } } };
const issue = { user, number: 2, created_at: at("02"), labels: ["correction"], body: "Correction: misread", comments: 1 };
const other = { ...issue, number: 3 }, empty = { ...issue, labels: [] };
const note = { id: 6, user, login: owner, issue: 2, at: at("04"), created_at: at("04"), body: "Brought in by: #1" };
const gather = (issues, more) => reader.gather({ repo, owner, issues, pulls: [pull], ...more });
const row = (d, key) => measure(d, month).find(r => r.key === key);
const print = (data, previous) => lines({ rows: measure(data, month), first, previous }).join("\n");
const carry = text => outcomesFrom("**The outcomes in " + month + "**\n" + text);
const line = (text, title) => text.split("\n").find(s => s.includes(title));
const known = print(gather([empty])), uncertain = print(gather([]), known);
const mends = "unplanned mending";
ok(row(gather([]), "mending").text === "none read, of 1" && !line(uncertain, mends).includes("At the")
  && !line(print(gather([empty]), uncertain), mends).includes("At the last"), "unlisted references cannot be compared in either direction");
for (const body of ["Fixes #2. Closes #3", "Closes #3. Fixes #2"]) {
  const withOther = labels => gather([{ ...other, labels }], { pulls: [{ ...pull, body }] }).merged[0].mends;
  ok(withOther([]) === null && withOther(["bug"]) && withOther(["correction"]), "only a positive reference settles " + body);
}
ok(gather([], { pulls: [{ ...pull, body: "" }] }).merged[0].mends === false && gather([empty]).merged[0].mends === false,
  "no reference and an empty label list remain known negatives");

const affected = /corrections (?:that|of every)|within two weeks|not corrected after/u;
const affectedRows = text => text.split("\n").filter(l => affected.test(l));
const host = (issues, notes = [], discussion = []) => route => {
  if (route.includes("/actions/runs?")) return '{"workflow_runs":[]}';
  if (route.includes("labels=correction")) return "[]";
  if (route.includes("/issues?")) return JSON.stringify(issues);
  if (route.includes("/issues/1/comments?")) return JSON.stringify(discussion);
  if (route.includes("/pulls?")) return JSON.stringify([pull]);
  if (/\/issues\/[23]\/comments\?/u.test(route)) return JSON.stringify(notes);
  return "[]";
};
const report = (issues, calls, previous) => reader.report({ repo, month, root, previous, gh: host(issues, [note]), budget: { calls, ms: 60000 } }).join("\n");
const cut = report([issue], 2, known), whole = report([issue], 12, cut);
for (const partial of [cut, ...[null, [null], [{}], "bug", ["bug", null]].map(labels => print(gather([{ ...issue, labels }]), known))]) {
  const rows = affectedRows(partial);
  ok(rows.length === 7 && rows.every(l => l.includes("incomplete") && !l.includes("At the")) && !affected.test(carry(partial))
    && line(partial, "cost of a merged task").includes("At the first"),
    "unread membership or notes withhold only affected comparisons and public totals", rows);
}
ok(affectedRows(whole).every(l => l.includes("At the first") && !l.includes("At the last")) && affected.test(carry(whole))
  && affectedRows(print(gather([empty]), whole)).every(l => l.includes("At the last")), "complete and empty readings retain valid comparisons");
ok([cut, whole].every(text => /At the first reading: .*a failed check 15.*check order unknown/u.test(line(text, "by association"))),
  "the actual first reading carries no check order");

const partial = { ...issue, comments: 2 };
const neighbours = n => n === 2 ? [note, note] : [{ ...note, id: 7, issue: n }];
const two = gather([partial, other], { notes: n => n === 1 ? [] : neighbours(n) });
const linked = data => attemptLines(data, window).find(l => l.includes("Linked post-merge"));
ok(two.correctionEvidence.incomplete && two.correctionEvidence.records.map(c => c.pull).join() === ",1"
  && linked(two).includes("through the period — 1.") && row(two, "misread").text.startsWith("2 (± 3) observed"),
  "a repeated older note cannot stand for a missing newer one, but a complete neighbour can supply a link", linked(two));
const repeatedOnPull = gather([partial, other], { notes: neighbours });
ok(repeatedOnPull.correctionEvidence.invalidOrConflicting === 1 && linked(repeatedOnPull).includes("through the period — 0.")
  && row(repeatedOnPull, "misread").text.startsWith("2 (± 3) observed"),
  "the same ID with identical wording on a PR invalidates the neighbour's inferred link alone");
const explicit = gather([{ ...partial, body: issue.body + "\nBrought in by: #1" }], {
  notes: () => [{ ...note, body: "Correction: looks wrong" }],
});
ok(linked(explicit).includes("through the period — 1.") && row(explicit, "looks").text.startsWith("1 (± 2) observed"),
  "explicit issue links and note kinds survive a partial thread without inferring a note link", linked(explicit));
const named = gather([partial], { notes: () => [{ ...note, body: "Correction: rule missing\n" + note.body }] });
ok(linked(named).includes("through the period — 1.") && row(named, "missing").text.startsWith("1 (± 2) observed"), "an explicit note link stands alone");

for (const bad of [{ id: -1, login: "other" }, { id: 7, login: null }, { id: 7, at: "invalid" }, { id: 7, body: [] }]) {
  const data = gather([partial], { notes: () => [note, { ...note, ...bad }] });
  ok(data.correctionEvidence.incomplete && linked(data).includes("through the period — 0."), "an unread note cannot fill a gap or justify fallback", linked(data));
}
const malformed = gather([partial], { notes: () => [note, { ...note, id: 7, login: [owner], body: "Correction: misread\n" + note.body }] });
ok(malformed.correctionEvidence.incomplete && linked(malformed).includes("through the period — 0."), "a malformed author cannot supply an explicit link");
const ownerNote = { ...note, body: issue.body };
const otherFiling = gather([{ ...issue, user: { login: "other" }, body: note.body }], { notes: () => [ownerNote] });
ok(otherFiling.corrections.length === 1 && otherFiling.corrections[0].pull === null, "an owner note never inherits another author's link");
const ownLink = gather([{ ...issue, user: { login: "other" } }], { notes: () => [{ ...note, body: issue.body + "\n" + note.body }] });
ok(ownLink.corrections.length === 1 && ownLink.corrections[0].pull === 1 && linked(ownLink).includes("through the period — 1."),
  "an explicit owner note stands on another author's filing");
for (const change of [{ user: { login: [owner] } }, { created_at: "invalid" }, { body: [note.body] }]) {
  const data = gather([{ ...issue, body: note.body, ...change }], { notes: () => [ownerNote] });
  ok(data.correctionEvidence.incomplete && linked(data).includes("through the period — 0."), "an unread filing gives no fallback", linked(data));
}
const outsider = { ...note, id: 7, login: "other", body: "Correction: looks wrong\nBrought in by: #55" };
const complete = gather([partial], { notes: () => [note, outsider] });
ok(!complete.correctionEvidence.incomplete && linked(complete).includes("through the period — 1.") && complete.corrections.length === 1,
  "other authors count towards completeness but never supply a declaration");
const conflict = gather([{ ...partial, body: issue.body + "\n" + note.body }], { notes: () => [note, { ...note, body: "" }] });
ok(linked(conflict).includes("through the period — 1.") && conflict.correctionEvidence.incomplete,
  "a conflicting comment does not erase an independent explicit issue link");

const closed = { ...issue, labels: ["correction", "bug"], comments: 0, state: "closed", state_reason: "completed", closed_at: at("08") };
const second = { ...closed, number: 3, labels: ["bug"], closed_at: at("14") };
let reads = [];
const durations = issues => gather([...issues, second], { pulls: [], events: n => {
  reads.push(n);
  return ["06", "03"].map(h => ({ event: "labeled", label: "queued", at: at(h) }));
} });
const replay = durations([closed, { ...closed }]);
ok(reads.sort().join() === "2,3" && row(replay, "live").text === "9 h (of 2)" && row(replay, "queued").text === "8 h (of 2)"
  && replay.corrections.length === 1, "a completed issue spends one event lookup and one place in each measure", reads);
// #3393. Neither clock needs a pull request. Compare old and new reports under the issue endpoints.
const queueTime = "from the first queued label until the issue was closed as completed, the median";
const bugTime = "from opening a bug issue until it was closed as completed, the median";
const previousTimes = "  - from joining the queue to merged, the median: 4 h (of 30).\n"
  + "  - from a bug's report to its fix live, the median: 5 h (of 31).";
const compared = print(replay, previousTimes);
for (const [key, label, now, prior] of [["queued", queueTime, "8 h (of 2)", "4 h (of 30)"], ["live", bugTime, "9 h (of 2)", "5 h (of 31)"]]) {
  ok(compared.includes(`${label}: ${now}, over the last 3 months, still under 30. At the first reading: ${first[key]}. At the last report: ${prior}.`)
    && line(print(replay, compared), label).includes("At the last report: " + now),
    "issue closure keeps the first and previous readings for " + key, line(compared, now));
  ok(carry(previousTimes)?.includes(label + " " + prior) && carry(compared).includes(label + " " + now),
    "the summary names both endpoints even for older reports of " + key, carry(previousTimes));
  const warning = prior + " (1 not read)", incomplete = previousTimes.replace(prior, warning);
  ok(carry(incomplete)?.includes(label + " " + warning) && line(print(replay, incomplete), label)?.includes("At the last") === false,
    "an older partial duration keeps its warning and stays out of comparisons for " + key);
}
// A spent event budget is different from a complete read with no queued label.
{
  const timed = (calls, previous, skip = false) => {
    const gh = route => {
      if (route.includes("/issues?")) return JSON.stringify([closed, second]);
      if (route.includes("/events?") && !(skip && route.includes("/2/"))) {
        return JSON.stringify([{ event: "labeled", label: { name: "queued" }, created_at: at("03") }]);
      }
      return "[]";
    };
    // Keep the historical first reading without scanning the checkout for code growth.
    return reader.report({ repo, month, manifest: "", root, previous, gh, budget: { calls, ms: 60000 } }).join("\n");
  };
  const full = timed(4), limited = timed(3, full), none = timed(2, full), unqueued = timed(4, full, true);
  const warning = " (queue events read for 1 of 2 issues)";
  ok(line(full, queueTime).includes("At the first reading: " + first.queued)
    && limited.includes("the queue's times of 1 of 2 issues") && line(limited, queueTime).includes("11 h (of 1)" + warning)
    && !line(limited, queueTime).includes("At the") && line(limited, bugTime).includes("At the last report: 9 h (of 2)"),
    "a partial event budget qualifies only the queue median and leaves bug times comparable", line(limited, queueTime));
  ok(line(none, queueTime).includes("none (queue events read for 0 of 2 issues)") && !line(none, queueTime).includes("At the")
    && line(unqueued, queueTime).includes("11 h (of 1), over") && line(unqueued, queueTime).includes("At the last report: 8 h (of 2)"),
    "an unread event list stays unknown while an issue with no queue event contributes no time", line(none, queueTime));
  const old = limited.replace(warning, "").replace(queueTime, "from joining the queue to merged, the median");
  const combined = old.replace(/^- Read in part, .*$/mu, reader.shortLine([
    { part: "corrections", read: 0, of: 1 }, { part: "queued", read: 1, of: 2 }, { part: "sample", read: 0, of: 1 },
  ]));
  for (const text of [limited, old, combined]) {
    const publicText = "**The outcomes in " + month + "**\n" + text, again = print(replay, text);
    ok(carry(text).includes(queueTime + " 11 h (of 1)" + warning) && countsFrom(publicText, true, new Set())?.includes(warning)
      && !countsFrom(publicText, false, new Set())?.includes(warning) && !line(again, queueTime).includes("At the last")
      && line(again, queueTime).includes("At the first") && line(again, bugTime).includes("At the last"),
      "current and old budget warnings survive public summaries and withhold only the partial comparison", line(again, queueTime));
  }
  ok(carry(old.replace("11 h (of 1)", "11 h (of 1) (1 not read)")).includes("11 h (of 1) (1 not read)" + warning)
    && !carry(limited.replace(warning, " (queue events read for 0 of 2 issues)")).includes(queueTime)
    && !carry(limited.replace("9 h (of 2)", "9 h (of 2)" + warning)).includes(bugTime),
    "event coverage preserves separate disputes and admits no extra wording in other rows");
  // Each observed queue start needs a read. A read need not supply a start.
  for (const text of [old, limited]) {
    const sample = (events, value) => text.replaceAll("1 of 2 issues", events + " issues").replace("11 h (of 1)", value);
    for (const inconsistent of [sample("0 of 2", "11 h (of 1)"), sample("1 of 2", "11 h (of 2)"), sample("1 of 2", "11 h")]) {
      const summary = countsFrom("**The outcomes in " + month + "**\n" + inconsistent, true, new Set());
      ok(!summary.includes(queueTime) && summary.includes(bugTime + " 9 h (of 2)")
        && !line(print(replay, inconsistent), queueTime).includes("At the last"),
        "an unsupported queue sample leaves the independent bug time intact", line(inconsistent, "11 h"));
    }
    const smaller = "2.5 days (of 2) (1 not read)";
    ok(carry(sample("3 of 5", smaller)).includes(smaller + " (queue events read for 3 of 5 issues)")
      && carry(sample("0 of 2", "none read, of 3")).includes("none read, of 3 (queue events read for 0 of 2 issues)")
      && carry(sample("0 of 2", "none")).includes("none (queue events read for 0 of 2 issues)"),
      "unqueued issues and disputed closures need no observed start");
  }
  for (const bad of ["3 of 2", "1 of 31", "1".repeat(301), "", "<b>", "/file", "private", "null"]) {
    const forged = old.replace("1 of 2 issues", bad + " issues");
    ok(!carry(forged).includes(queueTime) && carry(forged).includes(bugTime) && !line(print(replay, forged), queueTime).includes("At the last"),
      "invalid queue coverage cannot supply a public value or a comparison", bad);
  }
}
for (const state_reason of ["not_planned", null]) {
  const unplanned = { ...closed, state_reason };
  const single = issueFacts([unplanned]);
  ok(!single.done.length && !single.bugs.length && !single.unread.live.length && !single.unread.queued.length,
    "a closure without completion supplies neither duration");
  for (const pair of [[closed, unplanned], [unplanned, closed]]) {
    const disputed = issueFacts(pair);
    ok(!disputed.done.length && !disputed.bugs.length && disputed.unread.live.length === 1 && disputed.unread.queued.length === 1,
      "disputed completion withholds both durations in either order");
  }
}
for (const change of [{ labels: [] }, { created_at: at("01") }, { closed_at: at("04") }, { state: "open" }]) {
  const edited = { ...closed, ...change };
  for (const issues of [[closed, edited], [edited, closed, edited]]) {
    const data = durations(issues), report = print(data, known);
    ok(data.bugs.length === 1 && row(data, "live").text.includes("12 h (of 1)") && row(data, "live").text.includes("not read")
      && line(report, bugTime)?.includes("At the") === false && line(print(replay, report), bugTime)?.includes("At the last") === false,
      "only the known duration contributes when versions differ on " + Object.keys(change), line(report, bugTime));
  }
}
ok([at("01"), null, "2026-02-30T00:00:00Z"].every(closed_at => !gather([{ ...closed, closed_at }]).bugs.length),
  "negative and invalid lifetimes give no observation");

const earlier = { ...closed, created_at: "2026-01-01T02:00:00Z", closed_at: "2026-01-01T04:00:00Z" };
const distant = durations([earlier, { ...earlier, labels: [] }]);
ok(row(distant, "live").text === "12 h (of 1)", "a dispute entirely outside the pooled window does not qualify a current duration");
const mixed = print(durations([closed, { ...closed, labels: [] }]));
ok(carry(mixed).includes(bugTime + " 12 h (of 1) (1 not read)"), "the public lifetime retains its missing count");
const key = "tasks/x.md: A rule";
const pruning = { repo, owner, from: at("00"), to: at("20"),
  all: [{ key, file: "tasks/x.md", lead: "A rule", text: "" }], known: new Set(), numbers: { [key]: "correction: misread; outcome: asked" } };
const prune = (issues, notes, discussion) => counts({ ...pruning, gh: host(issues, notes, discussion) });
const declared = { ...note, body: note.body + "\nCorrection: rule missing" };
const filing = { ...issue, body: issue.body + "\nRule: " + key };
const agreed = await prune([filing, filing], [declared, declared]);
ok(agreed.direct.misread === 1 && agreed.direct.failed === 1 && agreed.corrections["rule missing"] === 1
  && agreed.numbers[key] === 1 && agreed.prevented[key] === 1, "pruning counts a repeated issue, note and cited rule once");
const start = "2026-10-01T02:00:00+02:00", end = "2026-10-01T16:00:00-04:00";
const ruleLine = "\nRule: " + key;
const preventive = { ...declared, body: declared.body + ruleLine + ruleLine };
const older = { ...issue, created_at: "2026-09-30T23:59:59Z" };
const fromNote = await prune([older], [preventive, preventive]);
ok(fromNote.direct.misread === 0 && fromNote.corrections["rule missing"] === 1 && fromNote.prevented[key] === 1,
  "a repeated owner correction on an older issue contributes its preventive evidence once");
const staged = { name: "example", holds: [key], inPart: [] }, texts = new Map([[key, "A rule"]]);
const without = { example: { verdict: "pass", removal: removalOf(staged, texts) } };
const action = (record, harm) => step(pruning.all[0], {
  changes: changes({ key, checks: [], runs: [], cases: [staged], harm, now: { ...record, without }, texts }),
  reaches: { answer: "yes" }, cost: { where: "need", bugs: 0, rounds: 0, seconds: 0 },
}).step;
ok(action(fromNote, false) === "stays" && action(fromNote, true) === "goes"
  && action(await prune([older], [declared]), false) === "goes",
  "the note keeps an ordinary rule despite a passing case, while rare harm still uses that case alone");
for (const [parent, comment, expected] of [
  [issue, preventive, 1], [filing, preventive, 2], [older, { ...preventive, created_at: start }, 1],
  [issue, { ...preventive, created_at: end }, 0], [{ ...issue, user: outsider }, preventive, 1],
  [issue, { ...preventive, user: outsider }, 0], [issue, { ...note, body: note.body + ruleLine }, 0],
  [issue, { ...note, body: "<!--\nCorrection: misread\n-->" + ruleLine }, 0],
  [empty, preventive, 0], [{ ...issue, state_reason: "not_planned" }, preventive, 0], [{ ...issue, pull_request: {} }, preventive, 0],
]) {
  const result = await prune([parent], [comment]);
  ok((result.prevented[key] ?? 0) === expected, "each eligible correction contributes at its own time", JSON.stringify([parent, comment]));
}
for (const [created_at, expected, bounds] of [
  [at("00"), 1], ["2026-10-01T00:00:00.000Z", 1], ["2026-09-30T20:00:00-04:00", 1],
  ["2026-10-01T19:59:59.999Z", 1], ["2026-10-01T20:00:00.000Z", 0], [end, 0],
  [at("00"), 1, { from: start }], [at("19"), 1, { to: end }], [at("20"), 0],
]) {
  const gh = host([{ ...filing, created_at, comments: 0 }]);
  const result = await counts({ ...pruning, ...bounds, gh });
  ok(result.direct.misread === expected && result.corrections.misread === expected
    && result.numbers[key] === expected && (result.prevented[key] ?? 0) === expected,
    "the filing and its citation use the same inclusive start and exclusive end at " + created_at, JSON.stringify(bounds));
}

// The findings and monthly citations each read issue comments, including unsampled discussions.
for (const conflictAt of [0, 1, 2]) {
  let listings = 0, result, error;
  const fallback = host([filing], [declared]);
  const elsewhere = { ...declared, issue_url: "repos/" + repo + "/issues/99", user: { login: "other" } };
  const gh = route => {
    if (route.includes("/pulls/comments?")) return JSON.stringify([elsewhere]);
    if (!route.includes("/issues/comments?")) return fallback(route);
    const repeat = { ...declared, issue_url: "repos/" + repo + "/issues/2" };
    return JSON.stringify([++listings === conflictAt ? elsewhere : repeat, { ...elsewhere, id: 7 }]);
  };
  try { result = await counts({ ...pruning, gh }); } catch (e) { error = e; }
  if (conflictAt) ok(/correction coverage incomplete/iu.test(error?.message),
    "a reused ID on an unsampled thread prevents recording at listing " + conflictAt, error?.message);
  else ok(listings === 2 && result?.direct.failed === 1 && result.corrections["rule missing"] === 1,
    "a repeat on its own thread, a separate ID and an inline ID cost no extra reads and leave the correction intact");
}
const priorPost = { ...note, id: 9, body: "Discussion" };
const revisit = { ...declared, issue_url: "repos/" + repo + "/issues/2" };
for (const pass of [1, 2]) {
  for (const [why, change, consistent] of [
    ["withdrawn link", { body: "Correction: rule missing" }], ["new kind", { body: issue.body + "\n" + note.body }],
    ["new citation", { body: preventive.body }], ["different author", { user: outsider }], ["different time", { created_at: at("05") }],
    ["same evidence", { body: "Additional detail\n" + declared.body, created_at: "2026-10-01T06:00:00+02:00" }, true],
  ]) {
    let seen = 0, result, error;
    const fallback = host([issue], [declared]);
    const gh = route => route.includes("/issues/comments?")
      ? JSON.stringify([++seen === pass ? { ...revisit, ...change } : revisit]) : fallback(route);
    try { result = await counts({ ...pruning, gh }); } catch (e) { error = e; }
    ok(consistent ? seen === 2 && result?.direct.failed === 1 : /correction coverage incomplete/iu.test(error?.message),
      "a second observation of the same comment on listing " + pass + " — " + why, error?.message);
  }
}
for (const [why, change] of [
  ["sampled PR ID assigned to the correction", { id: priorPost.id }],
  ["missing ID", { id: undefined }], ["zero ID", { id: 0 }], ["unlisted ID", { id: 13 }],
  ["missing thread", { issue_url: null }], ["non-text thread", { issue_url: [revisit.issue_url] }],
]) {
  const fallback = host([filing], [declared], [priorPost]);
  const gh = route => route.includes("/issues/comments?") ? JSON.stringify([revisit, { ...revisit, ...change }]) : fallback(route);
  let error;
  try { await counts({ ...pruning, gh }); } catch (e) { error = e; }
  ok(/correction coverage incomplete/iu.test(error?.message), "a repeat cannot hide a disputed correction comment — " + why);
}
const ignored = [{ labels: [] }, { pull_request: {} }, { state_reason: "not_planned" }, { user: { login: "other" } }, { created_at: at("20") }];
const eligible = await prune([filing, ...ignored.map((fields, i) => ({ ...filing, number: 10 + i, comments: 0, ...fields }))], [declared]);
ok(eligible.prevented[key] === 1, "only eligible citations in the verified census count, even if a later listing would omit them");
const noKind = { ...issue, comments: 0, labels: ["correction", null], body: note.body };
for (const [issues, discussion] of [
  [[issue, other]], [[issue, empty]], [[empty, issue]], [[partial]], [[{ ...issue, labels: [null] }]], [[filing], [note]], [[noKind]],
]) {
  let error;
  try { await prune(issues, [declared], discussion); } catch (e) { error = e; }
  ok(/correction coverage incomplete/iu.test(error?.message), "pruning refuses a partial correction census", error?.message);
}
ok(!(await prune([])).prevented[key] && (await prune([empty])).corrections.misread === 0, "a readable absence of corrections can still be recorded");
const trulyEmpty = gather([], { pulls: [] });
ok(!trulyEmpty.correctionEvidence.incomplete && row(trulyEmpty, "misread").text.includes("0 merged"), "a valid empty listing is complete");
const fixed = (data, given) => reader.fixedRows(data, window, given).find(m => m.key === "misread");
ok(fixed(two).text.includes("incomplete") && fixed(replay).text.startsWith("1 (± 2)") && fixed(replay).months === 1,
  "fixed spans use the same incomplete marker and count each issue once");
ok(fixed(two, []).text.startsWith("0 (± 0)") && fixed(two, [{ at: at("04"), pull: 1, kind: "misread" }]).text.startsWith("1 (± 2)"),
  "explicit historical corrections, including an empty list, replace host evidence");

// The complete-list caller already checked the host total before selecting owner notes.
// It needs undated evidence intact to mark only the affected merges unknown.
const linkedIssue = { ...partial, body: issue.body + "\n" + note.body };
const selected = correctionEvidence([linkedIssue, linkedIssue], [ownerNote, ownerNote], owner);
ok(!selected.invalidOrConflicting && selected.records.length === 2 && selected.records.every(c => c.pull === 1),
  "a complete owner projection can inherit its issue link without the other author's note");
for (const body of [linkedIssue.body, issue.body]) {
  const { records } = correctionEvidence([{ ...issue, body, created_at: null }], [], owner);
  ok(records.length === 1 && records[0].at === null && records[0].pull === (body === issue.body ? null : 1),
    "an undated filing remains evidence with or without a link");
}
const undated = correctionEvidence([{ ...linkedIssue, comments: 1 }], [{ ...ownerNote, at: null }], owner);
ok(undated.records.length === 2 && undated.records[1].pull === 1 && undated.records[1].at === null,
  "an owner note missing its time cannot disappear from a complete-list comparison");
const listings = issueFacts([linkedIssue, linkedIssue, { ...issue, pull_request: {} }]);
const budgeted = notes => reconcile(listings.groups, notes, owner, new Set()).evidence;
ok(listings.threads.join() === "2" && budgeted([ownerNote]).incomplete && budgeted([ownerNote]).records[1].pull === null
  && !budgeted([ownerNote, outsider]).incomplete && budgeted([ownerNote, outsider]).records[1].pull === 1,
  "the budgeted listing still needs every author before inheriting links");

// An owner can supply a missing link in a later note. Page order and ID order are not chronology.
const rival = { ...note, id: 5, body: "Brought in by: #4" };
const alias = { ...rival, at: "2026-09-30T23:00:00-05:00" };
const later = { ...rival, at: "2026-09-30T23:00:00.001-05:00" };
const unlinked = { ...ownerNote, id: 8, at: at("06") };
for (const [why, notes, expected] of [
  ["conflicting tie", [note, rival], null], ["same instant", [note, alias], null],
  ["later link", [note, later], 4], ["agreeing tie", [note, { ...alias, body: note.body }], 1],
  ["superseded tie", [note, rival, { ...later, id: 9 }], 4],
  ["other author", [note, { ...later, login: "other" }], 1],
]) {
  const thread = { ...issue, comments: notes.length + 1 };
  for (const page of [[...notes, unlinked], [unlinked, ...notes.toReversed()]]) {
    const read = reconcile(issueFacts([thread]).groups, page, owner).evidence;
    const full = correctionEvidence([thread], page, owner);
    ok(!read.incomplete && [read, full].every(e => !e.invalidOrConflicting && e.records.length === 2
      && e.records.every(c => c.kind === "misread" && c.pull === expected)),
      "the filing and the kind-only note inherit only the newest agreed target — " + why, JSON.stringify(read.records));
  }
}
for (const date of [null, "invalid"]) {
  const missing = { ...rival, at: date };
  for (const page of [[note, missing], [missing, note]]) {
    const read = reconcile(issueFacts([partial]).groups, page, owner).evidence;
    const full = correctionEvidence([partial], page, owner);
    ok(read.incomplete && read.records[0].pull === null && full.records.length === 1 && full.records[0].pull === null,
      "a competing link without chronology cannot establish the newest target");
  }
  const unanimous = correctionEvidence([partial], [note, { ...missing, body: note.body }], owner);
  ok(unanimous.records[0].pull === 1, "a complete owner listing needs no chronology to agree on a target");
}

const priced = notes => {
  const data = gather([partial], { notes: n => n === issue.number ? notes : [] });
  data.merged[0].took = { answers: 2, out: 100, into: 200 };
  return data;
};
for (const page of [[note, rival], [rival, note]]) {
  const data = priced(page), text = print(data, known);
  const result = await prune([partial], page);
  ok(result.direct.failed === null && result.direct.misread === 1 && result.corrections.misread === 1,
    "pruning records the correction without guessing which merge failed");
  ok(linked(data).includes("period — 0.") && linked(data).includes("total unknown")
    && ["within two weeks", "not corrected after"].every(label => line(text, label).includes("total unknown")
      && !line(text, label).includes("At the") && !line(print(complete, text), label).includes("At the last") && !carry(text).includes(label))
    && carry(text).includes("corrections that the task was misread") && line(text, "cost of a merged task").includes("At the last"),
    "attribution uncertainty stays with the affected counts, comparisons and summaries", linked(data));
}
const settled = priced([declared, rival]);
ok(row(settled, "failed").text.includes("100%") && row(settled, "uncorrected").text.includes("every priced task corrected")
  && linked(settled).includes("period — 1.") && linked(settled).includes("total unknown"),
  "an explicit note proves this merge was corrected even when another record cannot be attributed");
const unrelated = priced([rival, { ...note, body: "Brought in by: #5" }]);
ok(row(unrelated, "failed").text.includes(", 0%") && row(unrelated, "uncorrected").text.includes("1 not corrected")
  && !linked(unrelated).includes("total unknown"), "unrelated targets cannot obscure this merge");
const reverted = priced([note, rival]);
reverted.reverts.push({ of: 1, when: at("04") });
ok(row(reverted, "failed").text.includes("100%") && row(reverted, "uncorrected").text.includes("total unknown"),
  "a known revert settles the failure independently of the correction link");
const beforeMerge = priced([note, rival]);
beforeMerge.merged[0].when = at("03");
ok(row(beforeMerge, "failed").text.includes(", 0%") && !linked(beforeMerge).includes("total unknown"),
  "the filing date still controls the follow-up window when later links disagree");
// A link-only reply can name the merge later without moving the correction itself.
const oneTask = "2 answers, 100 output tokens (of 1 priced, 1 not corrected)";
const costLine = text => line(text, "not corrected after");
for (const [why, secondNote] of [["certain", { ...rival, body: note.body }], ["disputed", rival]]) {
  const data = priced([note, secondNote]);
  for (const when of [at("03"), at("05"), at("02"), "2026-09-30T22:00:00.000-04:00"]) {
    data.merged[0].when = when;
    ok(row(data, "uncorrected").text === oneTask, why + " link at or before the merge leaves its price intact at " + when);
  }
  data.merged[0].when = "2026-10-01T03:59:59.999+02:00";
  ok(row(data, "uncorrected").text.includes(why === "certain" ? "every priced task corrected" : "total unknown"),
    "a correction a millisecond later matters for a " + why + " link");
}
const prior = { ...other, created_at: at("00"), comments: 0, body: linkedIssue.body };
const mixedTimes = gather([prior, partial], { notes: n => n === issue.number ? [note, rival] : [] });
mixedTimes.merged[0].took = beforeMerge.merged[0].took;
const pricedText = print(beforeMerge, known), disputedText = print(mixedTimes, pricedText);
ok(costLine(pricedText).includes("At the last") && carry(pricedText).includes(oneTask)
  && costLine(disputedText).includes("total unknown") && !costLine(disputedText).includes("At the")
  && !carry(disputedText).includes("not corrected after") && !costLine(print(beforeMerge, disputedText)).includes("At the last"),
  "an earlier definite correction cannot hide a later dispute or allow a comparison in either direction");
const fixedCost = records => reader.fixedRows(mixedTimes, window, records).find(r => r.key === "uncorrected").text;
ok(fixedCost([]) === oneTask && fixedCost([{ at: "2026-10-20T00:00:00Z", pull: 1, kind: "misread" }]).includes("every priced task corrected"),
  "empty history is valid and a definite later correction counts beyond the two-week failure window");
const history = { at: at("04"), pull: 1, kind: "misread" };
// The filing time decides follow-up even when later replies first supply the target.
const periodEnd = "2026-11-01T00:00:00Z";
for (const [created_at, after, inTwoWeeks] of [
  ["2026-10-01T00:59:59.999Z", false, false], [pull.merged_at, false, false], ["2026-09-30T21:00:00-04:00", false, false],
  ["2026-10-01T01:00:00.001Z", true, true], ["2026-10-15T00:59:59.999Z", true, true],
  ["2026-10-15T01:00:00Z", true, true], ["2026-10-15T01:00:00.001Z", true, false], [periodEnd, true, false],
]) {
  for (const disputed of [false, true]) {
    const notes = [note, disputed ? rival : { ...rival, body: note.body }].map(c => ({ ...c, created_at: "2026-11-01T02:00:00Z" }));
    const gh = host([{ ...partial, created_at }], notes);
    const data = reader.read(repo, window.from, window.to, owner, gh);
    data.merged[0].took = mixedTimes.merged[0].took;
    const result = await counts({ ...pruning, to: periodEnd, gh });
    const failure = inTwoWeeks ? (disputed ? null : 1) : 0;
    const activity = after && created_at !== periodEnd;
    ok(row(data, "failed").text.includes(failure === null ? "total unknown" : failure ? ", 100%" : ", 0%")
      && result.direct.failed === failure && result.direct.misread === Number(created_at !== periodEnd)
      && row(data, "uncorrected").text.includes(after ? (disputed ? "total unknown" : "every priced task corrected") : oneTask)
      && linked(data).includes("period — " + Number(activity && !disputed) + ".") && linked(data).includes("total unknown") === (activity && disputed),
      "failure, pruning, cost and activity agree on the start and retain their own ends at " + created_at + (disputed ? " disputed" : " definite"));
  }
  const undo = { ...pull, number: 5, user: { login: "dependabot[bot]" }, title: 'Revert "x"', body: "Reverts " + repo + "#1", merged_at: created_at };
  const data = gather([], { pulls: [pull, undo] });
  ok(row(data, "failed").text.includes(inTwoWeeks ? ", 100%" : ", 0%"), "a revert must follow the merge within two weeks at " + created_at);
}
const tied = { ...history, at: pull.merged_at }, missingTime = { ...history, at: null };
for (const records of [[tied, missingTime], [missingTime, tied]]) {
  for (const when of [pull.merged_at, at("04")]) {
    const rows = reader.fixedRows({ ...mixedTimes, reverts: [{ of: 1, when }] }, window, records);
    ok(rows.find(r => r.key === "failed").text.includes(when === pull.merged_at ? "total unknown" : ", 100%")
      && rows.find(r => r.key === "uncorrected").text.includes("total unknown"),
      "only a later independent revert can settle failure beside a tie and an undated correction");
  }
}
for (const date of [null, undefined, "invalid", [at("04")], "2026-02-30T00:00:00Z", "2026-11-31T01:00:00Z"]) {
  const unknown = { ...history, at: date };
  const rows = reader.fixedRows(mixedTimes, window, [unknown]);
  const value = key => rows.find(r => r.key === key).text;
  const text = lines({ rows, first, previous: pricedText }).join("\n");
  ok(["uncorrected", "failed", "misread", "corrected"].every(k => value(k).includes("total unknown"))
    && value("missing").startsWith("0 (± 0)") && value("cost").includes("2 answers")
    && !costLine(text).includes("At the") && !carry(text).includes("not corrected after"),
    "an unreadable historical date leaves affected measures and comparisons unknown — " + date, value("uncorrected"));
  ok(fixedCost([{ ...unknown, pull: 99 }]) === oneTask && fixedCost([unknown, history]).includes("every priced task corrected")
    && reader.fixedRows(mixedTimes, window, [history, unknown]).find(r => r.key === "failed").text.includes("100%"),
    "an unrelated target or independent correction settles merge membership — " + date);
}
ok([at("00"), "2026-09-30T21:00:00-04:00"].every(date => fixedCost([{ ...history, at: date }]) === oneTask)
  && fixedCost([{ ...history, at: null, pull: null, possiblePulls: [1, 4] }]).includes("total unknown"),
  "earlier and simultaneous history stay separate from an undated disputed target");
const direct = reconcile(issueFacts([linkedIssue]).groups, [note, { ...rival, body: rival.body + "\nCorrection: looks wrong" }], owner).evidence;
ok(direct.records.map(c => c.pull).join() === "1,4", "explicit filing and note targets override any competing fallback");

for (const pair of [[issue, other], [other, issue]]) {
  const text = report(pair, 12, known), rows = affectedRows(text);
  ok(/Linked post-merge.*period — 0\..*records read — 2\./u.test(text) && !affected.test(carry(text))
    && rows.length === 7 && rows.every(l => l.includes("incomplete") && !l.includes("At the")),
    "one note ID on two issues cannot link either filing or enter public totals", line(text, "Linked post-merge"));
}
const trio = [{ ...issue, body: note.body }, { ...other, body: "Brought in by: #9" }, { ...issue, number: 4 }];
const shared = [ownerNote, { ...ownerNote, issue: 3 }, { ...ownerNote, issue: 4, id: 1 }];
for (const data of [correctionEvidence(trio, shared, owner), reconcile(issueFacts(trio).groups, shared, owner).evidence]) {
  ok(data.invalidOrConflicting === 2 && data.records.length === 2 && data.records.every(c => c.pull === null)
    && (!data.observed || data.observed.length === 4),
    "a note cannot inherit two links, and an unrelated thread stands", JSON.stringify(data));
}
const separate = reconcile(issueFacts(trio).groups, [ownerNote, { ...shared[1], id: 2 }, shared[2]], owner).evidence;
ok(!separate.incomplete && separate.records.map(c => c.pull).join() === "1,1,9,9,,",
  "distinct IDs with the same text inherit their own links");
const zero = issueFacts([{ ...issue, number: 0 }, { ...issue, number: 1 }]);
ok(zero.threads.join() === "1" && reconcile(zero.groups, [], owner).evidence.invalidOrConflicting === 1,
  "issue zero is neither evidence nor a lookup");
ok(budgeted([ownerNote, { ...ownerNote, id: 0 }]).invalidOrConflicting === 1, "note zero cannot fill the count");
const none = issueFacts([{ ...issue, comments: 0 }]), extra = reconcile(none.groups, [note], owner).evidence;
ok(!none.threads.length && extra.incomplete && extra.records[0].pull === null
  && reconcile(none.groups, [{ ...outsider, id: 0 }], owner).evidence.incomplete,
  "a note contradicts a zero count and cannot justify fallback");

// Shift a merge from page two to the front while listing by update. Each stable view
// has thirty fixes among sixty merges. Mixing pages repeats only the unmerged item.
const span = windowOf(month, 3);
const pulls = Array.from({ length: 101 }, (_, i) => {
  const number = i + 1, when = number <= 59 || number === 101 ? at("08") : "2026-09-01T08:00:00Z";
  return { ...pull, number, body: "Fixes #" + (1000 + number), merged_at: number === 100 ? null : when,
    created_at: when.replace("08:00", "01:00"), updated_at: new Date(span.to - number * 3600000).toISOString() };
});
const moved = [{ ...pulls.at(-1), updated_at: new Date(span.to - 1000).toISOString() }, ...pulls.slice(0, -1)];
const issues = pulls.map(p => ({ ...closed, number: p.number + 1000, labels: p.number <= 29 || p.number >= 60 ? ["bug"] : [],
  created_at: p.created_at, closed_at: p.merged_at, state: p.merged_at ? "closed" : "open" }));
const pages = mode => route => {
  const offset = (Number(new URLSearchParams(route.split("?")[1]).get("page")) - 1) * 100;
  if (route.includes("/pulls?state=all")) {
    const rows = mode === "last" || (mode === "mix" && offset) ? moved : pulls;
    if (mode === "conflict" && offset) return JSON.stringify([{ ...pulls[0], body: "" }]);
    return JSON.stringify(rows.slice(offset, offset + 100));
  }
  if (route.includes("/issues?state=all")) {
    if (mode === "issue" && offset) return JSON.stringify([issues[0]]);
    return JSON.stringify(issues.slice(offset, offset + 100));
  }
  if (route.includes("/actions/runs?")) return '{"workflow_runs":[]}';
  return "[]";
};
const listed = mode => reader.read(repo, span.from, span.to, owner, pages(mode));
const firstPage = listed("first"), stable = print(firstPage), drift = listed("mix"), mixedPages = print(drift, stable);
const target = MEASURES.find(m => m.key === "mending");
for (const data of [firstPage, listed("last")]) {
  ok(target.of(data, window).text === "30 (± 11) of 60, 50%" && row(data, "mending").months === 1
    && line(print(data, stable), mends).includes("At the last"), "either complete ordering gives the same unpooled rate");
}
ok(!drift.short.length && drift.merged.length === 99 && target.of(drift, window).n === null
  && row(drift, "mending").months === 1 && row(drift, "mending").text.includes("listing incomplete"),
  "repeating an unmerged item cannot turn 30 of 60 into a definite 29 of 59 or pool to 69 of 99", line(mixedPages, mends));
ok(!line(mixedPages, mends).includes("At the") && !line(print(firstPage, mixedPages), mends).includes("At the last")
  && !carry(mixedPages).includes(mends) && line(mixedPages, bugTime)?.includes("At the last") && carry(mixedPages).includes(bugTime),
  "a gap in the pull listing suppresses both comparisons and public rates, preserving issue lifetimes");
ok(reader.fixedRows(drift, window).every(r => ["queued", "live"].includes(r.key) || r.text.includes("listing incomplete"))
  && attemptLines(drift, window).some(l => l.includes("listing incomplete")), "fixed spans and work activity disclose the same pull gap");
const competing = listed("conflict");
ok(competing.merged.find(p => p.number === 1).mends === null && target.of(competing, window).n === null,
  "both versions survive a page overlap for the per-merge decision");
const issueGap = listed("issue"), issueText = print(issueGap, stable);
ok(issueGap.correctionEvidence.incomplete && line(issueText, bugTime)?.includes("At the") === false
  && !carry(issueText).includes(bugTime) && !affected.test(carry(issueText))
  && line(issueText, "cost of a merged task").includes("At the last"), "issue-page overlap leaves independent pull costs comparable");
const recorded = await counts({ repo, owner, gh: pages("mix"), from: at("00"), to: at("20"), all: [], known: new Set(), numbers: {} });
ok(recorded.direct.failed === null && recorded.direct.misread === 0 && recorded.corrections.misread === 0,
  "pruning leaves the affected merge count unread but keeps independent correction counts");
const onePage = rows => reader.read(repo, span.from, span.to, owner, route =>
  JSON.stringify(route.includes("/pulls?state=all") ? rows : route.includes("/issues?state=all") ? [closed] : []));
ok(target.of(onePage([pull, { ...pull }]), window).text === "1 (± 2) of 1, 100%"
  && target.of(onePage([pull, { ...pull, body: "" }]), window).text === "none read, of 1",
  "one page can still preserve an agreed or disputed version");
const broken = onePage([pull, { ...pull, number: "bad" }]);
ok(target.of(broken, window).n === null && broken.merged.length === 1 && broken.sample.length === 1,
  "a malformed pull identity cannot provide a denominator or a lookup");
let pagesRead = 0;
const capped = reader.read(repo, span.from, span.to, owner, route => {
  if (!route.includes("/pulls?state=all")) return "[]";
  const page = pagesRead++;
  return JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ number: 1 + i + page * 100, updated_at: at("01") })));
});
ok(pagesRead === 200 && target.of(capped, window).n === null,
  "a full last page at the existing pull limit is unread without another request");
done("outcome issue evidence");
