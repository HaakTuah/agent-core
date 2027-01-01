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

function read(posts = [post(1)], inline = [], issues = [], filings = []) {
  const listing = (route, jq, keep) => {
    if (route.includes("labels=correction")) return issues.map(keep).filter(Boolean);
    if (route.includes("issues/comments")) return posts.map(keep).filter(Boolean);
    return inline.map(row => keep(/\bid\b/u.test(jq) ? row : { ...row, id: undefined })).filter(Boolean);
  };
  const threads = reviewThreads(repo, merged, filings, owner, true, listing);
  return { ...threads, merged, owner, of: m => givenOf(m, threads.issueComments, threads.inline, owner, null),
    inBase: (_, parents) => parents.every(p => p === start),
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

function observedRounds(posts, commits, inBase = read().inBase) {
  return measuresOf(merged[0], { ...read(posts), inBase, commitsOf: () => commits,
    heads: new Map([[number, commits.at(-1).sha]]) }).rounds;
}

// The local history lists the committer time, SHA and full ordered parent list.
const merge = "e".repeat(40);
const graph = [`${later} ${merge} ${start} ${next}`, `${when} ${next} ${head}`, `${at} ${head} ${start}`];
function fromHistory(rows, date = when) {
  const request = { ...post(1), body: "@codex review", at: "2026-11-10T09:30:00Z" };
  const commits = [commit(head, start), { ...commit(next, head), at: date }];
  return measuresOf({ number, sha: merge, when: later }, { ...read([request, post(2, next)]),
    commitsOf: () => commits, heads: new Map([[number, next]]), inBase: () => rows.join("\n") + "\n" }).rounds;
}

test("matching local edges establish a round but a missing or different branch edge cannot", () => {
  assert.equal(fromHistory(graph), 2);
  assert.equal(fromHistory(graph.slice(0, 2)), null);
  assert.equal(fromHistory([graph[0], `${when} ${next} ${start}`, graph[2]]), null);
  assert.equal(fromHistory([graph[0], graph[1], graph[1]]), null);
  assert.equal(fromHistory([`${later} ${merge} ${start}`]), 2);
});

test("a request between two commits uses the local committer times of an ordinary merge", () => {
  assert.equal(fromHistory(graph, "2026-11-10T12:00:00+02:00"), 2);
  assert.equal(fromHistory(graph, "2026-11-10T09:20:00Z"), 2);
  assert.equal(fromHistory([graph[0], `bad ${next} ${head}`, graph[2]]), null);
});

test("a connected, reviewed history is measurable right up to the host cap", () => {
  const chain = [commit(head, start)];
  for (let i = 1; i < 250; i++) chain.push(commit(i.toString(16).padStart(40, "0"), chain.at(-1).sha));
  assert.equal(observedRounds([post(1)], chain.slice(0, 249)), 1);
  assert.equal(observedRounds([post(1)], chain), null);
});

test("a PR branch omitted from a merge cannot be inferred to be an update from main", () => {
  const side = "d".repeat(40), joined = { ...commit(next, head), parents: [{ sha: head }, { sha: side }] };
  const reviews = [post(1), post(2, next)], partial = [commit(head, start), joined];
  assert.equal(observedRounds(reviews, [partial[0], commit(side, start), joined]), 2);
  assert.equal(observedRounds(reviews, partial, (_, parents) => parents.every(p => [start, side].includes(p))), 1);
  assert.equal(observedRounds(reviews, partial), null);
});

test("a repeated parent is not evidence of a second branch", () => {
  const commits = [commit(head, start), { ...commit(next, head), parents: [{ sha: head }, { sha: head }] }];
  assert.equal(observedRounds([post(1), post(2, next)], commits), null);
});

test("missing or unproved first parents leave rounds unknown", () => {
  assert.equal(observedRounds([post(1, next)], [commit(next, head)]), null);
  assert.equal(observedRounds([post(1)], [commit(head, start)], () => null), null);
});

for (const kind of ["code_review", "security_review"]) {
  test(`a completed ${kind} needs its own placement beside a posted review`, () => {
    const rounds = commit_sha => {
      const state = { security_review: null, [kind]: { status: "completed", has_any_findings: false, commit_sha } };
      const body = `<!-- codex-pull-request-review-summary -->
<!-- codex-review-state:v1 ${JSON.stringify(state)} -->
`;
      const summary = { id: 2, issue: number, user: find.user, at, body };
      return observedRounds([post(1), summary], [commit(head, start), commit(next, head)]);
    };
    assert.equal(rounds(head), 1);
    assert.equal(rounds(next), 2);
    assert.equal(rounds(start), null);
    assert.equal(rounds(undefined), null);
    assert.equal(rounds(null), null);
  });
}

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

for (const channel of ["issue", "inline"]) for (const reversed of [true, false]) {
  test(`a disputed ${channel} ID is withheld even off the merged list, reversed=${reversed}`, () => {
    const copies = channel === "issue" ? [post(2), { ...post(2), issue: 40, login: "outside" }]
      : [find, { ...find, pull: 40 }];
    if (reversed) copies.reverse();
    const evidence = channel === "issue" ? read([post(1), ...copies]) : read([post(1)], copies);
    assert.equal(measuresOf(merged[0], evidence).blocking, null);
    assert.equal(reviewerRow(merged[0], evidence, null, () => true).group, null);
  });
}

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

const after = "2026-11-12T09:00:00Z";
const linked = { ...note, body: correction.body, at: after };
const opposing = { ...linked, id: 52, body: "Brought in by: #8", at: "2026-11-12T10:00:00+01:00" };
const fallback = { ...correction, body: null, created_at: "2026-11-11T10:00:00Z", comments: 2 };
function linkedCounts(rows, issue = fallback) {
  const result = counts([{ ...issue, comments: rows.length }], rows);
  return merged.map(m => result?.get(m.number) ?? null);
}

for (const rows of [[linked, opposing], [opposing, linked]]) {
  test(`a tied correction fallback cannot depend on which link came first, ID ${rows[0].id}`, () => {
    assert.deepEqual(linkedCounts(rows, correction), [1, 0]);
    assert.deepEqual(linkedCounts(rows, { ...fallback, user: { login: "other" } }), [0, 0]);
    assert.deepEqual(linkedCounts(rows), [null, null]);
  });
}

test("correction replies can agree or resolve an earlier dispute even when pages run backwards", () => {
  assert.deepEqual(linkedCounts([linked, { ...opposing, body: linked.body }]), [1, 0]);
  const resolution = { ...linked, id: 53, at: "2026-11-12T09:00:01Z" };
  assert.deepEqual(linkedCounts([resolution, linked, opposing]), [1, 0]);
});

test("only inherited links depend on a readable, unambiguous latest reply", () => {
  const other = { ...fallback, user: { login: "other" } };
  const declared = [linked, opposing].map(c => ({ ...c, body: note.body + "\n" + c.body }));
  assert.deepEqual(linkedCounts(declared, other), [1, 1]);
  assert.deepEqual(linkedCounts([linked, { ...opposing, at: null }]), [null, null]);
  assert.deepEqual(linkedCounts([...declared, { ...note, id: 53, at: after }], other), [null, null]);
});

const undated = { ...linked, id: 53, at: null };
for (const reversed of [true, false]) {
  test(`the newest possible correction links can agree without a reply date, reversed=${reversed}`, () => {
    const readLinks = (rows, issue) => linkedCounts(reversed ? rows.toReversed() : rows, issue);
    assert.deepEqual(readLinks([undated, opposing]), [null, null]);
    assert.deepEqual(readLinks([undated, opposing], correction), [1, 0]);
    assert.deepEqual(readLinks([undated, linked, opposing]), [null, null]);
    assert.deepEqual(readLinks([undated, linked]), [1, 0]);
    assert.deepEqual(readLinks([undated, { ...linked, at: "bad" }]), [1, 0]);
    assert.deepEqual(readLinks([undated, { ...opposing, at: null }]), [null, null]);
  });

  test(`only links still capable of being newest must agree, reversed=${reversed}`, () => {
    const resolved = { ...linked, id: 54, at: "2026-11-12T09:00:01Z" };
    const rows = [undated, opposing, resolved, linked];
    assert.deepEqual(linkedCounts(reversed ? rows.toReversed() : rows), [1, 0]);
  });
}

test("an agreed link cannot date a filing or a separate correction", () => {
  assert.deepEqual(linkedCounts([undated], { ...fallback, created_at: null }), [null, 0]);
  assert.deepEqual(linkedCounts([{ ...undated, body: note.body + "\n" + linked.body }]), [null, 0]);
  const declared = { ...note, at: after };
  assert.deepEqual(linkedCounts([declared, undated], { ...fallback, user: { login: "other" } }), [1, 0]);
});

test("a note cannot belong to two threads", () => {
  const issues = [correction, { ...correction, number: 31 }];
  assert.equal(counts(issues, [note, { ...note, issue: 31 }]), null);
  assert.equal(counts(issues, [note, { ...note, issue: 31, id: 52 }]).get(number), 4);
});

const bug = { number: 20, comments: 0, at: later, login: owner, body: "Brought in by: #7" };
const escaped = (issues, comments = []) => {
  const tied = bugs(issues, comments, new Map(merged.map(m => [m.number, m])), owner, true).byPull;
  return merged.map(m => measuresOf(m, { ...read(), tied }).bugs);
};
test("a missing bug filer is unknown even when a comment is also missing", () => {
  for (const login of [undefined, null, "", "not a login", 1]) {
    for (const comments of [0, 1]) {
      assert.deepEqual(escaped([{ ...bug, login, comments }]), [null, 0]);
    }
  }
  assert.deepEqual(escaped([{ ...bug, login: "other", comments: 1 }]), [0, 0]);
});

const both = { ...bug, number: correction.number, at: after };
function shared(filing, change = {}) {
  const issue = { ...correction, created_at: after, comments: 0, labels: ["bug", "correction"], ...change };
  const data = read([], [], [issue], [filing]), corrections = correctionCounts(data);
  const pulls = new Map(merged.map(m => [m.number, m]));
  const tied = bugs([filing], data.issueComments, pulls, owner, true, data.coverage).byPull;
  return merged.map(m => [tied.get(m.number), corrections?.get(m.number) ?? null]);
}

test("bug and correction listings may express the same owner and filing time differently", () => {
  assert.deepEqual(shared(both, { user: { login: "Example" }, created_at: opposing.at }), [[1, 1], [0, 0]]);
  assert.deepEqual(shared({ ...both, login: "other" }, { user: { login: "other" } }), [[0, 0], [0, 0]]);
});

for (const change of [{ login: null, comments: 1 }, { login: "other" }, { comments: 1 }, { body: "" }, { at }]) {
  test(`both readings of one filing need consistent ${Object.keys(change).join(" and ")}`, () => {
    assert.deepEqual(shared({ ...both, ...change }), [[null, null], [null, null]]);
  });
}

const dual = { ...both, labels: ["bug", "correction"] };
const projection = { ...correction, comments: 0, created_at: after, labels: ["correction", "bug"] };
const justCorrection = { ...projection, labels: ["correction"] };
const justBug = { ...dual, labels: ["bug"] };
function membership(filings, corrections) {
  const data = read([], [], corrections, filings);
  const pulls = new Map(merged.map(m => [m.number, m]));
  const tied = bugs(filings, data.issueComments, pulls, owner, true, data.coverage).byPull;
  const observed = correctionCounts(data);
  const kind = (tests, suffix = "") => builderRow(merged[0], { ...data, tied, corrections: observed,
    bodies: new Map([[number, "Haiku at high.\nFixes #30" + suffix]]), bugSet: new Set([3, ...filings.map(i => i.number)]) },
    null, () => ({ tests, all: 10 }), () => true)?.kind;
  return { escaped: tied.get(number), corrected: observed?.get(number) ?? null, kind };
}

for (const [name, filings, corrections] of [["dual", [dual], [projection]], ["bug", [justBug], []],
  ["correction", [], [justCorrection]], ["unavailable correction listing", [dual], null]]) {
  test(`retain genuine ${name} evidence without inventing the other label`, () => {
    const { escaped, corrected, kind } = membership(filings, corrections);
    assert.equal(escaped, filings.length);
    assert.equal(corrected, corrections?.length ?? null);
    assert.equal(kind(9), filings.length ? "bug fix" : "tests");
    assert.equal(kind(1), filings.length ? "bug fix" : "scripts");
  });
}

for (const [name, filings, corrections] of [["absent from the bug listing", [], [projection]],
  ["absent from the correction labels", [dual], [justCorrection]]]) {
  test(`a bug ${name} leaves the escape and inferred kind uncertain`, () => {
    const { escaped, corrected, kind } = membership(filings, corrections);
    assert.equal(corrected, 1);
    assert.equal(kind(9, "\nTrial kind: tests"), "tests");
    assert.equal(kind(1, "\nCloses #3"), "bug fix");
    assert.deepEqual([escaped, kind(1), kind(9)], [null, null, null]);
  });
}

test("a disputed correction label leaves an independently established bug intact", () => {
  for (const [filings, corrections] of [[[dual], []], [[justBug], [projection]]]) {
    const { escaped, corrected, kind } = membership(filings, corrections);
    assert.deepEqual([escaped, corrected, kind(1)], [1, null, "bug fix"]);
  }
});

test("a missing dual-labelled bug cannot turn an uncertain comparison into a switch", () => {
  const kind = "bug fix", arm = ARMS[kind];
  const compare = observed => {
    const rows = arm.flatMap((group, side) => Array.from({ length: 20 }, (_, i) => ({ group, kind, number: number + 20 * side + i,
      blocking: side, findings: side, rounds: 1 + side, bugs: side ? Number(i < 4) : i ? 0 : observed.escaped,
      corrections: side ? 1 : i ? 0 : observed.corrected, dollars: 1 + side, counterpart: 1 })));
    const proof = new Map(rows.map(p => [p.number, { complete: true, disjoint: true, additionalDollars: 0 }]));
    return armsPrint("Trial", rows, { [kind]: arm }, [], [], "blocking", proof);
  };
  assert.match(compare(membership([], [justCorrection])), /Done: moves/u);
  assert.match(compare(membership([dual], [projection])), /Inconclusive:/u);
  assert.match(compare(membership([], [projection])), /Inconclusive:/u);
});

test("unlinked bugs affect only earlier merges", () => {
  const unlinked = { ...bug, body: "" };
  assert.deepEqual(escaped([unlinked]), [null, 0]);
  assert.deepEqual(escaped([{ ...unlinked, comments: 1 }], [{ ...note, issue: 20, body: bug.body }]), [1, 0]);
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
  const linked = { ...other, body: bug.body }, one = { ...bug, comments: 1 };
  assert.deepEqual(escaped([one], [linked, other]), [null, 0]);
  assert.deepEqual(escaped([one], [other, linked]), [null, 0]);
  assert.deepEqual(escaped([one], [linked, { ...linked }]), [1, 0]);
});

const reply = { ...note, issue: bug.number, body: bug.body, at: "2026-11-12T09:00:00Z" };
const oneReply = { ...bug, comments: 1, body: "" };
function listedBugs(issues, comments) {
  const data = read(comments, [], [], issues);
  const pulls = new Map(merged.map(m => [m.number, m]));
  const tied = bugs(issues, data.issueComments, pulls, owner, true, data.coverage).byPull;
  return merged.map(m => tied.get(m.number));
}

for (const reversed of [true, false]) {
  test(`a reply cannot supply links to two bugs, reversed=${reversed}`, () => {
    const issues = [oneReply, { ...oneReply, number: 21 }];
    const other = { ...reply, issue: 21 }, rows = reversed ? [other, reply] : [reply, other];
    assert.deepEqual(listedBugs(issues, [reply, { ...other, id: 52 }]), [2, 0]);
    assert.deepEqual(listedBugs(issues, rows), [null, 0]);
    assert.deepEqual(escaped(issues, rows), [null, 0]);
  });

  test(`an ignored copy cannot confirm a bug link, reversed=${reversed}`, () => {
    for (const issue of [bug.number, 40]) {
      const outside = { ...reply, issue, login: "outside" };
      const rows = reversed ? [outside, reply] : [reply, outside];
      assert.deepEqual(listedBugs([oneReply], rows), [null, 0]);
      assert.deepEqual(escaped([oneReply], rows), [null, 0]);
    }
  });

  test(`latest bug links require agreement, reversed=${reversed}`, () => {
    const two = { ...bug, comments: 2 }, other = { ...reply, id: 52, body: "Brought in by: #99" };
    const rows = reversed ? [other, reply] : [reply, other];
    assert.deepEqual(listedBugs([two], [reply, { ...reply, id: 52 }]), [1, 0]);
    assert.deepEqual(listedBugs([{ ...two, comments: 3 }], [...rows, { ...reply, id: 53, at: "2026-11-13T09:00:00Z" }]), [1, 0]);
    assert.deepEqual(listedBugs([two], rows), [null, 0]);
  });
}

test("a full listing counts every author but only owner links, once", () => {
  const linked = { ...bug, comments: 1 }, other = { ...reply, body: "Brought in by: #99" };
  assert.deepEqual(listedBugs([linked], [other]), [0, 0]);
  assert.deepEqual(listedBugs([linked], [{ ...other, login: "outside" }]), [1, 0]);
  assert.deepEqual(listedBugs([linked], [reply, { ...reply }]), [1, 0]);
  assert.deepEqual(listedBugs([linked], []), [null, 0]);
  assert.deepEqual(listedBugs([{ ...linked, comments: 2 }], [reply, { ...reply }]), [null, 0]);
});

test("an invalid total or time cannot settle an attribution", () => {
  for (const comments of [undefined, null, "0", -1, 0.1, 1]) {
    assert.deepEqual(escaped([{ ...bug, comments }]), [null, 0]);
  }
  assert.deepEqual(escaped([oneReply], [{ ...reply, at: null }]), [null, 0]);
});

const first = "Haiku at high.\nFixes #3";
function builder(descriptions, tests = 1, files = ["scripts/a.mjs"]) {
  const bodies = new Map();
  const took = priced(readings(descriptions.map(body => [number, repo, body]), repo, number), undefined, bodies);
  return builderRow(merged[0], { ...read(), bodies, took }, null, () => ({ tests, all: 10 }), (_merge, _power, kind) => plain(files, [], kind));
}

test("path exclusions apply before using an eligible bug fix or test rework", () => {
  assert.equal(builder([first]).group, "Haiku at high");
  assert.equal(builder([first], 1, ["scripts/a.mjs", "floor/security.md"]), null);
  assert.equal(builder(["Haiku at high."], 9, ["tests/a.mjs", ".github/workflows/check.yml"]), null);
});

test("the scripts-only restriction leaves ordinary fixes and test reworks eligible", () => {
  const files = ["scripts/a.mjs", "README.md"];
  assert.equal(builder(["Sonnet at high."], 1, files), null);
  assert.equal(builder([first], 1, files)?.group, "Haiku at high");
  assert.equal(builder(["Haiku at high."], 9, files)?.kind, "tests");
  assert.equal(builder([first], 1, [...files, "SECURITY.md"]), null);
  assert.equal(builder([first], 1, [...files, "tasks/reviews.md"]), null);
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
