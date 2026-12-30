// #2043 and #2463. A decision needs attributable observations, even when listings repeat or disagree.
import assert from "node:assert/strict";
import test from "node:test";
import { correctionCounts, interval, measuresOf, verdict } from "../scripts/builder-trial.mjs";
import { ARMS, REVIEWER_ARM, armsPrint, builderRow, plain, reviewerRow } from "../scripts/cheaper-trial.mjs";
import { bugs, givenOf, reviewThreads } from "../scripts/review-record.mjs";
import { priced, readings } from "../scripts/core-cost.mjs";

const owner = "example", repo = "example/demo", number = 7;
const at = "2026-11-10T09:00:00Z", when = "2026-11-10T10:00:00Z", later = "2026-11-11T09:00:00Z";
const head = "a".repeat(40), next = "b".repeat(40), start = "c".repeat(40);
const merged = [{ number, when }, { number: 8, when: later }];
const commit = (sha, parent) => ({ sha, at, parents: [{ sha: parent }] });
const post = (id, sha = head, count = "Blocking findings: 1.") => ({ id, issue: number, at, created_at: at, updated_at: at,
  login: owner, user: { login: owner }, body: `Code review: ${sha}\nReviewer: Sonnet at high.\n${count}\nOther findings: 0.` });
const find = { id: 1, pull: number, user: { login: "chatgpt-codex-connector[bot]", type: "Bot" }, body: "![P1 Badge]", original_commit_id: head, at };

function read(posts = [post(1)], inline = [], issues = []) {
  const listing = (route, jq, keep) => {
    if (route.includes("labels=correction")) return issues.map(keep).filter(Boolean);
    if (route.includes("issues/comments")) return posts.map(keep).filter(Boolean);
    return inline.map(row => keep(/\bid\b/u.test(jq) ? row : { ...row, id: undefined })).filter(Boolean);
  };
  const threads = reviewThreads(repo, merged, [], owner, true, listing);
  return { ...threads, merged, owner, of: m => givenOf(m, threads.issueComments, threads.inline, owner, null),
    commitsOf: () => [commit(head, start)], heads: new Map([[number, head]]), tied: new Map(), took: new Map(), bugSet: new Set([3]) };
}

test("equal endpoints with a recurring binary fraction in either order", () => {
  const zeros = Array(24).fill(0), sample = [3, 2, 2, 1, ...zeros.slice(4)];
  for (const values of [sample, sample.toReversed(), sample.slice(2).concat(sample.slice(0, 2))]) {
    assert.equal(verdict(values, zeros), "inconclusive");
    assert.equal(verdict(zeros, values), "inconclusive");
  }
});

test("a zero upper endpoint stays inconclusive when both sides vary", () => {
  const candidate = [...Array(20).fill(0), 1, 1], control = [...Array(16).fill(0), 1, 1, 2, 2, 2, 2];
  for (const [a, b] of [[candidate, control], [candidate.toReversed(), control.toReversed()]]) {
    assert.equal(interval(a, b).high, 0);
    assert.equal(verdict(a, b), "inconclusive");
  }
});

test("unread totals remain distinct from observed harm and observed zero", () => {
  const partial = measuresOf(merged[0], read([post(1), post(2, head, "")]));
  assert.equal(partial.reviews.postedCode.blocked, "yes");
  assert.equal(partial.reviews.postedCode.points, 1);
  assert.equal(partial.blocking, null);
  assert.equal(partial.findings, null);
  assert.equal(measuresOf(merged[0], read([post(1, head, "No blocking finding.")])).blocking, 0);
});

test("security and design counts preserve known blockers alongside unread totals", () => {
  const as = (kind, p) => ({ ...p, body: p.body.replace("Code review", kind) });
  for (const [kind, channel] of [["Security review", "postedSecurity"], ["Design check", "postedDesign"]]) {
    const known = as(kind, post(2, head, "Blocking findings: 2."));
    const partial = measuresOf(merged[0], read([post(1), known, as(kind, post(3, head, ""))]));
    assert.equal(partial.reviews[channel].blocked, "yes");
    assert.equal(partial.reviews[channel].points, 2);
    assert.equal(partial.reviews.postedCode.points, 1);
    assert.equal(partial.blocking, null);
    assert.equal(partial.findings, null);
    assert.equal(measuresOf(merged[0], read([post(1), known])).blocking, 3);
  }
});

test("no reviews supply no quality evidence", () => {
  const row = measuresOf(merged[0], read([]));
  assert.deepEqual([row.findings, row.blocking, row.rounds], [null, null, null]);
});

test("one placement per event requires the full head history", () => {
  const rounds = (posts, commits, tip) => measuresOf(merged[0], { ...read(posts), commitsOf: () => commits, heads: new Map([[number, tip]]) }).rounds;
  const first = [commit(head, start)], both = [...first, commit(next, head)];
  assert.equal(rounds([post(1)], first, head), 1);
  assert.equal(rounds([post(1), post(2, next)], both, next), 2);
  assert.equal(rounds([post(1)], [], head), null);
  assert.equal(rounds([post(1)], first, next), null);
  assert.equal(rounds([post(1)], [first[0], first[0]], head), null);
  assert.equal(rounds([post(1)], [first[0], commit(next, start)], next), null);
  assert.equal(rounds([post(1)], [{ ...first[0], parents: [] }], head), null);
  const capped = Array.from({ length: 250 }, (_, i) => commit(i.toString(16).padStart(40, "0"), start));
  assert.equal(rounds([post(1, capped[0].sha)], capped, capped.at(-1).sha), null);
  assert.equal(rounds([post(1), post(2, next)], first, head), null);
  assert.equal(rounds([post(1), { ...post(2, "unknown"), at: null }], first, head), null);
});

test("each channel counts distinct posts exactly once across pages", () => {
  const single = measuresOf(merged[0], read([post(1), post(1)], [find, { ...find }]));
  assert.equal(single.blocking, 2);
  assert.equal(single.findings, 2);
  assert.equal(measuresOf(merged[0], read([post(1), post(2)], [find, { ...find, id: 2 }])).blocking, 4);
});

test("disputed comment IDs cannot supply counts or a reviewer", () => {
  for (const evidence of [read([post(1), post(1, next)]), read([post(1)], [find, { ...find, body: "![P2 Badge]" }]),
    read([post(1), { ...post(1), issue: 8 }]), read([post(1)], [find, { ...find, pull: 8 }])]) {
    const observed = measuresOf(merged[0], evidence);
    assert.equal(reviewerRow(merged[0], evidence, null, () => true).group, null);
    assert.deepEqual([observed.blocking, observed.findings, observed.rounds], [null, null, null]);
  }
});

test("disputes remain visible even when one version would be filtered out", () => {
  const outside = { ...post(1), login: "other", user: { login: "other" } };
  const removed = { ...find, body: "Superseded" };
  for (const versions of [[post(1), outside], [outside, post(1)]]) {
    assert.equal(measuresOf(merged[0], read(versions)).blocking, null);
  }
  for (const versions of [[find, removed], [removed, find]]) {
    assert.equal(measuresOf(merged[0], read([post(1)], versions)).blocking, null);
  }
});

test("shared findings and later-round findings require separate proof of misses", () => {
  for (const [posts, inline, observed] of [[[post(1)], [find], 1], [[post(1), post(2, next)], [], null]]) {
    const row = reviewerRow(merged[0], read(posts, inline), null, () => true);
    assert.equal(row.missed, null);
    assert.equal(row.codexBlocking, observed);
  }
});

const correction = { number: 30, created_at: later, user: { login: owner }, comments: 1, labels: ["correction"], body: "Brought in by: #7" };
const note = { issue: 30, id: 51, login: owner, body: "Correction: misread", at: later };
const counts = (issues, comments) => correctionCounts(read(comments, [], issues));

test("a correction link needs owner support", () => {
  const other = { ...correction, user: { login: "another" } };
  assert.equal(counts([other], [note]).get(number), null);
  assert.equal(counts([other], [{ ...note, body: note.body + "\nBrought in by: #7" }]).get(number), 1);
  assert.equal(counts([correction], [note, { ...note }]).get(number), 2);
});

test("a note cannot belong to two threads", () => {
  const issues = [correction, { ...correction, number: 31 }];
  assert.equal(counts(issues, [note, { ...note, issue: 31 }]), null);
  assert.equal(counts(issues, [note, { ...note, issue: 31, id: 52 }]).get(number), 4);
});

const bug = { number: 20, at: later, login: owner, body: "Brought in by: #7" };
const escaped = (issues, comments = []) => {
  const tied = bugs(issues, comments, new Map(merged.map(m => [m.number, m])), owner, true).byPull;
  return merged.map(m => measuresOf(m, { ...read(), tied }).bugs);
};
test("unlinked bugs affect only earlier merges", () => {
  const unlinked = { ...bug, body: "" };
  assert.deepEqual(escaped([unlinked]), [null, 0]);
  assert.deepEqual(escaped([unlinked], [{ ...note, issue: 20, body: bug.body }]), [1, 0]);
  assert.deepEqual(escaped([{ ...bug, body: "Brought in by: #99" }]), [0, 0]);
  assert.deepEqual(escaped([{ ...unlinked, login: "another" }]), [0, 0]);
  assert.deepEqual(escaped([{ ...unlinked, at: null }]), [null, null]);
});
test("one bug per issue and conflicting versions leave uncertain counts", () => {
  assert.deepEqual(escaped([bug, { ...bug }]), [1, 0]);
  assert.deepEqual(escaped([bug, { ...bug, body: "" }]), [null, 0]);
  assert.deepEqual(escaped([bug, { ...bug, number: 21 }]), [2, 0]);
});

test("contradictory bug comment IDs are not competing links sorted by page order", () => {
  const other = { ...note, issue: bug.number, body: "Brought in by: #99" };
  const linked = { ...other, body: bug.body };
  assert.deepEqual(escaped([bug], [linked, other]), [null, 0]);
  assert.deepEqual(escaped([bug], [other, linked]), [null, 0]);
  assert.deepEqual(escaped([bug], [linked, { ...linked }]), [1, 0]);
});

const first = "Haiku at high.\nFixes #3";
function builder(descriptions, tests = 1, files = ["scripts/a.mjs"]) {
  const bodies = new Map();
  const took = priced(readings(descriptions.map(body => [number, repo, body]), repo, number), undefined, bodies);
  return builderRow(merged[0], { ...read(), bodies, took }, null, () => ({ tests, all: 10 }), () => plain(files, []));
}

test("path exclusions apply before using an eligible bug fix or test rework", () => {
  assert.equal(builder([first]).group, "Haiku at high");
  assert.equal(builder([first], 1, ["scripts/a.mjs", "floor/security.md"]), null);
  assert.equal(builder(["Haiku at high."], 9, ["tests/a.mjs", ".github/workflows/check.yml"]), null);
});

for (const [kind, arm] of Object.entries({ ...ARMS, ...REVIEWER_ARM })) {
  const quality = kind === "reviews" ? ["missed", "rounds", "bugs"] : ["blocking", "findings", "rounds", "bugs"];
  const rows = arm.flatMap((group, s) => Array.from({ length: 24 }, (_, i) => ({ group, kind, number: 10 + 24 * s + i,
      blocking: s, missed: s, findings: 3 * s, rounds: 1 + s, bugs: s, corrections: s, dollars: 1 + s, counterpart: 1 })));
  const proof = new Map(rows.map(p => [p.number, { complete: true, disjoint: true, additionalDollars: 0 }]));
  const report = ps => armsPrint("Trial", ps, { [kind]: arm }, [], quality, quality[0], proof);
  test(`${kind} retains confirmed stops and gains`, () => {
    assert.match(report(rows), /Done: moves/u);
    assert.match(report(rows.map((p, i) => ({ ...p, [quality[0]]: Number(i < 24) }))), /Stops early/u);
  });
  test(`${kind} holds at the boundary in both directions`, () => {
    const boundary = [3, 2, 2, 1, ...Array(20).fill(0)];
    for (const side of arm) for (const values of [boundary, boundary.toReversed()]) {
      assert.match(report(rows.map((p, i) => ({ ...p, [quality[0]]: p.group === side ? values[i % 24] : 0 }))), /Inconclusive:/u);
    }
  });
  if (kind !== "reviews") {
    test(`${kind} checks missing and disputed descriptions even on test-heavy changes`, () => {
      for (const descriptions of [[], [first, first + "\nAnother line."]]) for (const tests of [1, 9]) {
        assert.match(report([...rows, builder(descriptions, tests)]), /Inconclusive: unverified/u);
      }
    });
  }
}
