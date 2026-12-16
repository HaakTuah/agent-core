// Exact bytes in a description (scripts/pr-figures.mjs, #1968). The host's merge has the pull request's head as its
// second parent. A reading on this checkout's HEAD below compares with git's blobs and the roles' own size check.
// Run by the core's tests workflow (.github/workflows/tests.yml). Hostile cases in hostile-pr-text-test.mjs.
//
//   node tests/pr-figures-test.mjs
import { gitSync } from "../scripts/git-entry.mjs";
import { counted as bytesOf } from "../scripts/file-size.mjs";
import { mended } from "../scripts/mend.mjs";
import { FIGURES_SINCE, figuresAsked } from "../scripts/pr-description.mjs";
import { counts, figures } from "../scripts/pr-figures.mjs";
import { ownLines } from "../scripts/pr-form.mjs";
import { tree } from "../scripts/read-total.mjs";
import { AGENTS, CAPS, PROJECT, counted } from "../scripts/size.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };
const copy = "export const FIGURES_SINCE";
ok(figuresAsked(FIGURES_SINCE, copy) && !figuresAsked("2026-12-11T23:59:59Z", copy) && !figuresAsked(FIGURES_SINCE, "older") && !figuresAsked(FIGURES_SINCE, null), "only a pull request opened since the base held the check");
const check = { figures: true }, core = args => ({ status: 0, stdout: args.includes("roles") ? "roles\nfloor/security.md\n" : "" });
const elsewhere = ownLines(".", "`x` is 0 bytes.", check, () => ({ status: 0, stdout: "" }));
const here = ownLines(".", "No figure.", check, core);
ok(!elsewhere.mends.length && elsewhere.said[0]?.includes("no core's own repository") && !here.mends.length && here.said[0]?.includes("0 checked") && !ownLines(".", "", {}, core).said.length, "in the core alone, and only where asked, a check even where there are no counts");

const files = new Map([["a/x", 1001], ["b/x", 0], ["y", 1]]);
const roles = new Map([["reviewer", { bytes: 47398, cap: 48128 }], ["stand-in", { bytes: 40, cap: 50 }]]);
roles.set(PROJECT.what, { bytes: 38896, cap: 38912 });
const read = () => ({ files, roles, split: 20480 });
const cited = body => figures(body, read);
const good = (body, n) => { const r = cited(body); return r.count === n && r.mend === null; };
const bad = (body, detail) => { const r = cited(body); return r.mend?.includes(detail) && mended(`FAIL ${r.mend}`); };

ok(good("- `a/x` is 1,001 bytes. `b/x` (0 bytes).\r\n1. `y`: 1 byte.", 3), "a list, two files with the same leaf, two sentences, zero, one and thousands");
ok(bad("`y` is 1 byte.\r\n\r`a/x` is now 1,002 bytes.", "line 3 of the description gives a wrong count for a/x: the head has 1001 bytes"), "a stale file count after a true one says where and what stands");
ok(good("The reviewer's start is at 47,398 of 48,128 bytes. The stand-in’s start is now 40 bytes here.", 2), "both forms of apostrophe, a cap before the unit, and no cap");
const bare = "`a/x` under the split mark (1,001 bytes of 20,480)";
ok(good(bare + ".", 1) && bad(bare.replace("001", "002") + " here.", "1001 bytes of 20480")
  && good(bare + " on main.", 0) && good(bare.replace("001", "002") + " at `abc1234`.", 0),
  "a comparison with the split mark checks a head claim only after reading what follows the closing parenthesis");
const split = "The change fits, which keeps `a/x` under the split mark (1,001 bytes of 20,480; the rest stays).";
ok(good(split.replace(").", ") on the base."), 0), "a note inside the parentheses does not hide a qualification outside");
ok(good(split, 1) && bad(split.replace("under", "past"), "1001 bytes of 20480") && bad(split.replace("20,480", "20,481"), "1001 bytes of 20480") && bad(split.replace("001", "002"), "1001 bytes of 20480"), "the file's size, mark and side of the mark (#2433)");
ok(good("The new item fits what every role reads at its start: the reviewer's is at 47,398 bytes of 48,128.", 1) && bad("What every role reads at its start: the reviewer's is at 47,397 bytes.", "47398 bytes"), "a role named after the subject it shares (#2383)");
const report = "A check. `node scripts/size.mjs` gives the reviewer's start at 47,398 bytes of 48,128 on this branch, the newest main merged in.";
ok(good(report, 1) && bad(report.replace("47,398", "47,276"), "the head has 47398 bytes of 48128") && bad(report.replace("48,128", "48,127"), "the head has 47398 bytes of 48128"), "the form of #2426, its total stale and its cap alone stale");
ok(bad("The stand-in's start is 49 bytes.", "40 bytes") && bad("The stand-in's start is 40 of 49 bytes.", "40 bytes of 50"), "a wrong total with no cap, and the cap alone wrong before the unit");
const room = "The size marks leave a project builder's start 16 bytes after it.";
ok(good(room, 1) && bad(room.replace("16", "14"), "38896 bytes of 38912") && good(room.replace("leave", "left"), 0), "the space the size marks leave (#2349), leaving a dated record alone");
// A qualification can be part of the subject, a parenthesis or the end of the sentence (#2643).
const stale = bare.replace("1,001", "999");
const outside = [
  "At `abc1234`, that saves a byte, which keeps " + stale + ".",
  "On main, the change fits, which keeps " + stale + ".",
  stale.replace(")", "; on main)."),
  split.replace("the rest stays", "at `abc1234`"),
  "On main this fits what every role reads at its start: the reviewer's is at 47,397 bytes.",
  room.replace("16 bytes after it.", "14 bytes after it, on main."),
  room.replace("16 bytes after it.", "14 bytes after it; at `abc1234`."),
  "`a/x` is 999 bytes; on main.",
  "The reviewer's start is at 47,397 bytes; on the base.",
  report.replace("the newest main merged in", "at `abc1234`"),
];
for (const sentence of outside) {
  ok(figures(sentence, () => null).mend === null, "no head lookup for " + sentence);
}
ok(bad(outside[0] + " `y` is 2 bytes.", "the head has 1 byte."), "a qualified comparison leaves a later head claim to check");
const choice = "- **The choice stands in a file of its own from the start** (`roles/shared/how-to-work.md`, \"Split by meaning\"), which keeps "
  + bare.replace(")", "; the refusals' words stand in the choice's file).");
ok(good(choice, 1) && bad(choice.replace("1,001", "999"), "1001 bytes of 20480"), "the split comparison with its rule citation and file note (#2433)");
ok(good(report.replace("the newest main", "`main`'s newest commit"), 1), "the report with the merge note of #2426");
const historical = ["`a/x` was 99 bytes.", "`a/x` is 99 bytes on main.", "At abc1234, `a/x` is 99 bytes.", "The reviewer's start is 3 bytes more.", "The reviewer's start is about 3 bytes.", "The reviewer's start is 3 KB.", "Session so far: 23 answers.", "33 alerts to file.", "In a project, the reviewer's start is 1 byte."].join("\n");
ok(good(historical, 0) && figures(historical, () => null).mend === null, "dated, relative, rounded, volatile and project figures cost no git call");
ok(good("`x` is 999 bytes. The writer's start is 8 bytes.", 0), "no guessed paths or roles");
let calls = 0;
const more = figures("`a/x` is 1001 bytes.\n".repeat(500), starts => { calls++; return starts ? null : read(); });
ok(calls === 1 && more.count === 500 && !more.mend, "one listing for many counts and no start read for a file alone");
const unread = figures("`a/x` is 4 bytes.", () => null);
ok(unread.mend?.includes("both parents") && mended(`FAIL ${unread.mend}`) && figures("The reviewer's start is 2 bytes.", () => { throw new Error("unreadable"); }).mend === unread.mend, "a count with no answer fails with its mend");

// A change on the base alone can leave the merge with a different definition of a start. Compare the two
// revisions without running either one's code on the other's data. The listing and definitions here are invented.
const from = (changed, status = 1) => {
  const git = args => {
    if (args[0] === "ls-tree") return { status: 0, stdout: "100644 blob aaaa 1\ty\0" };
    if (args.slice(0, 5).join(" ") !== "diff --quiet HEAD^2 HEAD --") throw new Error("wrong revisions");
    return { status: args.includes(changed) ? status : 0 };
  };
  return starts => counts(starts, "HEAD^2", git, () => ({ read: file => {
    if (file !== ".github/sizes.json") throw new Error("a different start must not be measured");
    return "{}";
  } }));
};
for (const file of ["project-start", "kit-skills", "reading", "size", "file-size", "read-total"]) {
  const changed = from(`scripts/${file}.mjs`), note = figures(room + "\n`y` is 1 byte.", changed);
  ok(note.count === 1 && !note.mend && note.note?.includes("head and merge differ") && figures(room + "\n`y` is 3 bytes.", changed).mend?.includes("the head has 1 byte."),
    `a base change to ${file} leaves starts to review explicitly and still checks each file`);
}
ok(figures(room, from("scripts/project-start.mjs", 128)).mend === unread.mend, "a failed comparison of the measuring files fails the check");

// Read git independently of the listing. Changes in a working tree must not change a commit's file sizes.
const got = counts(true, "HEAD"), blob = file => gitSync(["show", `HEAD:${file}`], {}).stdout;
const incomplete = counts(true, "HEAD", gitSync, rev => {
  const t = tree(rev);
  return { ...t, read: file => file === "setup/template/AGENTS.md.tmpl" ? null : t.read(file) };
});
const missing = figures("`AGENTS.md` is " + blob("AGENTS.md").length + " bytes. " + room, () => incomplete);
ok(incomplete && !incomplete.changed && !incomplete.roles.has(PROJECT.what) && missing.count === 1 && missing.mend === unread.mend,
  "a valid file count cannot hide an unreadable project start when the measuring files match");

// A failed read of an existing skill or hook must not silently shrink the total. Keep the rest of the real tree.
const snapshot = tree("HEAD");
const withInput = overrides => counts(true, "HEAD", gitSync, () => ({ ...snapshot, ...overrides }));
for (const file of ["scripts/work-saved.sh", "tasks/tests.md"]) {
  const partial = withInput({ read: f => f === file ? null : snapshot.read(f) });
  ok(got.files.has(file) && figures(room, () => partial).mend === unread.mend,
    `a failed read of the listed ${file} refuses the project balance instead of comparing a partial total`);
}
const reviewer = "The reviewer's start is 1 byte.";
const short = withInput({ size: f => f === "AGENTS.md" ? null : snapshot.size(f) });
ok(figures(reviewer, () => short).mend === unread.mend, "a failed size read of a listed start file cannot reduce the role total");
const noFolders = withInput({ list: () => [] });
ok(noFolders?.roles.get(PROJECT.what)?.bytes === got.roles.get(PROJECT.what).bytes,
  "the recursive listing supplies the skills even if a separate directory read would return nothing");
ok(figures(reviewer, () => noFolders).mend?.includes("the head has " + got.roles.get("reviewer").bytes + " bytes"),
  "the listed reviewer cannot disappear after an empty directory read");
ok(figures(reviewer, starts => counts(starts, "HEAD", () => ({ status: 0, stdout: "" }))).mend === unread.mend,
  "an empty listing is no evidence of an unknown role");
const listedWithout = file => args => {
  const r = gitSync(args, { encoding: "utf8", maxBuffer: 1 << 22 });
  if (args[0] !== "ls-tree") return r;
  return { ...r, stdout: r.stdout.split("\0").filter(entry => !entry.endsWith("\t" + file)).join("\0") };
};
const noEntry = counts(true, "HEAD", listedWithout("AGENTS.md"), () => snapshot);
ok(noEntry?.roles.get("reviewer")?.cap === CAPS.reviewer && !noEntry.files.has("AGENTS.md"),
  "a genuinely absent entry contributes neither a file nor a share of the cap");
ok(counts(false, "HEAD", () => ({ status: 0, stdout: "100644 blob aaaa BAD\ty\0" })) === null,
  "a regular file whose size Git could not determine makes the listing unreadable");
ok(got?.files.get("AGENTS.md") === blob("AGENTS.md").length && !got.files.has("scripts"), "the listed size is the byte length at the commit, and a directory has no size");
const start = counted("reviewer").reduce((sum, f) => sum + bytesOf(blob(f)), 0);
ok(got?.roles.get("reviewer")?.bytes === start && got.roles.get("reviewer").cap === CAPS.reviewer + AGENTS.mark, "the same bytes as size.mjs counts for the reviewer, its cap with the entry's share");
ok(got?.roles.get(PROJECT.what)?.cap === PROJECT.mark && got.roles.get(PROJECT.what).bytes > 0 && got.split > 0, "the project builder's own count and mark, and the split mark");
ok(counts(false, "--help") === null && counts(false, "HEAD:roles") === null, "an option or path is no revision");
process.exitCode = failed ? 1 : 0;
