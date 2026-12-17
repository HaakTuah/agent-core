// Existing PR records can describe requests and review activity (#534). They carry no turn telemetry.
import assert from "node:assert/strict";
import { report } from "../scripts/outcomes-read.mjs";
import { descriptionRequests, requestedOf, reviewWork } from "../scripts/usage-attempts.mjs";

const request = "Requested `gpt-test-1` at high.";
const builderRequest = `Codex builder. ${request}`;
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
]) {
  assert.equal(requestedOf(body), null);
}
assert.equal(requestedOf("> Reviewer: Codex requested gpt-test-1 at high.", true), null);
assert.equal(requestedOf("Reviewer: Codex requested Astra at high. Requested Sol at low.", true), null);
assert.equal(requestedOf("Reviewer: Codex requested Astra at high."), null);
assert.deepEqual(descriptionRequests(`${builderRequest} Helper: Codex, requested Sol at medium.`), { requested: "gpt-test-1 at high", helperRequested: "Sol at medium" });
assert.deepEqual(descriptionRequests("Codex helper. Requested Sol at medium."), { requested: null, helperRequested: "Sol at medium" });
assert.equal(descriptionRequests("Helper: Codex requested Sol at medium. Helper: Claude requested Sol at medium.").helperRequested, null);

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
let checkReply = { check_runs: [{ conclusion: "failure" }] };
const gh = route => {
  routes.push(route);
  if (route.includes("/pulls?state=all")) return JSON.stringify([
    pull(1, `${builderRequest} Helper: Codex requested Sol at medium.`), pull(2, builderRequest, "foreign/r"),
    pull(3, builderRequest), pull(3, "Codex builder. Requested gpt-test-2 at medium."),
  ]);
  if (route.includes("/issues?state=all")) return JSON.stringify([correction(4, 13, 1), correction(5, 10, 1), correction(6, 15, 15)]);
  if (route.includes("/issues/1/comments")) return JSON.stringify(comments);
  if (route.includes("/pulls/1/commits")) return JSON.stringify(commits.map(c => ({ ...c, commit: { committer: { date: c.at } } })));
  if (route.includes("/check-runs?")) return JSON.stringify(checkReply);
  return "[]";
};
const monthly = report({ repo: "o/r", month: "2026-10", gh }).join("\n");
assert.match(monthly, /Builder requests read from merged descriptions — 1 of 3 — other model at high \(1\)/u);
assert.match(monthly, /Merged descriptions with a single explicit helper request — 1 of 3 — Sol at medium \(1\)/u);
assert.match(monthly, /In 3 of 3 merges sampled, 9 original review posts read and 3 unread/u);
assert.match(monthly, /2 on a changed base or base merge, 1 on a changed work head, 1 with a head change/u);
assert.match(monthly, /Linked post-merge correction records through the period — 1\./u);
assert.match(monthly, /Sampled commits after ready — 0 associated with a finding, 1 after a recorded check failure, 1 multi-parent commits\. Preceding check lookups with unknown results — 0\./u);
assert.match(monthly, /Effective model and effort, total worker and retry counts, and usage remain unknown here/u);
assert.doesNotMatch(monthly, /gpt-test-[12]/u);
assert.equal(routes.length, 15);
checkReply = { total_count: 2, check_runs: [{ conclusion: "success" }] };
const incomplete = report({ repo: "o/r", month: "2026-10", gh }).join("\n");
assert.match(incomplete, /0 after a recorded check failure, 1 multi-parent commits\. Preceding check lookups with unknown results — 1\./u);
assert.equal(routes.length, 30);
checkReply = { total_count: 0, check_runs: [] };
const noChecks = report({ repo: "o/r", month: "2026-10", gh }).join("\n");
assert.match(noChecks, /0 after a recorded check failure, 1 multi-parent commits\. Preceding check lookups with unknown results — 0\./u);
assert.equal(routes.length, 45);
console.log("ok   PR assignment and review evidence stays within the monthly report's existing reads");
