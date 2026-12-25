// Checks the owner's yes asked where the core's floor or review guidelines change (scripts/owner-yes.mjs, run by scripts/pr-description.mjs; #549) and not of a file whose change only follows a file moved whole (scripts/path-only.mjs). Split from pr-description-test.mjs (#888); run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/pr-description-yes-test.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { asText } from "../scripts/guards.mjs";
import { mended } from "../scripts/mend.mjs";
import { marked as markedLine } from "../scripts/own-mend.mjs";
import { asLogLine } from "../scripts/printer.mjs";
import { asking, coreAtBase, found, issuesOf, readable, textsOf, yesOf } from "../scripts/owner-yes.mjs";
import { proven } from "../scripts/path-only.mjs";
import { obviousMend } from "../scripts/pr-obvious.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };

// the owner's yes is not asked of a file whose change only follows a file moved whole (path-only.mjs; #886, point 1)
{
  const tmp = scratchDir("pr-description-moved-");
  const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
  const git = (...a) => execFileSync("git", a, { cwd: tmp, env, stdio: ["ignore", "pipe", "pipe"] }).toString();
  const write = (f, text) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), text); };
  write("floor/security.md", "Read `scripts/old.mjs` and `scripts/kit/` first.\n"); write("scripts/old.mjs", "x\n"); write("scripts/kit/a.mjs", "a\n"); write("roles/shared/review-guidelines.md", "Read `scripts/old.mjs`.\n");
  git("init", "-q"); git("add", "-A"); git("commit", "-q", "-m", "the base");
  git("mv", "scripts/old.mjs", "scripts/new.mjs"); git("mv", "scripts/kit", "scripts/tools");
  write("floor/security.md", "Read `scripts/new.mjs` and `scripts/tools/` first.\n"); write("roles/shared/review-guidelines.md", "Read `scripts/new.mjs` now.\n");
  git("commit", "-qam", "the move");
  const asked = ["floor/security.md", "roles/shared/review-guidelines.md"];
  ok(JSON.stringify(proven(tmp, "HEAD^1", "HEAD", asked)) === JSON.stringify(["floor/security.md"]), "read from git, a file and a folder moved whole and followed are proven, and a file with a word changed beside them is not");
  git("mv", "scripts/new.mjs", "scripts/newer.mjs"); write("scripts/path-only.mjs", "changed\n"); write("floor/security.md", "Read `scripts/newer.mjs` and `scripts/tools/` first.\n");
  git("add", "-A"); git("commit", "-qm", "the proof changed");
  ok(proven(tmp, "HEAD^1", "HEAD", asked).length === 0, "where the pull request changes the proof, nothing is proven, however its paths follow");
  git("rm", "-q", "scripts/path-only.mjs"); git("commit", "-qm", "the proof as it was"); git("mv", "scripts/tools", "scripts/box"); write("scripts/box/extra.mjs", "more\n"); write("floor/security.md", "Read `scripts/newer.mjs` and `scripts/box/` first.\n");
  git("add", "-A"); git("commit", "-qm", "a folder moved with a file added");
  ok(proven(tmp, "HEAD^1", "HEAD", asked).length === 0, "a folder that gains a file in its move holds more than it held, and its pointer is not proven");
  git("reset", "-q", "--hard", "HEAD^1"); write("floor/security.md", "Read `scripts/newer.mjs`; only `actions/` run.\n"); git("commit", "-qam", "a rule naming what is not here");
  write("actions/a.txt", "planted\n"); git("add", "-A"); git("commit", "-qm", "planted under its words");
  git("mv", "actions", "some-org"); write("floor/security.md", "Read `scripts/newer.mjs`; only `some-org/` run.\n"); git("commit", "-qam", "the planted folder moved");
  ok(proven(tmp, "HEAD^1", "HEAD", asked).length === 0, "a path outside the core's own folders follows no move: a folder planted under a rule's words, then moved, is not proven");
  git("reset", "-q", "--hard", "HEAD^1"); git("mv", "scripts/newer.mjs", "scripts/newest.mjs"); write("floor/security.md", "Read `scripts/newest.mjs`; only `actions/` run.\n"); git("commit", "-qam", "a move that rewrites the line");
  const between = proven(tmp, "HEAD^1", "HEAD", asked);
  git("mv", "actions", "some-org"); write("floor/security.md", "Read `scripts/newest.mjs`; only `some-org/` run.\n"); git("commit", "-qam", "the planted folder moved after");
  ok(between.length === 1 && proven(tmp, "HEAD^1", "HEAD", asked).length === 0, "nor does a move proven between the plant and its move, which rewrote the line, make it follow: the list of the core's own folders is fixed, read from no history");
}
// the owner's yes where the core's floor or review guidelines change (owner-yes.mjs; #549)
{
  const said = "> Queue it from its current text; the floor's two points need my yes, and it is given.";
  const record = `**The owner's word**\n\n${said}\n\nThe owner agreed to all six.`;
  const pr = (quote, issue = "Fixes #9") => `${issue}\n\n## The owner's word\n\n${quote}\n\n## Readings taken\nNone`;
  const texts = [readable(record)];
  const floor = asking(["floor/security.md", "scripts/x.mjs"], "");
  ok(floor.join() === "floor/security.md" && asking(["roles/shared/review-guidelines.md"], "").length === 1 && asking(["roles/shared/inbox.md", "tasks/x.md"], "").length === 0,
    "the floor and the review guidelines ask the yes; another rule file does not");
  ok(asking(["core/floor/security.md", "floor/tiles.png"], "core/").length === 0 && asking(["floor/security.md"], null).length === 0,
    "in a project, a sync's copy of the floor and a folder of the project's own named floor ask nothing: only the core's own change does");
  ok(yesOf({ paths: floor, body: pr(said), texts }).note?.startsWith("the owner's yes is quoted"), "a line quoted word for word from the issue passes");
  ok(/correct nothing in the quote: only a session the owner works with corrects[\s\S]*quote them as they stand there, and never write that record yourself/.test(yesOf({ paths: floor, body: pr("> Queue it from its curent text; the floor's two points need my yes, and it is given."), texts }).mend ?? ""),
    "a quote that corrects or miscopies the owner's words fails, its mend saying only a session the owner works with corrects them, and that the builder quotes them as they stand and writes no record itself (#775)");
  ok(yesOf({ paths: floor, body: pr("> Queue it from its current text;   the floor's two\n> points need my yes, and it is given."), texts }).note && yesOf({ paths: floor, body: pr("> Queue it from its current text; […] and it is given."), texts }).note,
    "blanks count as one, the issue's own > marks are read through, and \"[…]\" leaves details out");
  const wrong = [yesOf({ paths: floor, body: pr("> Queue it, and my yes is given for the floor."), texts }), yesOf({ paths: floor, body: pr(said), texts: [] }), yesOf({ paths: floor, body: pr("Queue it from its current text") , texts }), yesOf({ paths: floor, body: pr(said, "Builds the floor change."), texts })];
  ok(wrong.every(w => w.mend && mended(`FAIL ${w.mend}`)) && /no line it quotes/.test(wrong[0].mend) && /no line it quotes/.test(wrong[1].mend) && /quotes nothing/.test(wrong[2].mend) && /names no issue/.test(wrong[3].mend),
    "words not on the issue, words found only in a text of an account without the higher right, a yes not quoted with >, and no issue named each fail, saying the mend");
  ok(wrong.every(w => /independent reviewer.*Design:.*Design check:.*Meaning unchanged:/u.test(w.mend)),
    "an independent design statement remains an alternative where the proof is unchanged");
  const changed = { paths: floor, texts, proofChanged: true };
  const blocked = [pr(said, ""), pr(""), pr("> A different request.")].map(body => yesOf({ ...changed, body }));
  ok(blocked.every(r => !r.unverified && r.mend && mended(`FAIL ${r.mend}`) && r.mend.includes("## The owner's word")
    && /proof/u.test(r.mend) && !/ask an independent reviewer|Meaning unchanged:/u.test(r.mend))
    && yesOf({ ...changed, body: pr(said) }).note?.includes("yes is quoted"),
    "missing issue, missing quote or wrong quote with changed proof gives the owner remedy alone, and a valid quote still counts");
  const printed = answer => {
    const fields = [], mark = "f".repeat(32);
    const line = asLogLine(markedLine(asText(`FAIL ${answer.mend}`), mark), mark, "", field => fields.push(field));
    return fields.length === 1 && mended(line) ? fields[0] : "";
  };
  const refused = ["an issue's text", "an account's right", "an issue's text"];
  for (const proofChanged of [false, true]) {
    const unread = yesOf({ paths: floor, texts, body: pr(""), refused, proofChanged });
    const field = printed(unread);
    ok(unread.unverified && /did not answer.*an issue's text, an account's right, so what/u.test(unread.mend)
      && /each named issue.*run the check again/u.test(field)
      && (proofChanged ? !/design check|full commit SHA/iu.test(unread.mend) : /full commit SHA of any design check/u.test(field)),
      `a missing response calls for the issue and only eligible references (proof changed: ${proofChanged})`);
  }
  const unnamed = yesOf({ paths: floor, texts, body: pr("", ""), refused: ["the design check's merge base"] });
  ok(unnamed.unverified && /name the issue.*quote.*run the check again/u.test(printed(unnamed)),
    "without an issue and with a refused design read the printer gives one correction covering both");
  ok(blocked[0].mend.endsWith("design statement") && /name the issue.*quote/u.test(printed(blocked[0])),
    "without an issue or a refused read the correction ends with why the statement cannot count");
  ok(yesOf({ paths: [], body: "x", texts: [] }).note && mended(`FAIL ${yesOf({ paths: floor, body: pr("> Not on the issue."), texts, read: false }).mend}`) && yesOf({ paths: floor, body: pr(said), texts, read: false }).note?.startsWith("the owner's yes is quoted"),
    "a change of no such file is asked nothing; where the texts could not be read whole a quote not found fails, saying the mend, and a quote found in what was read still passes");
  ok(issuesOf("Fixes #548. Part of #545, closes #12, resolved #7, Fixes #548").join() === "548,545,12" && issuesOf("See #3 and #4.").length === 0, "the issues a description names as its own, at most three, each once; one only mentioned is none");
  ok(found("my yes for […] is given", [readable("my yes for the floor is given")]) && !found("my yes for […] is given", [readable("my yes for"), readable("is given")]) && !found("[…]", [readable("x")]), "the pieces of a quote stand in one text, and a quote of marks alone is none");
  const later = [readable("We will look at this later.")];
  ok(!found("e", later) && !found("will look", later) && !found("ill look at", later) && !found("at this late", later) && found("will look at", later) && found("We will look", later),
    "a quote of fewer than three words, or one cut inside a word, is no yes: only whole words, three or more to a line, are found");
  ok(!found("We […] We […] We", later) && !found("later […] We […] will", later) && !found("We […] will […] look", later) && found("We will look […] later", later) && !found("this later […] We will look", later),
    "the pieces of a quote are found in their order, each once, one of them three words or more: common words strung by […] are no yes");
  ok(found("我同意这个改动", [readable("我同意这个改动。")]) && !found("𝐚bc plan is here", [readable("x𝐚bc plan is here")]) && !found("s note […] a", [readable("The owner's note, a plan")]) && !found("cafe\u0301 is fine", [readable("x\u0301cafe\u0301 is fine")]) && found("“the owner's note is", [readable("He said: “the owner's note is final.")]),
    "words are counted and their edges read by code points: a script without blanks, a letter past the first plane, a mark and an apostrophe are read as letters are");
  ok(found("我同意这个改动", [readable("他说我同意这个改动。")]) && found("この変更に同意します", [readable("私はこの変更に同意します。")]),
    "a clause quoted from inside a sentence of a script written without blanks is found: its edges fall on the segmenter's word boundaries");
  ok(!found("’s note is final", [readable("the owner’s note is final")]) && !found("-known plan is", [readable("a well-known plan is")]) && !found("final word of the owner’", [readable("the final word of the owner’s note")]) && found("final word of the owner’", [readable("the final word of the owner’ is given")]),
    "a piece that opens or ends with an apostrophe or hyphen joining a word in the text is cut inside that word, and no yes");
  const line = "we agree to this", name = "64 is what we want", cap = "5 MB is fine";
  ok(found(line, [readable("Yes, _we agree to this_ and more")]) && found(line, [readable("_we agree to this_")]) &&
    found(line, [readable("said:we agree to this")]) && found(line, [readable("done.we agree to this")]) &&
    !found("we approve release", [readable("only: we approve release.example, not an approval.")]),
    "underscore emphasis can bound a quote, and a . or : after a word can introduce one");
  ok(!found("we agree to x86", [readable("we agree to x86_64")]) && !found(name, [readable("x86_64 is what we want")]) &&
    !found(line, [readable("é_we agree to this")]), "a name stays joined across an underscore");
  ok(!found(cap, [readable("the cap of 1.5 MB is fine")]) && !found("raise the cap to 1", [readable("raise the cap to 1.5 MB")]),
    "a quote cannot cut a decimal at either edge");
  // #2470: a literal underscore and a marked digit stay with the token they belong to.
  ok(!found(name, [readable("x86\\_64 is what we want")]) && !found(name, [readable("\\_64 is what we want")]) &&
    found(name, [readable("_64 is what we want_")]), "only an unescaped underscore opens emphasis");
  ok(found(name, [readable("\\\\_64 is what we want_")]) && !found(name, [readable("\\\\\\_64 is what we want_")]),
    "paired backslashes leave the emphasis mark unescaped");
  ok(!found(cap, [readable("1\u0301.5 MB is fine")]) && !found(cap, [readable("𝟙\u0301\u0302.5 MB is fine")]) &&
    found(cap, [readable("x\u0301.5 MB is fine")]), "one or more marks on a digit keep a decimal joined");
  const limit = "a cap of 1", marked = limit + "\u{16FF0}", amount = marked + "." + cap;
  ok(!found(cap, [readable(amount)]) && !found("." + cap, [readable(amount)]) &&
    !found(marked, [readable(amount)]) && !found(marked + ".", [readable(amount)]),
    "a marked decimal stays whole on either side of the point");
  ok(!found(limit, [readable(amount)]) && !found("\u{16FF0}." + cap, [readable(amount)]) &&
    found(amount, [readable(amount)]) && found(cap, [readable(marked + ". " + cap)]),
    "a mark stays with its digit, and a blank starts a new number");
  const ratio = "a ratio of 12:3\u{16FF1}4 is fine";
  ok(!found("a ratio of 12", [readable(ratio)]) && !found("4 is fine", [readable(ratio)]) &&
    found("12:3\u{16FF1}4 is fine", [readable(ratio)]), "a colon joins numbers, including marked digits");
  ok(!found(line, [readable("की_we agree to this")]) && !found(line, [readable("we agree to this_\u0301a")]),
    "a mark on the far side of either underscore keeps the word joined");
  ok(!found(line, [readable("𝐚_we agree to this")]) && !found(line, [readable("we agree to this_𝐚")]),
    "a supplementary letter keeps the word joined at either edge");
  ok(!found(line, [readable("__we agree to this__")]) && !found(line, [readable("we agree to this__")]) &&
    !found(line, [readable("__we agree to this")]), "neither edge of a quote can split a double underscore");
  // where the core lies, from the base's manifest alone, never the head's
  // (a base that holds `files`, and `manifest`'s text where it holds core-manifest.md, as git answers for HEAD^1)
  const git = (files, manifest = null) => args => args[0] === "show" ? (manifest === null ? { status: 1, stdout: "" } : { status: 0, stdout: manifest })
    : args[0] === "ls-tree" && files !== null ? { status: 0, stdout: args.slice(4).filter(f => files.includes(f)).join("\n") } : { status: 1, stdout: "" };
  const copy = `Core: ${CORE} at ` + "a".repeat(40) + ", copied whole under core/\n", core = ["roles", "floor/security.md"];
  ok(coreAtBase(".", git(core)) === "" && coreAtBase(".", git(["core-manifest.md", "core/roles", "core/floor/security.md"], copy)) === "core/"
    && coreAtBase(".", git(["core-manifest.md", ...core], copy)) === "" && coreAtBase(".", git(["core-manifest.md", ...core], "no line")) === ""
    && coreAtBase(".", git(null)) === null && coreAtBase(".", git(["core-manifest.md"], copy)) === null && coreAtBase(".", git(["core-manifest.md", "core/roles", "core/floor/security.md"])) === null,
    "where the core lies is read from the base, as coreAt finds it: the manifest's path or the root, whichever holds roles/ and the floor, and unread where neither does or git cannot say");
  // the texts, through a host that answers as gh would: the description and comments of each issue, those by an account with maintain or admin
  const host = { "repos/o/r/issues/9": { user: { login: "boss" }, body: record, node_id: "I_9" }, "repos/o/r/issues/9/comments?per_page=100&page=1": [{ user: { login: "writer" }, body: "> my yes, as a writer", node_id: "C_1" }, { user: { login: "helper[bot]" }, body: "> my yes, as a bot", node_id: "C_2" }, { user: { login: "app" }, body: "> my yes, as an app", node_id: "C_3" }, { user: { login: "keeper" }, body: "> my yes, as a maintainer", node_id: "C_4" }],
    "repos/o/r/collaborators/boss/permission": { role_name: "admin", user: { type: "User" } }, "repos/o/r/collaborators/writer/permission": { role_name: "write", user: { type: "User" } },
    "repos/o/r/collaborators/keeper/permission": { role_name: "maintain", user: { type: "User" } }, "repos/o/r/collaborators/app/permission": { role_name: "admin", user: { type: "Bot" } } };
  // (GraphQL's answer on who edited each text: none edited, unless `edits` names its editors)
  // (the host refuses a lookup of more than 100 nodes, and one whose fragment names a type its schema does not hold, as
  // GitHub's GraphQL does: of those that hold the texts' edits, it holds the interface Comment)
  const schema = query => [...String(query).matchAll(/\.\.\. on (\w+)/gu)].every(([, type]) => type === "Comment");
  const edited = (edits = {}) => (route, query) => route === "graphql"
    ? [...query.matchAll(/"([^"]+)"/gu)].length > 100 || !schema(query) ? null : { data: { nodes: [...query.matchAll(/"([^"]+)"/gu)].map(([, id]) => ({ id, lastEditedAt: edits[id] ? "2026-11-18T10:00:00Z" : null, userContentEdits: { totalCount: edits[id]?.total ?? edits[id]?.length ?? 0, nodes: (edits[id] ?? []).map(login => ({ editor: login === null ? null : { login } })) } })) } }
    : host[route] ?? null;
  ok(textsOf("o/r", [9], (route, query) => edited()(route, route === "graphql" ? query.replace("... on Comment {", "... on UserContentEditable {") : query)).read === false,
    "a query of edits the host's schema refuses leaves it unread, never counted");
  const asked = [], got = textsOf("o/r", [9], (route, query) => (asked.push(route), edited()(route, query)));
  ok(got.read && got.texts.length === 2 && got.texts.some(x => x.includes("my yes, as a maintainer")) && !got.texts.some(x => /as an? (writer|bot|app)/.test(x)) && !asked.some(r => r.includes("helper")),
    "the issue's text by an admin and a comment by a maintainer count; a writer's, a bot's and an admin account that is no person's do not, and no right is asked of a bot's login");
  const lost = textsOf("o/r", [9], (route, query) => (route.endsWith("keeper/permission") ? null : edited()(route, query)));
  ok(!lost.read && lost.texts.length === 1 && textsOf("o/r", [10], edited()).read === false, "an account the host does not answer on, or an issue it does not give, leaves it unread, what was read kept");
  // an edited text counts only where every editor has the higher right: one who may only write can edit another's
  const byWriter = textsOf("o/r", [9], edited({ I_9: ["boss", "writer"], C_4: ["keeper", null] })), byAdmin = textsOf("o/r", [9], edited({ I_9: ["boss", "keeper"] }));
  ok(byWriter.read && byWriter.texts.length === 0 && byAdmin.read && byAdmin.texts.length === 2,
    "a text a writer, or an account gone, edited counts no longer; one edited by accounts of the higher right alone still counts", JSON.stringify(byWriter));
  // (editors past the host's first hundred: it gives a hundred and counts more, a bound, not a refusal)
  const hundred = Array(100).fill("boss");
  const atLimit = textsOf("o/r", [9], edited({ I_9: hundred }));
  const beyond = edited({ I_9: Object.assign([...hundred], { total: 101 }) });
  const past = textsOf("o/r", [9], beyond);
  ok(!past.read && past.refused.length === 0 && past.texts.length === 1 && /stands word for word in what one run reads/.test(yesOf({ paths: floor, body: pr("> a line not read"), ...past }).mend ?? ""),
    "a text whose editors run past the host's first hundred is a bound: it is not counted, nothing is refused, and a quote not found fails");
  const approval = source => yesOf({ paths: floor, body: pr(said), ...source });
  const missingRecord = approval(past), correction = printed(missingRecord);
  ok(missingRecord.unverified && /a session the owner works with.*comment.*within.*limits/u.test(correction)
    && /maintain or admin/u.test(correction) && /never this pull request's builder/u.test(correction) && !/again in the issue's description/u.test(correction),
    "an over-limit issue description needs an eligible record within reach, never another edit to the same text");
  const recorded = textsOf("o/r", [9], (route, query) => route.includes("/comments?")
    ? [...host[route], { user: { login: "boss" }, node_id: "C_5", body: said }] : beyond(route, query));
  ok(atLimit.read && approval(atLimit).note && !recorded.read && approval(recorded).note,
    "the same quote counts at 100 issue edits or in an eligible comment when the issue description has 101");
  const many = textsOf("o/r", [9], edited({ I_9: Object.assign(["boss"], { total: 101 }) })), dark = textsOf("o/r", [9], route => (route === "graphql" ? null : host[route] ?? null));
  const blank = textsOf("o/r", [9], edited({ I_9: [] }));
  ok(!many.read && many.texts.length === 1 && !dark.read && dark.texts.length === 0 && !blank.read && blank.texts.length === 1,
    "a text whose editors the host counts past those it gives, are not given, or are none though it was edited, is unread, never counted", JSON.stringify([many, blank]));
  const full = Array.from({ length: 100 }, (_, i) => ({ user: { login: "keeper" }, body: `> the owner's note ${i}`, node_id: `N_${i}` }));
  const long = textsOf("o/r", [9], (route, query) => (/comments\?per_page=100&page=\d$/.test(route) ? full : edited()(route, query)));
  ok(!long.read && long.texts.length === 301 && yesOf({ paths: floor, body: pr("> owner's note 7"), texts: long.texts, read: long.read }).note?.startsWith("the owner's yes is quoted") && /stands word for word in what one run reads of #9: each issue's description and its first 300 comments[\s\S]*Mend: quote the owner's yes from a text among those/.test(yesOf({ paths: floor, body: pr("> a line not read"), texts: long.texts, read: long.read }).mend ?? ""),
    "comments past the pages read leave it unread, their texts asked of the host a hundred at a time: a quote found in them still passes, one not found fails, saying what one run reads", `${long.read} ${long.texts.length}`);
  // a read the host does not answer fails where no quote is found, naming what went unread, so a cause that leaves every
  // read unread shows in the run; a whole read passes a quote found and fails one not found
  const whole = textsOf("o/r", [9], edited());
  ok(whole.read && whole.refused.length === 0 && yesOf({ paths: floor, body: pr("> my yes, as a maintainer"), ...whole }).note?.startsWith("the owner's yes is quoted")
    && /no line it quotes under "The owner's word" stands word for word/.test(yesOf({ paths: floor, body: pr("> my yes, as a writer"), ...whole }).mend ?? ""),
    "a whole read passes a quote found and fails one not found");
  const shut = [textsOf("o/r", [9], (route, query) => (route === "graphql" ? null : edited()(route, query))), textsOf("o/r", [9], (route, query) => (route.endsWith("/permission") ? null : edited()(route, query))), textsOf("o/r", [10], edited())];
  ok(shut.every(got => !got.read && got.refused.length > 0 && /did not answer this run's reads of [^.]+, so what they read could not be read whole\. Mend:/.test(yesOf({ paths: floor, body: pr("> a line not read"), ...got }).mend ?? "")),
    "edits, an account's right or an issue the host does not answer fail a quote not found, naming what was not read, with its mend", JSON.stringify(shut.map(g => g.refused)));
  ok(yesOf({ paths: floor, body: pr("> my yes, as a maintainer"), ...shut[1], texts: whole.texts }).note?.startsWith("the owner's yes is quoted") && /names no issue\. Mend: name the issue[\s\S]*did not answer this run's reads of the design check's merge base/.test(yesOf({ paths: floor, body: pr("> x y z", "No issue"), texts: [], refused: ["the design check's merge base"] }).mend ?? "")
    && many.refused.includes("a text's editors") && long.refused.length === 0,
    "a quote found still passes; where no issue is named, the mend asks for one and says what the design check's read left unanswered; comments past the pages read are a bound, not a refusal");
}
// a yes taken as obvious names the comment that holds the stand-in's verdict, and never one the floor keeps (pr-obvious.mjs; #1632)
{
  const verdict = "Taken as obvious: the trial fetches one pinned npm, https://github.com/o/r/issues/7#issuecomment-12";
  ok(obviousMend("## Readings taken\nNone", ["floor/security.md"]) === null && obviousMend(verdict, []) === null && obviousMend(verdict, null) === null,
    "no line asks nothing, and a line that links a comment passes where the pull request changes nothing that asks the owner's yes, or that cannot be read");
  ok(/links no comment\. Mend: link/.test(obviousMend("Taken as obvious: the trial fetches one pinned npm, #7", []) ?? "") && /links no comment/.test(obviousMend(`${verdict}\n  Taken as obvious: https://github.com/o/r/issues/7`, []) ?? ""),
    "a line that links no comment fails, an issue alone being no verdict, with its mend");
  ok(/changes floor\/security\.md, whose yes stays the owner's \(floor rule 14\)\. Mend:/.test(obviousMend(verdict, ["floor/security.md"]) ?? ""),
    "a line in a pull request that changes a file asking the owner's yes fails, naming it, with its mend");
  ok(["- Taken as obvious: #7", "**Taken as obvious:** #7", "1. `Taken as obvious:` #7"].every((l) => /links no comment/.test(obviousMend(l, []) ?? "")) && ["- **Taken as obvious:**", "* Taken as obvious:"].every((l) => /changes floor\/security\.md/.test(obviousMend(`${l} https://github.com/o/r/issues/7#issuecomment-12`, ["floor/security.md"]) ?? "")),
    "a line written as a list's item, in bold or as code is read as one");
}
process.exit(failed ? 1 : 0);
