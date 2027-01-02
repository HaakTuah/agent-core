// #3393: retain leads beyond a summary and closing words, without disclosing their text or deciding scope.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import tty from "node:tty";
import { recover, readRecords } from "../scripts/queue-recovery.mjs";
import { mended } from "../scripts/mend.mjs";
import { CURRENT } from "../scripts/done-when.mjs";

const repo = "fixture/example", url = "https://api.github.com/repos/" + repo;
const issue = (number, comments = 0, body = null) => ({
  number, title: "private title", state: "closed", body, comments, url: url + "/issues/" + number,
});
const comment = (n, id, body) => ({
  id, body, url: url + "/issues/comments/" + id, issue_url: url + "/issues/" + n,
});
const sha = n => n.toString(16).padStart(40, "0");
const commit = (n, message, ...parents) => ({
  sha: sha(n), commit: { message }, parents: parents.map(p => ({ sha: sha(p) })), url: url + "/commits/" + sha(n),
});
const args = [repo, "41"];
const run = (rows, queue = "- #41 private line") => recover(args, () => JSON.stringify(rows), () => queue);
const link = "https://github.com/Fixture/Example/issues/20#issuecomment-201";

test("one link each way retrieves earlier discussions even after the queue line was cleared", () => {
  const records = [
    [issue(41, 2), issue(20, 1), issue(80, 2), issue(90, 0, "#80")],
    [comment(41, 410, link), comment(41, 412, CURRENT + "\nDemo only"),
      comment(20, 201, "private agreement"), comment(80, 800, "first part of #41"), comment(80, 801, "changed decision")],
    [{ ...issue(71, 0, "Step 1 of 2 of #41\nHand-off: private"), url: url + "/pulls/71" },
      { ...issue(73, 0, "Fixes #41"), pull_request: { url: url + "/pulls/73" } }],
  ];
  const result = run(records, "- #90");
  assert.equal(result.status, 0);
  assert.match(result.out, /11 records/);
  assert.match(result.out, /No matching issue line/);
  assert.match(result.out, /#41 issue closed.*410.*412.*current text marker/);
  assert.match(result.out, /#20 issue closed.*201/);
  assert.match(result.out, /#80 issue closed.*800.*801/);
  assert.match(result.out, /#71 PR closed.*partial.*hand-off/);
  assert.match(result.out, /#73 PR closed.*closing/);
  assert.match(result.out, /authority.*proof/);
  assert.doesNotMatch(result.out, /private|#90|Demo|agreement|changed decision|not supplied/);
  assert.deepEqual(run(records, "- #90"), result);
});

const pull = (n, head, body = "Part of #41") => ({
  ...issue(n, 0, body), url: url + "/pulls/" + n, head,
});

test("the same PR text and branch can point to different heads, apart from merge and message evidence", () => {
  for (const n of [8, 9]) {
    const change = pull(52, { sha: sha(n), ref: "private-branch", repo: { full_name: repo } });
    const fork = pull(53, { sha: sha(7), repo: { full_name: "private/fork" } });
    const { out } = run([{ ...change, state: "open", merge_commit_sha: sha(6) }, fork, commit(5, "#41")]);
    assert.match(out, /#52 PR open, mention, partial words/);
    assert.ok(out.includes("Supplied PR heads: #52 " + sha(n) + ", #53 " + sha(7)));
    assert.match(out, /source repository.*current head.*merge result.*delivery/);
    assert.ok(out.includes("Commit candidates: " + sha(5) + " mention."));
    assert.ok(!out.includes(sha(6)));
    assert.doesNotMatch(out, /private/);
  }
});

test("a missing or unusable head and an issue's PR summary leave the revision unknown", () => {
  const summary = { ...issue(53, 0, "#41"), pull_request: { url: url + "/pulls/53" }, head: { sha: sha(3) } };
  const missing = run([pull(52), summary]);
  assert.match(missing.out, /Supplied PR heads: #52 unknown, #53 unknown/);
  assert.ok(!missing.out.includes(sha(3)));
  for (const value of [null, [sha(4)], sha(4).slice(1), sha(4) + "0", "private", "Z".repeat(40)])
    assert.deepEqual(run([pull(52, { sha: value }), summary]), missing);
  assert.doesNotMatch(run([issue(41), pull(54, { sha: sha(4) }, "#42")]).out, /PR heads|[0-9a-f]{40}/);
});

test("only displayed pulls contribute heads in display order", () => {
  const rows = Array.from({ length: 20 }, (_, i) => pull(50 + i, { sha: sha(i) }));
  const { out } = run(rows);
  assert.equal(out, run(rows.toReversed()).out);
  assert.ok(out.includes("#68 " + sha(18)));
  assert.ok(!out.includes(sha(19)));
});

const merged = { merged: true, merged_at: "2026-11-04T12:30:00Z", merge_commit_sha: sha(30) };
const unmerged = { merged: false, merged_at: null, merge_commit_sha: null };

test("a closed pull can report a merge or an unmerged proposal with a preview revision", () => {
  const { out } = run([{ ...pull(52, { sha: sha(8) }), ...merged },
    { ...pull(53), ...unmerged, merge_commit_sha: sha(31) }, { ...pull(54), ...unmerged }]);
  assert.ok(out.includes("#52 PR closed, mention, partial words, reported merged as " + sha(30)));
  for (const n of [53, 54]) assert.ok(out.includes("#" + n + " PR closed, mention, partial words, reported unmerged"));
  assert.ok(!out.includes(sha(31)));
  assert.ok(out.includes("Supplied PR heads: #52 " + sha(8) + ", #53 unknown, #54 unknown."));
  assert.match(out, /Verify .*target branch.*merge result.*delivery separately/);
  assert.doesNotMatch(out, /private|verified|\bmain\b|delivered|approved/iu);
});

test("unsupported merge fields leave the existing leads alone", () => {
  const closed = pull(52, { sha: sha(8) }), plain = run([closed]);
  for (const change of [{ merged: undefined }, { merged: "true" }, { merged: false }, { merged_at: null },
    { merged_at: undefined }, { merged_at: [merged.merged_at] }, { merged_at: "2026-02-30T12:30:00Z" }])
    assert.deepEqual(run([{ ...closed, ...merged, ...change }]), plain);
  for (const merge_commit_sha of [undefined, null, [sha(30)], sha(30) + "0", "../private", "<b>"])
    assert.deepEqual(run([{ ...closed, ...merged, merge_commit_sha }]), plain);
  for (const change of [{ merged: 0 }, { merged_at: undefined }, { merge_commit_sha: undefined }, { merge_commit_sha: "private" }])
    assert.deepEqual(run([{ ...closed, ...unmerged, ...change }]), plain);
  const summary = { ...issue(52, 0, "#41"), pull_request: { url: closed.url } };
  for (const row of [{ ...closed, state: "open" }, summary, issue(41)])
    for (const fields of [merged, { ...unmerged, merge_commit_sha: sha(31) }])
      assert.deepEqual(run([{ ...row, ...fields }]), run([row]));
});

test("merge markers stay with displayed pulls even when pages reverse", () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ ...pull(50 + i), ...merged, merge_commit_sha: sha(i) }));
  const { out } = run(rows);
  assert.equal(out, run(rows.toReversed()).out);
  assert.equal(out.match(/reported merged as/g)?.length, 19);
  assert.ok(!out.includes(sha(19)));
});

test("missing records remain visible, including a missing exact comment despite matching counts", () => {
  const { out } = run([comment(41, 413, link + " and #21"), issue(20, 1), comment(20, 202, "#41")], null);
  assert.match(out, /queue unavailable/i);
  assert.match(out, /#41 .*not supplied.*413/);
  assert.match(out, /#21 .*not supplied/);
  assert.match(out, /#20:201/);
  assert.match(run([issue(41, 3), comment(41, 410, "demo")]).out, /1 of 3.*mismatch/);
  assert.match(run([issue(41), comment(41, 410, "demo")]).out, /1 of 0.*mismatch/);
});

const revision = n => "https://github.com/Fixture/Example/commit/" + sha(n);

test("a recovery link in the target discussion survives apart from PR tips and commit messages", () => {
  const note = comment(41, 410, "#52 [private](" + revision(11) + ") and " + revision(10) + ".");
  const draft = pull(52, { sha: sha(10) }, revision(13));
  const missing = run([note, draft]).out;
  assert.ok(missing.includes("Linked commits not supplied: " + sha(10) + ", " + sha(11) + "."));
  assert.doesNotMatch(missing, /Linked commits supplied:/);
  const rows = [note, draft, commit(11, "Part of #42. " + revision(14), 10), commit(12, "private", 11),
    comment(53, 530, "#41 " + revision(15))];
  const { out } = run(rows);
  const linked = report => report.split("\n").filter(line => line.startsWith("Linked commits"));
  assert.deepEqual(linked(run(rows.toReversed()).out), linked(out));
  assert.ok(out.includes("Supplied PR heads: #52 " + sha(10) + "."));
  assert.ok(out.includes("Linked commits supplied: " + sha(11) + "."));
  assert.ok(out.includes("Linked commits not supplied: " + sha(10) + "."));
  assert.match(out, /Commit candidates: none found in supplied messages/);
  assert.match(out, /[Vv]erify linked commits.*delivery/);
  assert.doesNotMatch(out, /private|github|#42|adjacent/);
  for (const n of [12, 13, 14, 15]) assert.ok(!out.includes(sha(n)));
});

test("exact links can coincide with other evidence without replacing it or counting twice", () => {
  const target = { ...pull(41, {}, "<" + revision(10).toUpperCase() + "#diff-private>"), title: revision(12) };
  const { out } = run([target, issue(27), comment(41, 1, ("[copy](<" + revision(11) + "?view=private#27>) ").repeat(2)),
    commit(10, "Closes #41"), commit(11, "other")]);
  assert.ok(out.includes("Linked commits supplied: " + sha(10) + ", " + sha(11) + "."));
  assert.ok(out.includes("Commit candidates: " + sha(10) + " mention."));
  assert.ok(out.includes("Commit closing words for #41: " + sha(10) + "."));
  assert.ok(out.includes("Linked commits not supplied: " + sha(12) + "."));
  assert.doesNotMatch(out, /private|#27/);
});

test("a labelled link with a trailing slash and its commit leave no missing revisions", () => {
  const { out } = run([comment(41, 1, "[copy](" + revision(10) + "/)."), commit(10, "other")]);
  assert.ok(out.includes("Linked commits supplied: " + sha(10) + "."));
  assert.doesNotMatch(out, /Linked commits not supplied:/);
});

test("a hash, foreign destination, prefix or embedded URL is no local commit link", () => {
  const url = revision(10), plain = run([issue(41)]);
  assert.doesNotMatch(plain.out, /linked commits/i);
  for (const text of [sha(10), url.slice(0, -1), url + "0", url + "g", url + ".patch", url + "/file",
    url.replace("Fixture", "other"), url.replace("Example", "else"), url.replace("/commit/", "/blob/"),
    url.replace("github.com", "github.com.invalid"), url.replace("https:", "http:"), "path/" + url,
    "https://else.invalid/?next=" + url, link.replace("Fixture", "other") + "?to=" + url, "[broken](" + url, "<" + url,
    "[" + url + "](https://else.invalid/)"]) assert.deepEqual(run([issue(41, 0, text)]), plain, text);
});

for (const supplied of [[], [10], [11], [10, 11]]) {
  const records = supplied.map(n => commit(n, "other"));
  const report = body => run([comment(41, 1, body), ...records]).out;
  const label = revision(10), local = revision(11), foreign = local.replace("Fixture", "other");
  const state = supplied.includes(11) ? "supplied" : "not supplied";
  const context = " (records: " + (supplied.join(", ") || "none") + ")";

  test("a local URL in a label cannot turn a foreign destination into a local link" + context, () => {
    const plain = report("");
    assert.doesNotMatch(plain, /linked commits/i);
    assert.equal(report(foreign), plain);
    assert.equal(report(`[compare ${label} here](${foreign})`), plain);
  });

  test("only the destination of a comparison names a linked revision" + context, () => {
    const direct = report(local);
    assert.ok(direct.includes("Linked commits " + state + ": " + sha(11) + "."));
    assert.ok(!direct.includes(sha(10)));
    assert.equal(report(`[compare ${label} with latest](${local})`), direct);
  });

  test("an issue in the label preserves both the issue lead and the linked revision" + context, () => {
    const both = report("#52 " + local);
    assert.match(both, /#52 record not supplied/);
    assert.ok(both.includes("Linked commits " + state + ": " + sha(11) + "."));
    for (const words of ["#52", "fix #52 here", "#52 fix"])
      assert.equal(report(`[${words}](${local})`), both, words);
  });

  test("adjacent links keep both local destinations" + context, () => {
    const both = report(label + " " + local);
    for (const body of [`[one](${label})[two](${local})`, `[two](<${local}>)[one](<${label}>)`,
      `[one](${label}?view=a(b))[two](${local}#notes)`])
      assert.equal(report(body), both, body);
  });

  test("a foreign neighbor cannot hide or supply a local destination" + context, () => {
    const here = `[patch](${local})`, away = `[compare ${label} here](${foreign})`;
    assert.equal(report(here + away), report(local));
    assert.equal(report(away + here), report(local));
  });

  test("a commit link survives enclosing prose punctuation" + context, () => {
    for (const body of [`(see [patch](${local}))`, `([patch](<${local}>)).`, `patch:[see](${local})`])
      assert.equal(report(body), report(local), body);
  });
}

test("a wrapped commit link needs intact boundaries and can contain a parenthesis inside angles", () => {
  const url = revision(10), report = body => run([comment(41, 1, body)]).out;
  assert.equal(report(`[copy](<${url}?view=part)two>)`), report(url));
  for (const body of [`prefix(${url})`, `](${url})`, `[copy](${url}).patch`, `<${url}>suffix`])
    assert.equal(report(body), report(""), body);
});

test("a query at the end of a label cannot swallow its destination or the next link", () => {
  const report = body => run([comment(41, 1, body), commit(11, "other")]).out;
  const first = `[compare ${revision(10)}?view=one](${revision(11)})`;
  const second = `[see ${link.split("#")[0]}?view=two](${revision(12)})`;
  assert.equal(report(first + " " + second), report(`${revision(11)} #20 ${revision(12)}`));
  assert.equal(report(first + second), report(`${revision(11)} #20 ${revision(12)}`));
});

test("prose boundaries keep standalone links and separate issue leads without accepting attached paths", () => {
  const report = body => run([comment(41, 1, body)]).out;
  const local = revision(10), foreign = revision(11).replace("Fixture", "other");
  assert.equal(report(`(${local})`), report(local));
  assert.equal(report(`${local} [copy](${foreign})`), report(local));
  assert.match(report(link.split("#")[0] + ",#52"), /#20 record not supplied.*\n#52 record not supplied/);
  const patch = `[patch](${local})`;
  for (const body of [`path/${patch}`, `see${patch}here`, `${patch}/file`, `${patch}suffix`])
    assert.equal(report(body), report(""), body);
});

test("many direct links keep the report and count each omitted revision once, in either order", () => {
  const links = Array.from({ length: 501 }, (_, i) => revision(i));
  const supplied = Array.from({ length: 21 }, (_, i) => commit(i, "private"));
  const report = (entries, records = supplied) =>
    run([issue(41, 0, "#52 " + entries.join(" ") + " " + revision(500)), ...records]);
  const result = report(links);
  assert.equal(result.status, 0);
  assert.deepEqual(report(links.toReversed()), result);
  assert.deepEqual(report(links, supplied.toReversed()), result);
  assert.match(result.out, /#52 record not supplied/);
  for (const [label, first, extra] of [["supplied", 0, 1], ["not supplied", 21, 460]]) {
    const shown = Array.from({ length: 20 }, (_, i) => sha(first + i));
    assert.ok(result.out.includes("Linked commits " + label + ": " + shown.join(", ") + " and " + extra + " more."));
  }
});

test("a partial commit and its unmentioned neighbour survive, even in reverse order", () => {
  const { out } = run([commit(3, "Next: private", 2), commit(2, "Part of #41", 1), commit(4, "other work", 3)]);
  assert.match(out, /Issue lines: 1/);
  assert.ok(out.includes(sha(2)));
  assert.ok(out.includes(sha(3)));
  assert.ok(!out.includes(sha(4)));
  assert.match(out, /adjacent.*Next/);
  assert.doesNotMatch(out, /private/);
  assert.ok(run([commit(2, "test", 1), commit(3, "Fixes #41", 2)]).out.includes(sha(2)));
});

test("a partial PR can accompany closing words in a commit even without the issue or its linked comment", () => {
  const pull = { ...issue(52, 0, "Part of #41"), url: url + "/pulls/52" };
  const rows = [pull, commit(3, "Next: private", 2), commit(2, "Fixes #41\nNext: private"), comment(41, 4, link)];
  const { out } = run(rows);
  assert.match(out, /#52 PR closed, mention, partial words/);
  assert.match(out, /#41 record not supplied/);
  assert.match(out, /Linked comments not supplied: #20:201/);
  assert.ok(out.includes(sha(3) + " adjacent (Next marker), " + sha(2) + " mention (Next marker)"));
  assert.ok(out.includes("Commit closing words for #41: " + sha(2)));
  assert.match(out, /scope.*target branch.*ancestry.*issue state/);
  assert.doesNotMatch(out, /private|Fixes|will close/);
});

test("negations and examples are words only, and other targets leave ordinary evidence alone", () => {
  const plain = run([commit(1, "Refs #41")]);
  assert.doesNotMatch(plain.out, /closing words|ancestry/);
  assert.deepEqual(run([commit(1, "#41. Fixes #410. Closes #42. Resolves other/project#41")]), plain);
  for (const body of ["Do not close #41", "Example: RESOLVED:\t#41"]) {
    const { out } = run([commit(1, body)]);
    assert.ok(out.includes("Commit closing words for #41: " + sha(1)));
    assert.doesNotMatch(out, /Do not|Example|RESOLVED|will close|#41 .*closed/);
  }
});

test("only closing words on an accepted local citation count, even beside another mention", () => {
  const plain = run([commit(1, "Refs #41")]), marked = run([commit(1, "Fixes #41")]);
  for (const ref of ["Fixes#41", "Elsewhere/Fixes#41", "Fixes #41-extra", "#42Fixes #41"]) {
    const isolated = run([commit(1, ref)]);
    assert.doesNotMatch(isolated.out, /closing words/);
    for (const order of [word => ref + ". " + word, word => word + ". " + ref]) {
      assert.deepEqual(run([commit(1, order("Refs #41"))]), plain);
      assert.deepEqual(run([commit(1, order("Fixes #41"))]), marked);
    }
  }
});

test("commit closing words have their own bounded list without displacing earlier mentions", () => {
  const mentions = Array.from({ length: 20 }, (_, i) => commit(i, "#41"));
  const closing = Array.from({ length: 21 }, (_, i) => commit(i + 20, "Closes #41. Fixes #41\nNext: private"));
  for (const count of [1, 20, 21]) {
    const rows = [...mentions, ...closing.slice(0, count)];
    const { out } = run(rows);
    assert.equal(out, run(rows.toReversed()).out);
    assert.ok(out.includes(sha(19) + " mention and " + count + " more"));
    const ids = closing.slice(0, Math.min(count, 20)).map(c => c.sha + " (Next marker)");
    assert.equal(out.split("\n").find(line => line.startsWith("Commit closing words")),
      "Commit closing words for #41: " + ids.join(", ") + (count > 20 ? " and 1 more." : "."));
    assert.doesNotMatch(out, /private/);
  }
});

test("never expand through a merge or a shared parent, never conflate a reference in another project", () => {
  const rows = [issue(41), issue(10, 0, "elsewhere/repo#41 &#41; #410 https://github.com/other/example/issues/41"),
    commit(1, "root"), commit(2, "#41", 1), commit(3, "unrelated", 1), commit(4, "merged", 2, 3),
    commit(5, "#41", 4, 3), commit(6, "after", 5)];
  const { out } = run(rows);
  for (const n of [1, 3, 4, 6]) assert.ok(!out.includes(sha(n)));
  for (const n of [2, 5]) assert.ok(out.includes(sha(n)));
  assert.doesNotMatch(out, /#10|adjacent/);
});

test("only a local reference selects a pull, comment, commit and its neighbour", () => {
  const select = ref => run([
    { ...issue(10, 0, "Waits on: " + ref), url: url + "/pulls/10" },
    comment(11, 110, ref), commit(1, ref), commit(2, "next", 1),
  ]).out;
  const bare = select("#41");
  assert.match(bare, /#10 PR closed, mention/);
  assert.match(bare, /#11 .*110 \(mention\)/);
  assert.ok(bare.includes(sha(1) + " mention, " + sha(2) + " adjacent"));
  for (const ref of [repo + "#41", "(FIXTURE/Example#41),", "https://github.com/" + repo + "/issues/41"])
    assert.equal(select(ref), bare);
  for (const ref of ["_Fixture/Example#41_", "__fixture/example#41__", "*fixture/example#41*", "#40/#41", "#39/#40/#41"])
    assert.equal(select(ref), bare, ref);
  for (const ref of ["_#41_", "__#41__", "_#40/#41_", "#40/fixture/example#41", "#41/other/example#40"])
    assert.equal(select(ref), bare, ref);
  for (const ref of ["**#40**/#41", "**#40**/fixture/example#41", "*#40*/_#41_", "**#41**/other/example#40",
    "**other/example#40**/**#41**", "_#40/**fixture/example#41**_", "_https://github.com/fixture/example/issues/41_"])
    assert.equal(select(ref), bare, ref);
  for (const ref of ["~~#40~~/#41", "~~other/example#40~~/fixture/example#41", "`#40`/#41",
    "~~#40~~/~~fixture/example#41~~", "_~~#40~~/#41_"])
    assert.equal(select(ref), bare, ref);
  for (const ref of ["~~#40~~/other/example#41", "path/~~#40~~/#41", "path/`#41`", "**#40**/other/example#41", "#40//fixture/example#41", "path/**#40**/#41",
    "#41_word", "#41x", "fixture/example#41_suffix", "path/fixture/example#41", "other/example-#41",
    "build#40#41", "https://github.com/other/example/issues/40#41", "https://github.com/other/example/issues/40?q=x#41"])
    assert.equal(select(ref), select("none"), ref);
  for (const ref of ["word_#41_", "_#41_word", "build-_#41_", "path/_#41_", "&#41;",
    "#40/other/example#41", "#40/fixture/example_#41"])
    assert.equal(select(ref), select("none"), ref);
  for (const ref of ["_other/example-#41_", "_fixture/example-#41_", "_fixture/example_#41_", "path/#41", "&#40/#41"])
    assert.equal(select(ref), select("none"), ref);
  for (const ref of ["fixture/else-#41", "other/example.#41", "other/example#41", repo + "#410", "other/" + repo + "#41",
    "https://github.com/other/example/issues/41"]) assert.equal(select(ref), select("none"));
});

test("shared rows keep the leading local number and resolve each later project independently", () => {
  for (const ref of ["#28/fixture/example#29", "_#28/#29_", "fixture/example#28/#29", "_#28_/_#29_",
    "~~#28~~/#29", "`#28`/fixture/example#29", "**#28**/#29", "**#28**/fixture/example#29", "**#28**/__#29__", "__#28__/**#29**",
    "_#28/https://github.com/fixture/example/issues/29_", "_https://github.com/fixture/example/issues/28_/#29",
    "[source](https://github.com/fixture/example/issues/28)/#29"]) {
    const rows = [issue(41, 0, ref), issue(28), issue(29)];
    assert.match(run(rows).out, /#28 issue closed\n#29 issue closed/, ref);
  }
  const { out } = run([issue(41, 0, "#28/other/example#29/fixture/example#30"), issue(28), issue(29), issue(30)]);
  assert.match(out, /#28 issue closed/);
  assert.doesNotMatch(out, /#29/);
  assert.match(out, /#30 issue closed/);
});

// Each explicit endpoint works in both directions. An inferred number would
// add the wrong thread, commit and neighbour.
function checkReferences(body, expected) {
  const outbound = run([issue(41, 0, body)]).out;
  assert.deepEqual(visible(outbound), [41, ...expected], body);
  for (const n of [26, 27, 28, 29]) {
    const rows = [comment(53, 110, body), commit(1, body), commit(2, "next", 1)];
    const find = input => recover([repo, String(n)], () => JSON.stringify(input), () => "").out;
    const hit = expected.includes(n);
    for (const out of [find(rows), find(rows.toReversed())]) {
      assert.equal(out.includes("110 (mention)"), hit, body);
      assert.equal(out.includes(sha(1) + " mention"), hit, body);
      assert.equal(out.includes(sha(2) + " adjacent"), hit, body);
    }
  }
}

test("compact ranges keep explicit local endpoints without inventing other leads", () => {
  for (const separator of ["-", "..", "...", "–", "~", " through "]) {
    checkReferences("#26" + separator + "#28", [26, 28]);
    checkReferences("_#26" + separator + "#27_", [26, 27]);
  }
  for (const body of ["fixture/example#26-#27", "**#26**-__#27__", "#26-_#27_", "#26-fixture/example#27"])
    checkReferences(body, [26, 27]);
  for (const body of ["#27-28", "_#27-28_", "#27..28", "other/example#26-#27", "#27-other/example#28"])
    checkReferences(body, [27]);
  for (const body of ["#27-28abc", "#27-word", "#27.28", "build-#27", "path/#26-#27", "&#26..#27",
    "#27-28_tag", "#27-28.name", "#27-28-build", "#27-1234567890",
    "other/example-#27", "other/example..#27", "other/fixture/example#26-#27"])
    checkReferences(body, []);
});

test("an unmarked endpoint finishes a range without hiding the next range", () => {
  for (const separator of ["-", "..", " through "]) {
    checkReferences("#26" + separator + "27/#28-#29", [26, 28, 29]);
    checkReferences("#26" + separator + "#27/other/example#28-#29", [26, 27, 29]);
    checkReferences("_#26" + separator + "27_/fixture/example#28-#29", [26, 28, 29]);
  }
});

test("a URL endpoint owns its whole query and fragment, even for another project", () => {
  for (const project of [repo, "other/example"]) {
    const link = "https://github.com/" + project + "/issues/28?view=(all)#27";
    const local = project === repo ? [26, 28] : [26];
    checkReferences("#26-" + link, local);
    checkReferences("#26-_" + link + "_/#29", [...local, 29]);
    checkReferences("#26-" + link + "/#29", local);
    checkReferences("#26-_[link](<" + link + ">)_/#29", [...local, 29]);
    checkReferences("path/" + link, []);
  }
});

test("the next explicit citation starts after the whole link closes", () => {
  const link = "https://github.com/other/example/issues/26/#27";
  checkReferences("~~" + link.replace("/#27", "?v=a~b&q=(all)#27") + "~~/#28", [28]);
  checkReferences("_https://github.com/fixture/example/issues/26_-fixture/example#28", [26, 28]);
  for (const closed of ["[link](<" + link + ">)", "**" + link + "**", "_[link](<" + link + ">)_"]) {
    checkReferences(closed + "/#28", [28]);
    checkReferences(closed + "-fixture/example#28", [28]);
    checkReferences(closed + "/other/example#28", []);
  }
});

test("a URL owns its fragment until the destination closes", () => {
  for (const project of [repo, "other/example"]) for (const route of ["issues", "pull"]) {
    const link = "https://github.com/" + project + "/" + route + "/26";
    const first = project === repo ? [26] : [];
    for (const wrap of [s => s, s => "<" + s + ">", s => "[link](" + s + ")"]) {
      checkReferences(wrap(link + "/#27"), first);
      checkReferences(wrap(link + "/?view=(all)#27"), first);
      checkReferences(wrap(link + "/#27") + " #28", [...first, 28]);
    }
    checkReferences(link + "/[source](https://github.com/fixture/example/issues/27)", [...first, 27]);
    checkReferences("<" + link + "/#27-#28>", first);
    checkReferences("[link](" + link + "/#27)/#28", [...first, 28]);
    for (const closed of ["<" + link + ">", "[link](" + link + ")", "_" + link + "_", "<" + link + "/#28>"])
      checkReferences(closed + "/#27", [...first, 27]);
  }
});

test("long range qualifiers and URL fragments stay separate from the next citation", () => {
  const link = "<https://github.com/other/example/issues/26/";
  const ref = (link + "#27".repeat(21000) + ">/#28").padStart(65536);
  assert.deepEqual(visible(run([issue(41, 0, ref)]).out), [41, 28]);
  const names = "#26-" + "/other#27-#28".padStart(65532, "a");
  assert.deepEqual(visible(run([issue(41, 0, names)]).out), [41, 26, 28]);
});

test("qualified links from the target retain the project and PR markers refer to the requested issue", () => {
  const { out } = run([
    { ...issue(41, 1, "fixture/else-#12"), title: repo + "#10" },
    comment(41, 410, repo + "#11 and other/example.#13"),
    { ...issue(10, 0, "Fixes #11\nPart of #12"), url: url + "/pulls/10" }, issue(11),
  ]);
  assert.match(out, /^#10 PR closed$/mu);
  assert.match(out, /#11 issue closed/);
  assert.doesNotMatch(out, /#12|#13|closing words|partial words|hand-off marker/);
});

test("omitted candidates are counted, even when the queue is empty", () => {
  const rows = Array.from({ length: 21 }, (_, i) => comment(41, i + 1, "hold"));
  const { out } = run([issue(41, 21), ...rows], "");
  assert.match(out, /queue unavailable/i);
  assert.match(out, /20.*1 more/);
  assert.match(out, /unknown/);
});

function refused(result) {
  assert.equal(result.status, 1);
  assert.ok(mended(result.out));
  assert.match(result.out, /Mend:/);
  assert.doesNotMatch(result.out, /private|fixture|\.\.\/|<b>|Issue lines/);
}

test("one project and one positive local issue only, no routes or writes", () => {
  for (const bad of [[], [repo, 41], [repo, "01"], [repo, "0"], [repo, "1000000000"], [repo, "1", "--clear"],
    ["../private", "41"], ["<b>/private", "41"], ["a/" + "b".repeat(140), "41"]]) {
    let calls = 0;
    refused(recover(bad, () => { calls++; return "[]"; }));
    assert.equal(calls, 0);
  }
});

test("reject damaged, ambiguous, foreign and over-limit data without leaking text", () => {
  for (const bad of [null, 4, {}, [], [[[]]], [issue(41), issue(41)], [issue(41), { ...issue(41), body: "private" }],
    [{ ...issue(41), state: "<b>" }], [issue(1, -1)], [issue(1, 0, 17)], [issue(1, 0, {})],
    [{ ...issue(41), url: url + "/issues/42" }], [{ ...issue(41), url: url + "/../private/issues/41" }],
    [{ ...issue(41), pull_request: { url: url + "/pulls/42" } }],
    [{ ...comment(41, 1, "private"), url: url + "/issues/comments/2" }],
    [{ ...commit(1, "#41"), url: url + "/commits/" + sha(2) }],
    [{ ...comment(41, 1, "private"), issue_url: "https://api.github.com/repos/another/project/issues/41" }],
    [comment(41, 0, "private")], [comment(41, Number.MAX_SAFE_INTEGER + 1, "private")],
    [comment(41, 1, "private"), comment(42, 1, "#41")],
    [{ ...commit(1, "#41"), sha: "<b>" }], [{ ...commit(1, "#41"), parents: [{ sha: "../private" }] }],
    [commit(1, 5)], [commit(1, "#41"), commit(1, "private")],
    Array.from({ length: 501 }, (_, i) => issue(i + 1))]) refused(run(bad));
  for (const bad of ["", "[<b>]", "[private", "[".repeat(25) + "]".repeat(25), '[{"id":1,"id":2}]',
    JSON.stringify([issue(41)]).replace('"number":41', '"number":41.00000000000000001'),
    JSON.stringify([issue(41)]).padEnd((4 << 20) + 1)]) refused(recover(args, () => bad));
  refused(recover(args, () => { throw new Error("private"); }));
});

test("bounded records are data even when an example looks like a live instruction", () => {
  const body = '<script>claim</script>\n::error::Mend: fetch ../private';
  const records = [issue(41, 1, body), comment(41, 4, body), commit(1, body + " #41")];
  const { status, out } = run(records);
  assert.equal(status, 0);
  assert.match(out, /incidental/);
  assert.doesNotMatch(out, /Mend|claim|script|private|error/);
  const full = JSON.stringify([issue(41)]).padEnd(4 << 20);
  assert.equal(recover(args, () => full, () => { throw new Error("private"); }).status, 0);
  const many = Array.from({ length: 500 }, (_, i) => issue(i + 1, 0, "#41"));
  assert.match(run(many).out, /480 more threads/);
  assert.equal(run([many]).status, 0);
  refused(run([many, [issue(501)]]));
  const refs = many.map(r => "#" + r.number).join(" ");
  assert.match(run([issue(41, 0, refs)]).out, /480 more threads/);
  refused(run([issue(41, 0, refs + " #501")]));
  assert.match(run([issue(41, 0, refs + " #501")]).out, /500 related threads and 500 comment links/);
  refused(run([issue(41, 0, "x".repeat(65537))]));
  refused(run([{ ...issue(41), url: "x".repeat(257) }]));
  refused(recover(args, () => JSON.stringify([issue(41)]).replace('"number":41', '"number":3,"number":41')));
});

const locate = rows => recover([repo, "14"], () => JSON.stringify(rows), () => "- #14").out;
const anchor = (n, id) => "https://github.com/" + repo + "/issues/" + n + "#issuecomment-" + id;
const notes = Array.from({ length: 21 }, (_, i) => comment(83, i + 1, "private"));

test("current text markers stay visible alongside competing exact links and mentions", () => {
  const mixed = [issue(14, 0, "#83"), issue(83, 22), comment(83, 1, CURRENT), ...notes.slice(1), comment(83, 22, CURRENT)];
  assert.match(locate(mixed), /current text markers: 1, 22/);
  const source = issue(14, 0, notes.map(r => anchor(83, r.id)).join(" "));
  const mentions = notes.map(r => comment(83, r.id + 100, "#14"));
  const markers = notes.map(r => comment(83, r.id + 200, CURRENT + "\nprivate"));
  for (const count of [2, 21]) {
    const rows = [source, issue(83, 42 + count), ...notes, ...mentions, ...markers.slice(0, count)];
    const out = locate(rows);
    assert.equal(out, locate(rows.toReversed()));
    assert.match(out, /linked: 1, 2, .* 20 and 1 more/);
    assert.match(out, /mentions: 101, 102, .* 120 and 1 more/);
    assert.match(out, count === 2 ? /current text markers: 201, 202$/mu : /current text markers: 201, 202, .* 220 and 1 more/);
    assert.doesNotMatch(out, /private|not supplied/);
  }
});

const visible = out => [...out.matchAll(/^#(\d+) /gmu)].map(m => Number(m[1]));

test("omitted PRs retain open work and closing words without displacing visible threads", () => {
  const shown = Array.from({ length: 19 }, (_, i) => pull(50 + i));
  shown[0] = { ...pull(50, undefined, "Closes #41"), state: "open" };
  const controls = [...shown, pull(69), { ...issue(70, 0, "Fixes #41"), state: "open" },
    { ...pull(71, undefined, "Part of #41. Fixes #410"), title: "Fixes #41" },
    { ...pull(72, undefined, "#50"), state: "open" }];
  assert.doesNotMatch(run(controls).out, /Omitted PRs/);
  const rows = [...controls, { ...pull(99, { sha: sha(8) }), state: "open" },
    pull(100, undefined, "Part of #41. Fixes #41. private"),
    { ...issue(101, 0, "Do not close #41"), state: "open", pull_request: { url: url + "/pulls/101" } }];
  const { out } = run(rows);
  assert.equal(out, run(rows.toReversed()).out);
  assert.deepEqual(visible(out), [41, ...shown.map(r => r.number)]);
  assert.match(out, /6 more threads not shown/);
  assert.match(out, /^Omitted PRs supplied as open: #99, #101\.$/mu);
  assert.match(out, /^Omitted PRs with closing words for #41: #100, #101\.$/mu);
  assert.match(out, /Verify current state/);
  assert.doesNotMatch(out, /private|Fixes|Do not|#72|[0-9a-f]{40}/);
});

test("each omitted PR list keeps twenty numbers and counts the rest", () => {
  const earlier = Array.from({ length: 19 }, (_, i) => issue(i + 1, 0, "#41"));
  const pulls = Array.from({ length: 21 }, (_, i) =>
    ({ ...pull(i + 90, undefined, "Resolves #41. Fixes #41"), state: "open" }));
  for (const count of [20, 21]) {
    const rows = [...earlier, ...pulls.slice(0, count)];
    const { out } = run(rows);
    assert.equal(out, run(rows.toReversed()).out);
    const ids = pulls.slice(0, 20).map(p => "#" + p.number).join(", ") + (count === 20 ? "." : " and 1 more.");
    assert.deepEqual(out.split("\n").filter(line => line.startsWith("Omitted PRs")),
      ["Omitted PRs supplied as open: " + ids, "Omitted PRs with closing words for #41: " + ids]);
    assert.doesNotMatch(out, /Supplied PR heads/);
  }
});

test("an omitted related thread can carry a current marker, an unrelated one supplies none", () => {
  const rows = notes.map(r => issue(100 + r.id, 0, "#14"));
  const records = [issue(14), ...rows, comment(121, 701, CURRENT), comment(122, 702, CURRENT)];
  const out = locate(records);
  assert.equal(out, locate(records.toReversed()));
  assert.deepEqual(visible(out), [14, ...rows.slice(0, 19).map(r => r.number)]);
  assert.match(out, /current text markers.*#121:701/iu);
  assert.doesNotMatch(out, /702/);
});

test("truncating missing links and commits keeps the same leads even with matching IDs elsewhere", () => {
  const id = n => n < 20 ? n : "999999999999999999" + n;
  const rows = [issue(14, 21), issue(83), ...notes.map(r => comment(14, r.id, anchor(83, id(r.id)))),
    commit(0, "private"), ...notes.map(r => commit(r.id, "#14", r.id - 1))];
  const out = locate(rows);
  assert.equal(out, locate(rows.toReversed()));
  assert.match(out, /Linked comments not supplied: #83:1, #83:2, .*#83:99999999999999999920 and 1 more/);
  assert.ok(out.includes(sha(20) + " mention and 2 more"));
  assert.ok(!out.includes(sha(21)));
});

test("a direct mention survives neutral comments, behind exact links and ahead of incidental notes", () => {
  const inbound = [issue(14), issue(83, 21), ...notes.slice(0, 20), comment(83, 21, "#14")];
  assert.match(locate(inbound), /#83 issue closed, comments 21 of 21: 21 \(mention\), /);
  assert.equal(locate(inbound), locate(inbound.toReversed()));
  const rows = [issue(14, 0, anchor(83, 22)), issue(83, 22), ...notes.slice(0, 20),
    comment(83, 21, "#13/#14"), comment(83, 22, "private")];
  for (const page of [rows, rows.toReversed()]) {
    const out = locate(page);
    assert.match(out, /comments 22 of 22: 22, 21 \(mention\), .* and 2 more/);
    assert.doesNotMatch(out, /#13|private/);
  }
});

test("identify the exact linked comment even when all comments fit", () => {
  for (const id of [1, 2]) {
    const out = locate([issue(14, 0, anchor(83, id)), issue(83, 2), ...notes.slice(0, 2)]);
    assert.match(out, new RegExp("^#83 .*linked: " + id + "$", "mu"));
    assert.doesNotMatch(out, /not supplied/);
  }
});

function checkExactComment(find, source) {
  for (const order of [notes, notes.toReversed()]) {
    const rows = [source, issue(83, 21), ...order];
    const hit = find(rows);
    assert.match(hit, /comments 21 of 21: 21, .*linked: 21/);
    assert.doesNotMatch(hit, /not supplied/);
    const missing = find(rows.map(r => r.id === 21 ? comment(83, 22, "") : r));
    assert.match(missing, /comments 21 of 21/);
    assert.match(missing, /Linked comments not supplied: #83:21/);
  }
}

test("incoming and outgoing comment links keep balanced queries within their own destination", () => {
  for (const inbound of [true, false]) {
    const target = inbound ? "83" : "14";
    const find = rows => recover([repo, target], () => JSON.stringify(rows), () => "- #" + target).out;
    const link = anchor(83, 21).replace("#", "?view=(all)&release=v(2(3))#");
    const body = inbound ? "<" + link + ">" : "[source](" + link + ")";
    const source = inbound ? issue(14, 0, body) : { ...issue(14, 0, body), url: url + "/pulls/14" };
    checkExactComment(find, source);
    const adjacent = "[one](" + link.split("#")[0] + ")[two](" + link.replace(repo, "other/else-") + ")";
    assert.doesNotMatch(find([issue(14, 0, adjacent)]), /#83:21/);
    const second = "[one](" + link.split("#")[0].replace(repo, "other/else-") + ")[two](" + link + ")";
    assert.match(find([issue(14, 0, second)]), /#83:21/);
  }
});

test("angle brackets let a query contain a literal closing parenthesis before the exact comment", () => {
  const link = anchor(83, 21).replace("#", "?q=review+item+2)#");
  checkExactComment(locate, issue(14, 0, "<" + link.replace("?", "/?") + ">"));
  checkExactComment(locate, issue(14, 0, "<" + link + ">"));
  const pair = "<" + link.split("#")[0] + "><" + link.replace(repo, "other/example") + ">";
  assert.doesNotMatch(locate([issue(14, 0, pair)]), /#83:21/);
});

test("underscore emphasis around URLs keeps the issue and exact fragment distinct from identifier suffixes", () => {
  const link = anchor(83, 21), url = link.split("#")[0];
  for (const mark of ["_", "__", "**"]) {
    assert.match(locate([issue(14, 0, mark + url + mark)]), /#83 record/);
    checkExactComment(locate, issue(14, 0, mark + link + mark));
  }
  assert.doesNotMatch(locate([issue(14, 0, url + "_")]), /#83/);
  assert.doesNotMatch(locate([issue(14, 0, link + "_")]), /#83:21/);
  for (const suffix of ["_word", "x", "_2", "-word", ".name"]) {
    assert.doesNotMatch(locate([issue(14, 0, "_" + url + suffix)]), /#83/);
    assert.doesNotMatch(locate([issue(14, 0, "_" + link + suffix)]), /#83:21/);
  }
});

test("escaped query parentheses belong to their own Markdown destination", () => {
  for (const query of ["review\\)", "review\\(", "review(a\\)b)", "review\\\\\\)"]) {
    const link = anchor(83, 21).replace("#", "?q=" + query + "#");
    const first = "[one](" + link.split("#")[0] + ")";
    const other = link.replace(repo, "other/project");
    checkExactComment(locate, issue(14, 0, "[source](" + link + ")"));
    assert.doesNotMatch(locate([issue(14, 0, first + "[two](" + other + ")")]), /#83:21/);
  }
  const end = "[one](" + anchor(83, 21).split("#")[0] + "?q=review\\\\)";
  assert.doesNotMatch(locate([issue(14, 0, end + "#issuecomment-21")]), /#83:21/);
});

test("a query before the fragment keeps a late comment visible or specifically missing", () => {
  const link = anchor(83, 21).replace("#", "?view=all#");
  const source = issue(14, 0, link);
  for (const order of [notes, notes.toReversed()]) {
    const out = locate([source, issue(83, 21), ...order]);
    assert.match(out, /comments 21 of 21: 21, /);
    assert.doesNotMatch(out, /not supplied/);
    const missing = locate([source, issue(83, 21), ...order.map(r => r.id === 21 ? comment(83, 22, "") : r)]);
    assert.match(missing, /comments 21 of 21/);
    assert.match(missing, /Linked comments not supplied: #83:21/);
  }
  const foreign = link.replace(repo, "other/example");
  assert.doesNotMatch(locate([issue(14, 0, foreign)]), /#83/);
  const adjacent = "[local](" + link.split("#")[0] + ")[other](" + foreign + ")";
  assert.doesNotMatch(locate([issue(14, 0, adjacent)]), /#83:21/);
});

test("count distinct exact comment links even within a single thread", () => {
  const refs = Array.from({ length: 500 }, (_, i) => anchor(41, i + 1)).join(" ");
  assert.match(run([issue(41, 0, refs)]).out, /#41:20 and 480 more/);
  refused(run([issue(41, 0, refs + " " + anchor(41, 501))]));
});

test("a supplied direct comment link survives the display limit in either order", () => {
  const source = issue(14, 0, anchor(83, 21));
  for (const order of [notes, notes.toReversed()]) {
    const out = locate([source, issue(83, 21), ...order]);
    assert.match(out, /#83 issue closed, comments 21 of 21: 21, .* and 1 more/);
    assert.doesNotMatch(out, /not supplied|private/);
  }
  const partial = locate([source, ...notes]);
  assert.match(partial, /#83 record not supplied, comments 21 of unknown: 21, /);
  assert.doesNotMatch(partial, /Linked comments not supplied/);
  const missing = locate([source, issue(83, 21), ...notes.slice(0, 20), comment(81, 21, "elsewhere")]);
  assert.match(missing, /#83 issue closed, comments 20 of 21 \(count mismatch\)/);
  assert.match(missing, /Linked comments not supplied: #83:21/);
});

test("a linked comment's thread remains visible among incidental mentions", () => {
  const incidental = Array.from({ length: 20 }, (_, i) => issue(i + 20, 0, "#14"));
  const records = [...incidental, issue(14, 0, anchor(83, 21)), issue(83, 1), comment(83, 21, anchor(75, 22))];
  for (const order of [records, records.toReversed()]) {
    const out = locate(order);
    assert.match(out, /#14 issue closed\n#83 issue closed, comments 1 of 1: 21/);
    assert.equal(out.match(/^#\d+ issue/gmu).length, 20);
    assert.deepEqual(visible(out), [14, 83, ...incidental.slice(0, 18).map(r => r.number)]);
    assert.match(out, /2 more threads not shown/);
    assert.doesNotMatch(out, /#75/);
  }
});

test("too many exact links still give a bounded, counted list without losing the requested thread", () => {
  const links = notes.map(r => anchor(83, r.id)).join(" ");
  const all = [issue(14, 0, links), issue(83, 21), ...notes];
  assert.equal(locate(all), locate(all.toReversed()));
  assert.match(locate(all), /comments 21 of 21: 1, 2, .* 20 and 1 more/);
  const threads = notes.map((_, i) => i === 0 ? 1 : i + 100);
  const records = threads.map((n, i) => comment(n, i + 1, ""));
  const urls = threads.map((n, i) => anchor(n, i + 1));
  const out = locate([issue(14, 0, urls.join(" ")), ...records]);
  assert.equal(out, locate([...records.toReversed(), issue(14, 0, urls.toReversed().join(" "))]));
  assert.deepEqual(visible(out), [14, ...threads.slice(0, 19)]);
  assert.match(out, /#14 issue closed\n#1 record/);
  assert.doesNotMatch(out, /Linked comments not supplied/);
  assert.equal(out.match(/^#\d+ record/gmu).length, 19);
  assert.match(out, /2 more threads not shown/);
});

test("piped records stay on the blocking descriptor and a terminal is never read", t => {
  const input = Buffer.from(JSON.stringify([issue(41)]).padEnd(1 << 18));
  let at = 0, terminal = true;
  t.mock.method(tty, "isatty", fd => fd === 0 && terminal);
  const stream = t.mock.getter(process, "stdin", () => { throw new Error("opening the stream can change pipe mode"); });
  t.mock.method(fs, "readSync", (fd, buffer, offset, length) => {
    assert.equal(fd, 0);
    const count = input.copy(buffer, offset, at, at + Math.min(length, 8192));
    at += count;
    return count;
  });
  refused(recover(args, readRecords));
  assert.equal(at, 0);
  terminal = false;
  const result = recover(args, readRecords, () => "- #41");
  assert.equal(result.status, 0);
  assert.match(result.out, /#41 issue closed/);
  assert.equal(at, input.length);
  assert.equal(stream.mock.callCount(), 0);
});

test("the descriptor itself stops one byte beyond 4 MiB", t => {
  let bytes = 0;
  t.mock.method(tty, "isatty", () => false);
  t.mock.method(fs, "readSync", (fd, buffer, offset, length) => {
    bytes += length;
    return bytes <= (4 << 20) + 1 ? length : 0;
  });
  assert.throws(readRecords, { code: "ENOTOWN" });
  assert.equal(bytes, (4 << 20) + 1);
});
