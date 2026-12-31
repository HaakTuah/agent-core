// Existing PR records can describe requests and review activity (#534). They carry no turn telemetry.
import assert from "node:assert/strict";
import { report } from "../scripts/outcomes-read.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { attemptLines, correctionEvidence, descriptionRequestGroups, descriptionRequests, requestedOf, reviewWork } from "../scripts/usage-attempts.mjs";

const request = "Requested `gpt-test-1` at high.";
const builderRequest = `Codex builder. ${request}`;
const multiRequest = [
  "Builder: Codex, requested gpt-test-1 at high. Guidance by sample-writer.",
  "Builder: Codex, requested Astra at high. Implementation by sample-helper.",
  "Builder: Codex, requested Astra at high. Implementation by sample-helper.",
  "Helper: Codex, requested Sol at medium.",
  "Helper: Claude Code, requested Sonnet at high.",
].join("\n");
assert.equal(requestedOf(`Part of #10. Codex builder. ${request} Effective model, effort and usage unknown.`), "gpt-test-1 at high");
assert.equal(requestedOf(`<!-- template -->\r\n${builderRequest}\r\n\r\nChanges here.`), "gpt-test-1 at high");
assert.equal(requestedOf("Codex builder. Requested Sol at medium."), "Sol at medium");
assert.equal(requestedOf("Built by Codex. Requested Sol at medium."), "Sol at medium");
assert.equal(requestedOf("Codex builder `helper-1` requested Nova.3 at high. Effective model and effort unknown."), "Nova.3 at high");
assert.equal(requestedOf("Part of #10 and #11 point 13. Codex builder `helper-1` requested Nova.3 at high."), "Nova.3 at high");
assert.equal(requestedOf("From a builder session, on #10 (Codex, requested Nova.3 at high, effective model and effort unknown)."), "Nova.3 at high");
assert.equal(requestedOf("Builder: Codex, requested Nova.3 at high, effective model and effort unknown."), "Nova.3 at high");
assert.equal(requestedOf("Reviewer: Codex, requested gpt-test-1 at medium. Effective model, effort and usage unknown.", true), "gpt-test-1 at medium");
assert.equal(requestedOf("Reviewer: Claude Code, requested `future_model-2` at medium.", true), "future_model-2 at medium");
for (const body of [null, 42, {}, "", request, "I would use gpt-test-1 at high.", "Effective model gpt-test-1 at high.",
  "Review only. Requested Sol at medium.", "Using Codex. Requested Sol at medium.", "Codex helper. Requested Sol at medium.",
  "Reviewer: Sonnet at high.", `> ${builderRequest}`, `    ${builderRequest}`, `<!-- ${builderRequest} -->`, `\`\`\`\n${builderRequest}\n\`\`\``,
  `Codex builder. Req<!-- hidden -->uested \`gpt-test-1\` at high.`, `Details\n\n${builderRequest}`, `${builderRequest} Requested gpt-test-2 at low.`,
  "Codex builder. Requested /tmp/gpt-test-1 at high.", "Codex builder. Requested gpt-test-1 at 9007199254740992.", `${builderRequest}${" ".repeat(65_536)}`,
  "Codex builder. Requested support at high.", "Example: `Line one. Codex builder. Requested Nova.3 at medium. Line two.`",
  `${builderRequest} Requested unknown-model at low.`, `${builderRequest} Requested unknown/model at low.`, `${builderRequest} Requested unknown-model at weird.`,
  "Codex builder `one` requested Sol at medium.\nCodex builder `two` requested Sol at medium.",
  "Codex builder `one` requested Sol at medium. Codex builder `two` requested Sol at medium.",
  "Builder: Codex. Requested Sol at medium. Builder: Claude. Requested Sol at medium.",
  "Builder: Codex, requested Sol at medium.\n\nDetails.\n\nBuilder: Codex, requested Astra at high.",
]) {
  assert.equal(requestedOf(body), null);
}
assert.equal(requestedOf("> Reviewer: Codex requested gpt-test-1 at high.", true), null);
assert.equal(requestedOf("Reviewer: Codex requested Astra at high. Requested Sol at low.", true), null);
assert.equal(requestedOf("Reviewer: Codex requested Astra at high."), null);
assert.deepEqual(descriptionRequests(`${builderRequest} Helper: Codex, requested Sol at medium.`), { requested: "gpt-test-1 at high", helperRequested: "Sol at medium" });
assert.deepEqual(descriptionRequests("Codex helper. Requested Sol at medium."), { requested: null, helperRequested: "Sol at medium" });
assert.equal(descriptionRequests("Helper: Codex requested Sol at medium. Helper: Claude requested Sol at medium.").helperRequested, null);
assert.equal(descriptionRequests("Helper: Codex, requested Sol at medium.\n\nHelper: Claude, requested Opus at high.").helperRequested, null);
assert.equal(requestedOf(`${builderRequest}\n\n> Builder: Codex, requested Astra at high.\n\n\`\`\`\nBuilder: Codex, requested Astra at high.\n\`\`\``), "gpt-test-1 at high");
assert.equal(requestedOf(`${builderRequest}\n\nRequested Astra at high.`), "gpt-test-1 at high");
assert.deepEqual(descriptionRequests(multiRequest), { requested: null, helperRequested: null });
assert.deepEqual(descriptionRequestGroups(`<!-- template -->\r\n${multiRequest.replaceAll("\n", "\r\n")}`), {
  builder: ["gpt-test-1 at high", "Astra at high"], helper: ["Sol at medium", "Sonnet at high"],
});
assert.deepEqual(descriptionRequestGroups(`${builderRequest} Helper: Codex, requested Sol at medium.`), {
  builder: ["gpt-test-1 at high"], helper: ["Sol at medium"],
});
const sol = "Builder: Codex, requested Sol at medium.";
const astra = "Builder: Codex, requested Astra at high.";
const sonnet = "Helper: Claude Code, requested `Sonnet` at high.";
const repeated = [sol, sol, sonnet, sonnet].join("\n");
assert.deepEqual(descriptionRequestGroups(repeated), { builder: ["Sol at medium"], helper: ["Sonnet at high"] });
assert.deepEqual(descriptionRequests(repeated), { requested: null, helperRequested: null });
assert.deepEqual(descriptionRequestGroups(`Example: \`literal\`. ${sol} ${sonnet} Example: \`\`x\`y\`\`.`), {
  builder: ["Sol at medium"], helper: ["Sonnet at high"],
});
for (const body of [null, { body: multiRequest }, `${multiRequest}${" ".repeat(65_536)}`,
  "Writers: sample-writer sample-helper\nRequested settings were Sol at medium and Astra at high.",
  `${sol} ${astra}`, `${sol}\n\n${astra}`, `${sol}\n${astra}\n\nBuilder: Codex, requested Opus at high.`,
  `${sol}\n${astra} Requested Opus at high.`, `${sol}\n${astra}\nBuilder: Codex, requested /tmp/gpt at high.`,
  `${sol}\n${astra}\nBuilder: Codex, requested Opus at 9007199254740992.`,
  `> ${sol}\n> ${astra}`, `> An example:\n${sol}\n${astra}`, `\`\`\`\n${sol}\n${astra}\n\`\`\``,
  `${sol} Example: \`\n${astra}\n\``, `${sol} Example: \`\`\n${sonnet}\n\`\``,
  `${sol} See [docs](https://example.test/\`) and an example: \`\n${astra}\n\``,
  "``x`. Builder: requested Sol at high. ``", "``x`. Helper: requested Sonnet at high. ``",
  `<!--\n${sol}\n${astra}\n-->`, `Example declarations:\n${sol}\n${astra}`]) {
  assert.deepEqual(descriptionRequestGroups(body), { builder: [], helper: [] });
}
assert.deepEqual(descriptionRequestGroups(`${sol}\n${astra}\n\n> Builder: Codex, requested Opus at high.`), {
  builder: ["Sol at medium", "Astra at high"], helper: [],
});

const date = day => `2026-10-${String(day).padStart(2, "0")}T00:00:00Z`;
const [first, updated, last, base, newBase, lost] = ["a", "b", "c", "d", "e", "f"].map(c => c.repeat(40));
const owner = "o", post = (id, day, body, login = owner) => ({ id, created_at: date(day), updated_at: date(day), user: { login }, body });
const review = (head, against, alias, finding = "No blocking finding.") => [
  `Code review: ${head}`, `Base: ${against}`, `Reader: ${alias}`, "Writers: builder", "Effects: none", "Reason: Read change.",
  "Checks: Ran checks.", "Reviewer: Codex requested gpt-test-2 at low.", finding, "No other finding.",
].join("\n");
const firstPost = post(1, 2, review(first, base, "primary", "Blocking findings: 1."));
const sameRevision = post(2, 3, review(first, base, "primary"));
const comments = [post(5, 6, review(updated, newBase, "primary")), firstPost, { ...firstPost }, sameRevision,
  post(3, 4, review(first, newBase, "primary")), post(4, 5, review(first, newBase, "challenge")),
  post(6, 7, review(last, newBase, "primary")), post(7, 8, review(lost, newBase, "primary")),
  post(8, 9, `Security review: ${first}\nNo finding.`), post(9, 10, `Code review: ${first}\nLegacy count unknown.`),
  { ...post(10, 10, review(last, base, "edited")), updated_at: date(11) }, post(11, 12, review(last, base, "late")),
  post(12, 2, review(last, base, "outside"), "outsider"), post(13, 5, review(first, base, "conflict")),
  post(13, 5, "Edited page version"), post(0, 5, review(last, base, "bad-id"))];
const commits = [
  { sha: first, at: date(1), parents: [{ sha: base }] },
  { sha: updated, at: date(5), parents: [{ sha: first }, { sha: newBase }] },
  { sha: last, at: date(6), parents: [{ sha: updated }] },
];
const commitRows = rows => rows.map(c => c && ({ ...c, commit: { committer: { date: c.at } } }));
const work = reviewWork(comments, owner, Date.parse(date(12)), commits);
assert.deepEqual(work, { posts: 9, unread: 3, unaliased: 2, aliases: 2, repeated: 1, base: 2, changed: 1, unresolved: 1,
  requests: Array(7).fill("gpt-test-2 at low"), blockers: 1, other: 0, unknownFindings: 1 });
const missing = reviewWork(comments, owner, Date.parse(date(12)));
assert.deepEqual([missing.base, missing.changed, missing.unresolved], [1, 0, 3]);
assert.equal(reviewWork(comments, owner, Date.parse(date(12)), [...commits, commits[0]]).unresolved, 3);
assert.equal(reviewWork(comments, owner, Date.parse(date(12)), [...commits, { sha: lost, parents: [false] }]).unresolved, 3);
const capped = [...commits, ...Array.from({ length: 247 }, (_, i) => ({ sha: i.toString(16).padStart(40, "0"), parents: [] }))];
assert.equal(reviewWork(comments, owner, Date.parse(date(12)), capped).unresolved, 3);
const twoPosts = [post(1, 2, review(first, newBase, "primary")), post(2, 6, review(updated, newBase, "primary"))];
const baseMerge = reviewWork(twoPosts, owner, Date.parse(date(12)), commits);
assert.deepEqual([baseMerge.aliases, baseMerge.base, baseMerge.changed, baseMerge.unresolved], [1, 1, 0, 0]);
assert.equal(reviewWork(twoPosts, owner, Date.parse(date(12)), commits.slice(1)).base, 1);
const wrongBase = [twoPosts[0], post(2, 6, review(updated, base, "primary"))];
assert.equal(reviewWork(wrongBase, owner, Date.parse(date(12)), commits.slice(1)).unresolved, 1);
const featureMerge = reviewWork(twoPosts, owner, Date.parse(date(12)), [...commits, { sha: newBase, at: date(4), parents: [{ sha: first }] }]);
assert.deepEqual([featureMerge.aliases, featureMerge.base, featureMerge.changed, featureMerge.unresolved], [1, 0, 1, 0]);

// The monthly report reads declarations, history and corrections through its existing routes.
const routes = [];
const merged = { created_at: date(1), updated_at: date(20), merged_at: date(12), user: { login: owner } };
const pull = (number, body, full_name = "o/r") => ({ ...merged, number, body, head: { repo: { full_name } } });
const correction = (number, day, pr) => ({ number, created_at: date(day), user: { login: owner },
  labels: ["correction"], comments: 0, body: `Correction: misread\nBrought in by: #${pr}` });
const sameIssue = correction(4, 13, 1), disputedIssue = correction(7, 13, 1);
const note = { id: 40, issue: 4, login: owner, at: date(14), body: "Correction: looks wrong" };
const distinct = correction(8, 13, 1);
assert.deepEqual(correctionEvidence([sameIssue, { ...sameIssue }, distinct], [note, { ...note }], owner), {
  records: [{ at: date(13), pull: 1, kind: "misread" }, { at: date(14), pull: 1, kind: "looks wrong" }, { at: date(13), pull: 1, kind: "misread" }], invalidOrConflicting: 0,
});
assert.deepEqual(correctionEvidence([sameIssue], [note, { ...note, body: "Correction: rule missing" }], owner), { records: [], invalidOrConflicting: 1 });
assert.deepEqual(correctionEvidence([sameIssue], [{ ...note, id: null }], owner), { records: [], invalidOrConflicting: 1 });
const timedFailure = { head_sha: updated, conclusion: "failure", completed_at: "2026-10-05T12:00:00Z" };
let checkReply = { total_count: 1, check_runs: [timedFailure] };
const gh = route => {
  routes.push(route);
  if (route.includes("/pulls?state=all")) return JSON.stringify([
    pull(1, multiRequest), pull(2, builderRequest, "foreign/r"),
    pull(3, builderRequest), pull(3, "Codex builder. Requested gpt-test-2 at medium."),
  ]);
  if (route.includes("/issues?state=all")) return JSON.stringify(route.endsWith("&page=1") ? [sameIssue, disputedIssue,
    correction(5, 10, 1), correction(6, 15, 15), ...Array.from({ length: 96 }, (_, i) => ({ number: 100 + i, labels: [] })),
  ] : [{ ...sameIssue }, correction(7, 13, 3)]);
  if (route.includes("/issues/1/comments")) return JSON.stringify(comments);
  if (route.includes("/pulls/1/commits")) return JSON.stringify(commitRows(commits));
  if (/\/pulls\/[23]\/commits/u.test(route)) return JSON.stringify(commitRows(commits.slice(0, 1)));
  if (route.includes("/check-runs?")) return JSON.stringify(checkReply);
  return "[]";
};
const project = {
  repo: "o/r", month: "2026-10", manifest: "| *owner's account* | `o` |\n", root: scratchDir("usage-attempts-"), gh,
};
const monthlyReport = () => report(project).join("\n");
const monthly = monthlyReport();
assert.match(monthly, /the code's size: not read \(the shape check is not taken here\)/u);
assert.match(monthly, /Builder request declarations — 2 across 1 of 3 merged descriptions — Astra at high \(1\), other model at high \(1\)/u);
assert.match(monthly, /Helper request declarations — 2 across 1 of 3 merged descriptions — Sol at medium \(1\), Sonnet at high \(1\)/u);
assert.match(monthly, /In 3 of 3 merges sampled, 9 original review posts read and 3 unread/u);
assert.match(monthly, /2 on a changed base or base merge, 1 on a changed work head, 1 with a head change/u);
assert.match(monthly, /Linked post-merge correction records through the period — 1\. Correction threads with invalid IDs or conflicting versions among the records read — 1\./u);
assert.match(monthly, /Sampled commits after ready — 0 associated with a finding, 1 after a recorded check failure, 1 multi-parent commits\. Preceding check lookups with unknown results — 0\./u);
assert.match(monthly, /Effective model and effort, total worker and retry counts, and usage remain unknown here/u);
assert.doesNotMatch(monthly, /gpt-test-[12]|sample-(?:writer|helper)/u);
assert.equal(routes.length, 16);
checkReply = { total_count: 1, check_runs: [{ ...timedFailure, completed_at: date(7) }] };
const late = monthlyReport();
assert.match(late, /0 after a recorded check failure, 1 multi-parent commits\. Preceding check lookups with unknown results — 0\./u);
assert.match(late, /commits after a pull request was ready, by association: .*a failed check 1/u);
for (const check of [{ completed_at: null }, { completed_at: date(6) }, { head_sha: first }]) {
  checkReply = { total_count: 1, check_runs: [{ ...timedFailure, ...check }] };
  const unknown = monthlyReport();
  assert.match(unknown, /0 after a recorded check failure, 1 multi-parent commits\. Preceding check lookups with unknown results — 1\./u);
}
checkReply = { total_count: 2, check_runs: [{ conclusion: "success" }] };
const incomplete = monthlyReport();
assert.match(incomplete, /0 after a recorded check failure, 1 multi-parent commits\. Preceding check lookups with unknown results — 1\./u);
checkReply = { total_count: 0, check_runs: [] };
const noChecks = monthlyReport();
assert.match(noChecks, /0 after a recorded check failure, 1 multi-parent commits\. Preceding check lookups with unknown results — 0\./u);
assert.equal(routes.length, 7 * 16);

// Keep competing requests distinct without exposing a private model or inferring actual settings.
const requestGroups = descriptionRequestGroups([
  "Builder: Antigravity, requested gemini-4-neon-xhigh at xhigh.",
  "Builder: Antigravity, requested gemini-4-carbon-high at high.",
  "Builder: Codex, requested gpt-6.3-astra at ultra.",
  "Helper: Antigravity, requested gemini-4-hydrogen at medium.",
  "Helper: Antigravity, requested gemini-4-neon-internal at high.",
  "Helper: Codex, requested gpt-6.3-astra at persistent.",
].join("\n"));
const comparison = attemptLines({ merged: [{ number: 1, when: date(12), requestGroups }],
  sample: [], correctionEvidence: { records: [], invalidOrConflicting: 0 } },
{ from: Date.parse(date(1)), to: Date.parse(date(20)) }).join("\n");
for (const declaration of ["gemini-4-neon-xhigh at xhigh", "gemini-4-carbon-high at high",
  "gemini-4-hydrogen at medium", "other model at high", "gpt-6.3-astra at persistent", "gpt-6.3-astra at ultra"])
  assert.ok(comparison.includes(declaration + " (1)"), declaration);
assert.doesNotMatch(comparison, /internal/u);

// Repeated rows may differ in metadata.
const older = Array.from({ length: 98 }, (_, i) => ({ sha: i.toString(16).padStart(40, "0"), at: date(1), parents: [] }));
const pageOne = [...older, ...commits.slice(0, 2)];
function commitReport(pages, other = null) {
  const asked = [];
  const lines = report({ ...project, gh: route => {
    asked.push(route);
    if (route.includes("/pulls?state=all")) return JSON.stringify([pull(1, builderRequest), ...(other ? [pull(2, "")] : [])]);
    if (route.includes("/issues/1/comments")) return JSON.stringify(comments);
    if (/\/pulls\/[12]\/commits\?/u.test(route)) {
      const page = Number(route.split("&page=")[1]);
      const rows = (route.includes("/pulls/1/") ? pages : other)[page - 1] ?? [];
      return JSON.stringify(Array.isArray(rows) ? commitRows(rows) : rows);
    }
    if (route.includes("/check-runs?")) return JSON.stringify({ total_count: 1, check_runs: [timedFailure] });
    return "[]";
  } });
  return { text: lines.join("\n"), checks: asked.filter(r => r.includes("/check-runs?")), calls: asked.length };
}
const unique = commitReport([pageOne, [commits[2]]]);
const repeatedCommits = commitReport([pageOne, [{ ...commits[1], url: "other", parents: commits[1].parents.map(p => ({ ...p, url: "other" })) }, commits[2], commits[2]]]);
assert.match(unique.text, /2 on a changed base or base merge, 1 on a changed work head, 1 with a head change/u);
assert.match(unique.text, /1 after a recorded check failure, 1 multi-parent commits/u);
assert.deepEqual(repeatedCommits, unique);
assert.deepEqual(unique.checks, [`repos/o/r/commits/${updated}/check-runs?per_page=100`]);

const olderAgain = older.map((c, i) => ({ ...c, sha: (i + 100).toString(16).padStart(40, "0") }));
for (const pages of [
  [[]],
  [pageOne, [{ ...commits[1], parents: commits[1].parents.slice(0, 1) }, commits[2]]],
  [pageOne, [{ ...commits[1], parents: [...commits[1].parents].reverse() }, commits[2]]],
  [pageOne, [{ ...commits[1], at: date(6) }, commits[2]]],
  [pageOne, [null, commits[2]]],
  ...[{ at: null }, { sha: "aaa" }, { parents: [{}] }].map(fields => [pageOne, [{ ...commits[2], ...fields }]]),
  [pageOne, { message: "No list" }],
  [pageOne, [...olderAgain, commits[0], commits[1]], [...older.slice(0, 49), commits[2]]],
]) {
  const unread = commitReport(pages);
  assert.match(unread.text, /commits after a pull request was ready, by association: none read .*1 of 1 pull requests with unread commit sequences/u);
  assert.match(unread.text, /open hours with no event for over an hour: none read/u);
  assert.match(unread.text, /Sampled commits after ready — none read\. Commit sequences unread — 1 of 1 sampled pull requests/u);
  assert.match(unread.text, /In 1 of 1 merges sampled, 9 original review posts read/u);
  assert.match(unread.text, /1 on a changed base or base merge, 0 on a changed work head, 3 with a head change/u);
  assert.deepEqual(unread.checks, []);
}
const mixed = commitReport([pageOne, [null]], [commits]);
assert.match(mixed.text, /a failed check 1.*1 bringing the branch up to date \(1 of 2 pull requests with unread commit sequences\)/u);
assert.match(mixed.text, /1 after a recorded check failure, 1 multi-parent commits.*Commit sequences unread — 1 of 2 sampled pull requests/u);
assert.deepEqual(mixed.checks, unique.checks);
const twoReadable = commitReport([pageOne, [commits[2]]], [commits]);
assert.match(twoReadable.text, /2 after a recorded check failure, 2 multi-parent commits/u);
assert.deepEqual(twoReadable.checks, [...unique.checks, ...unique.checks]);

const correctionRoutes = [];
const noteLinkReport = calls => report({ ...project, budget: { calls, ms: 60_000 }, gh: route => {
  correctionRoutes.push(route);
  if (route.includes("/pulls?state=all")) return JSON.stringify([pull(1, builderRequest)]);
  if (route.includes("/issues?state=all")) return JSON.stringify([{ ...sameIssue, comments: 1, body: "Correction: misread" }]);
  if (route.includes("/issues/4/comments")) return JSON.stringify([{ id: 40, created_at: date(14), user: { login: owner }, body: "Brought in by: #1" }]);
  throw new Error("Unexpected fixture route");
} }).join("\n");
const cutNotes = noteLinkReport(2);
assert.match(cutNotes, /the notes of 0 of 1 issues labelled correction, so their counts may be low/u);
assert.match(cutNotes, /Linked post-merge correction records through the period — 0\. Correction threads with invalid IDs or conflicting versions among the records read — 0\./u);
assert.equal(correctionRoutes.length, 2);
const readNotes = noteLinkReport(3);
assert.match(readNotes, /Linked post-merge correction records through the period — 1\. Correction threads with invalid IDs or conflicting versions among the records read — 0\./u);
assert.doesNotMatch(readNotes, /notes of .* issues labelled correction/u);
assert.equal(correctionRoutes.length, 5);
console.log("ok   PR assignment and review evidence stays within the monthly report's existing reads");
