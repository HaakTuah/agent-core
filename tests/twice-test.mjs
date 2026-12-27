// Tests what a project holds twice (scripts/twice.mjs; tasks/core-reading.md, "The reading asks what a project holds
// twice"; #1087): on a scratch project holding each kind exactly and nearly, with a scratch core of two commits fetched
// beside it, it lists each, corrects with --fix only what is exact (Markdown equal to the core's, at the copy or an
// earlier one, that no file names, taken out; the second of two calls the same in every input; a pointer to a file the
// core moved unchanged), lists the rest, code and a file another names among it, for the auditor and changes nothing of
// it, reads no dated record nor the core's part of a rule file, and run again finds nothing exact left. What --fix
// keeps: tests/twice-kept-test.mjs; the scratch core and project: scripts/twice-scratch.mjs. Node's own modules and
// git.
//
//   node tests/twice-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { closeness, unitsOf } from "../scripts/twice-text.mjs";
import { findings, projectOf, report, withoutJob } from "../scripts/twice.mjs";
import { untar } from "../scripts/releases.mjs";
import { root, scratchEnv, tally } from "../scripts/scratch-core.mjs";
import { A, FLOOR, GUIDE_OLD, LONE, NEAR, OTHER, RULE, SAFE, STALE_OLD, WORKFLOW, core, earlier, fetched, git, pin, project, run, tmp, write } from "../scripts/twice-scratch.mjs";

const { ok, done } = tally();

// The units of a text, and how close two read.
{
  const u = unitsOf(`# T\n\n${RULE}\n${NEAR}\n\nShort line.\n\n\`\`\`\n${OTHER}\n\`\`\`\n| ${OTHER} |\n`);
  ok(u.length === 2 && u[0].line === 3 && u[1].line === 4, "each list item and paragraph is a unit, by the line it starts on; a code block, a table and a short line are none", JSON.stringify(u.map(x => x.line)));
  ok(closeness(u[0], u[1]) >= 0.6 && closeness(u[0], unitsOf(OTHER)[0]) < 0.6, "a near-copy reads close, an unrelated paragraph does not");
}

// A job taken out only where what is left reads as the workflow did without it.
{
  const out = withoutJob(WORKFLOW, "two");
  ok(out && !out.includes("  two:") && out.includes("  three:") && out.includes("  after:"), "the second call goes, every other job stays", out);
  ok(withoutJob("jobs:\n  a: { uses: x }\n  b: { uses: x }\n", "c") === null, "a job that is not there is taken out of nothing");
}

// The findings on the project, with the core fetched.
{
  const dir = project("found");
  write(dir, { "core/notes/part/a": "", "core/notes/part/b": "", "SECURITY.inputs.md": LONE });
  const before = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8"), notes = fs.readFileSync(path.join(dir, "docs/notes.md"), "utf8");
  const p = projectOf(dir, { fetched: path.join(core, ".git"), since: earlier });
  ok([...p.copyFolders].filter(f => f.startsWith("notes")).join() === "notes,notes/part", "the copy lists shared folders once, parent first, without trailing slashes");
  const found = findings(p), line = re => found.find(f => re.test(f.line));
  const exact = found.filter(f => f.fix).map(f => f.line), close = found.filter(f => !f.fix).map(f => f.line);
  ok(line(/^docs\/quartz\.md is the core's docs\/quartz\.md at [0-9a-f]{7}, an earlier copy, byte for byte: no file names it, so it goes$/u)?.fix, "a file equal to one of an earlier copy, that no file names, goes", exact.join("\n"));
  ok(line(/^notes\/zephyr-notes\.md is the core's docs\/zephyr-notes\.md, byte for byte: no file names it, so it goes$/u)?.fix, "a file equal to one of the copy's, that no file names, goes", exact.join("\n"));
  const guide = line(/^docs\/guide\.md is the core's docs\/guide\.md at [0-9a-f]{7}, an earlier copy, byte for byte; (.+) name it, so it stays for the auditor$/u);
  ok(guide && !guide.fix && ["README.md", "CLAUDE.md", "docs/notes.md", "core/docs/ref.md", "core/docs/guide.md"].every(f => guide.line.includes(f)), "a file another file names stays, listed with each file that names it, the copy's among them", close.join("\n"));
  ok(["tools/a.mjs", "tools/b.mjs", "lib/a.mjs", "tools/c.mjs"].every(f => line(new RegExp(`^${f.replace(".", "\\.")} .*it is no Markdown, which may be run or found where it stands`, "u")) && !line(new RegExp(`^${f}`, "u")).fix), "code equal to the copy's is listed for the auditor, never taken out", close.join("\n"));
  ok(line(/the job two calls the core's copies\.yml, as \.github\/workflows\/own\.yml#one does, the same in every input: it goes/u)?.fix, "the second of two calls the same in every input goes");
  ok(line(/the job three calls/u) && !line(/the job three calls/u).fix, "a call with other inputs is listed, not corrected");
  ok(line(/^CLAUDE\.md:\d+ names core\/old\/place\.md, .*moved it unchanged to core\/new\/place\.md/u)?.fix, "a pointer to a file the core moved unchanged moves to where it stands");
  ok(line(/^CLAUDE\.md:\d+ names core\/gone\.md, which the copy does not hold$/u) && !line(/core\/gone\.md/u).fix, "a pointer to a file the core took out is listed");
  ok(line(/^SECURITY\.inputs\.md .*the floor's text or a safety rule/u) && !line(/^SECURITY\.inputs\.md/u).fix,
    "a rule 5 list stays even when it equals a file otherwise taken out");
  ok(line(/^SECURITY\.md:3 is a copy of core\/tasks\/x\.md:3, the core's text/u), "a rule that is a copy of the core's is listed for the auditor", close.join("\n"));
  ok(line(/^AGENTS\.md:3 reads close to core\/tasks\/x\.md:3 \(\d+% of its runs of words shared\), the core's text/u), "a rule that reads close to the core's is listed");
  ok(line(/^AGENTS\.md:7 is a copy of CLAUDE\.md:3, the project's own/u), "the same rule twice in the project's own files is listed");
  ok(!found.some(f => /AGENTS\.md:5\b|reports\/|AGENTS\.md:1[01]\b/u.test(f.line)), "a paragraph of its own, a dated record and the core's part of a rule file are not listed", found.map(f => f.line).join("\n"));
  ok(line(/^floor\/security\.md .*the floor's text or a safety rule/u) && !line(/^floor\/security\.md/u).fix && line(/^docs\/safe\.md .*the floor's text or a safety rule/u) && !line(/^docs\/safe\.md/u).fix, "the floor's text, and a file the project's AGENTS.md calls a safety rule, never go, even byte for byte", close.join("\n"));
  ok(line(/^docs\/extra\.md .*; \.github\/workflows\/core-made\.yml, .* name it, so it stays/u) && !line(/^docs\/extra\.md/u).fix, "a file a workflow of the core's names stays", close.join("\n"));
  ok(found.filter(f => f.fix).length === 5, "five are exact, the pointers moved counted one by one", exact.join("\n"));

  const fixed = run(dir, "--fix", ...fetched);
  ok(fixed.status === 0 && /Corrected, for a pull request of its own/u.test(fixed.stdout), "--fix says what it corrected", fixed.stdout + fixed.stderr);
  const read = f => fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), "utf8") : null;
  ok(read("docs/quartz.md") === null && read("notes/zephyr-notes.md") === null && read("tools/a.mjs") === A && read("lib/a.mjs") === A, "the files no file names went, and code stayed for the auditor");
  ok(read("docs/guide.md") === GUIDE_OLD && read("README.md").includes("[the guide](docs/guide.md)") && read("README.md").includes("core/new/place.md") && read("docs/notes.md") === notes, "a file named stays, and no pointer to it is moved", read("README.md") + read("docs/notes.md"));
  ok(read(".github/workflows/build.yml").includes("run: node tools/a.mjs") && read("run.mjs").includes(`from "./tools/a.mjs"`) && read("floor/security.md") === FLOOR && read("docs/safe.md") === SAFE, "what runs code still runs the project's; the floor and a safety rule stay", read(".github/workflows/build.yml"));
  ok(!read(".github/workflows/own.yml").includes("  two:") && read(".github/workflows/own.yml").includes("  three:"), "the second call went, the other stayed");
  ok(read("CLAUDE.md").includes("core/new/place.md") && read("CLAUDE.md").includes("core/gone.md") && read("CLAUDE.md").includes(" docs/guide.md."), "a pointer moved, one to a file gone stays", read("CLAUDE.md"));
  ok(read("AGENTS.md") === before && read("reports/2026-11-01.md").includes("core/gone.md"), "no rule's text and no dated record is changed");
  const again = run(dir, ...fetched);
  ok(!/Exact, which/u.test(again.stdout) && /For the auditor/u.test(again.stdout), "round trip for twice.mjs: run again it finds nothing exact left", again.stdout);
}

// Where git writes CRLF to the disk (core.autocrlf, as on Windows), the copy unpacked from the core's archive holds CRLF
// and the project's file LF: equal all the same, as git stores both (#1221).
{
  const dir = project("crlf"), note = path.join(dir, "core/docs/zephyr-notes.md");
  git(dir, "config", "core.autocrlf", "true");
  fs.writeFileSync(note, fs.readFileSync(note, "utf8").replace(/\r?\n/gu, "\r\n"));
  const found = findings(projectOf(dir)).filter(f => f.fix).map(f => f.line);
  ok(found.some(l => /^notes\/zephyr-notes\.md is the core's docs\/zephyr-notes\.md, byte for byte: no file names it, so it goes$/u.test(l)), "a file equal to one of the copy's as git stores both, the copy's with CRLF on the disk, goes", found.join("\n"));
}

// A name that opens with a quote is read as it stands, never as a quoted name git would read as another path's (#1221);
// Windows lets no file name hold a quote.
if (process.platform !== "win32") {
  const dir = project("quoted"), name = '"core\\057docs\\057zephyr-notes.md"x.md';
  fs.writeFileSync(path.join(dir, name), `${"Text of the project's own, unlike any of the core's. ".repeat(20)}\n`);
  git(dir, "add", "-A");
  const found = findings(projectOf(dir)).filter(f => f.fix).map(f => f.line);
  ok(!found.some(l => l.includes("x.md")), "a name that opens with a quote is not found equal to the file its quoted form names", found.join("\n"));
}

// Where git cannot hash a file (one gone since the copy was listed), the rest are hashed from the disk, and it is said.
{
  const dir = project("gone"), p = projectOf(dir), said = [], warn = console.error;
  for (const f of ["core/docs/zephyr-notes.md", "notes/zephyr-notes.md"]) fs.writeFileSync(path.join(dir, f), fs.readFileSync(path.join(dir, f), "utf8").replace(/\r\n/gu, "\n")); // (the disk's bytes alike, whatever line ends git writes)
  fs.rmSync(path.join(dir, "core", p.copyFiles.find(f => f !== "docs/zephyr-notes.md" && f.endsWith(".md"))));
  console.error = m => said.push(m);
  let found;
  try { found = findings(p).map(f => f.line); } finally { console.error = warn; }
  ok(said.some(m => /^The twice reading hashed \d+ files from the disk's bytes: git hash-object failed/u.test(m)) && found.some(l => l.startsWith("notes/zephyr-notes.md is the core's docs/zephyr-notes.md, byte for byte")), "where git cannot hash a file, the rest are hashed from the disk, and it is said", [...said, ...found].join("\n"));
}

// A path that held other content at an earlier release moves only as it moved from the old pin, and the command the
// report gives keeps the old pin, so --fix reads the same history.
{
  const hist = path.join(tmp, "hist-core");
  fs.mkdirSync(hist);
  git(hist, "init", "-q", "-b", "main");
  const [CA, CB] = ["first", "second"].map(w => `${`The ${w} content that stood at old/check.json, long enough to be told apart. `.repeat(3)}\n`);
  write(hist, { "old/check.json": CA }); git(hist, "add", "-A"); git(hist, "commit", "-qm", "release 1"); git(hist, "tag", "release-1");
  fs.mkdirSync(path.join(hist, "new")); fs.renameSync(path.join(hist, "old/check.json"), path.join(hist, "new/a.json"));
  write(hist, { "old/check.json": CB }); git(hist, "add", "-A"); git(hist, "commit", "-qm", "release 2"); git(hist, "tag", "release-2");
  const since = git(hist, "rev-parse", "HEAD");
  fs.renameSync(path.join(hist, "old/check.json"), path.join(hist, "new/b.json")); git(hist, "add", "-A"); git(hist, "commit", "-qm", "pin");
  const at = git(hist, "rev-parse", "HEAD"), dir = path.join(tmp, "hist");
  fs.mkdirSync(path.join(dir, "core"), { recursive: true });
  untar(path.join(dir, "core"), execFileSync("git", ["archive", at], { cwd: hist }));
  write(dir, { "core-manifest.md": `# The core manifest\n\nCore: ${CORE} at ${at}, copied whole under core/\n`, "CLAUDE.md": "# Claude\n\nIt reads core/old/check.json.\n" });
  git(dir, "init", "-q", "-b", "main"); git(dir, "add", "-A");
  const args = ["--fetched", path.join(hist, ".git"), "--since", since], r = run(dir, ...args);
  ok(/core\/old\/check\.json, .*moved it unchanged to core\/new\/b\.json/u.test(r.stdout), "a path moves as it moved from the old pin, not as an older release moved other content", r.stdout);
  ok(r.stdout.includes(`twice.mjs --fix --since ${since}\``), "the command the report gives keeps the old pin", r.stdout);
}

// A reusable checkout must establish its own history, even with no release tags.
{
  const dir = project("reused"), page = path.join(dir, "notes/zephyr-notes.md");
  const pointer = () => fs.readFileSync(path.join(dir, "CLAUDE.md"), "utf8");
  const shallow = path.join(core, ".git", "shallow");
  fs.writeFileSync(shallow, pin + "\n");
  try {
    const held = run(dir, "--fix", ...fetched);
    ok(held.status === 0 && /Mend: .*histor.*try again/u.test(held.stdout) && held.stdout.includes(earlier.slice(0, 7))
      && held.stdout.includes("the job two taken out") && fs.existsSync(page) && pointer().includes("core/old/place.md"),
      "unverified history allows independent findings and the job correction alone");
  } finally { fs.unlinkSync(shallow); }
  const retry = run(dir, "--fix", ...fetched);
  ok(retry.status === 0 && !fs.existsSync(page) && pointer().includes("core/new/place.md"),
    "restoring the same checkout restores verified corrections");
}

// The explicit pin remains readable even when the release's ancestry cannot be verified.
{
  const dir = project("missing-main");
  // Only a release identifies the old pin's ordinary Markdown as protected text.
  write(core, { "floor/topic.md": STALE_OLD });
  git(core, "add", "-A"); git(core, "commit", "-qm", "protected"); git(core, "tag", "release-1");
  const kept = () => fs.existsSync(path.join(dir, "docs/quartz.md")) && fs.readFileSync(path.join(dir, "docs/quartz.md"), "utf8") === STALE_OLD;
  const ordinary = path.join(dir, "notes/zephyr-notes.md");
  const intact = run(dir, ...fetched);
  ok(intact.status === 0 && /docs\/quartz\.md is .*the floor's text/u.test(intact.stdout), "a release can protect an earlier file that otherwise goes");
  git(core, "branch", "-m", "other");
  const r = run(dir, ...fetched);
  ok(r.status === 0 && r.stdout.includes(`docs/quartz.md is the core's docs/quartz.md at ${earlier.slice(0, 7)}, an earlier copy, byte for byte`),
    "an unreadable release history leaves the independent --since comparison intact");
  ok(r.stdout.includes("history of release-1") && r.stdout.includes("Mend:"), "the report identifies the missing release comparison and how to retry");
  const interrupted = run(dir, "--fix", ...fetched);
  ok(interrupted.status === 0 && kept() && fs.existsSync(ordinary) && !/docs\/quartz\.md is .*so it goes/u.test(r.stdout),
    "without the release comparison neither the old match nor a current match authorises deletion");
  const claude = path.join(dir, "CLAUDE.md");
  ok(fs.readFileSync(claude, "utf8").includes("core/old/place.md") && interrupted.stdout.includes("the job two taken out"),
    "a missing comparison holds pointer moves while an exact workflow correction remains independent");
  git(core, "branch", "-m", "main");
  const retry = run(dir, "--fix", ...fetched);
  ok(retry.status === 0 && kept() && !fs.existsSync(ordinary) && /docs\/quartz\.md is .*the floor's text/u.test(retry.stdout),
    "with history restored --fix keeps the protected bytes and removes the ordinary duplicate");
  ok(fs.readFileSync(claude, "utf8").includes("core/new/place.md"), "the retry can move the verified pointer");
}

// Follow the actual command offered for an independent job. The current copy alone
// would allow a deletion that the requested pin vetoes.
{
  const dir = project("retry"), page = path.join(dir, "notes/zephyr-notes.md");
  write(core, { "floor/topic.md": LONE });
  git(core, "commit", "-qam", "protect the current page");
  const since = git(core, "rev-parse", "HEAD");
  const scripts = path.join(dir, "core/scripts"), missing = path.join(tmp, "missing");
  fs.renameSync(scripts, `${scripts}-fixture`);
  fs.symlinkSync(path.join(root, "scripts"), scripts, "junction");
  const read = (repo, ...args) => spawnSync(process.execPath, args,
    { cwd: dir, encoding: "utf8", env: scratchEnv(repo, tmp) });
  const lost = read(missing, "core/scripts/twice.mjs", "--since", since);
  const offer = /`node (core\/scripts\/twice\.mjs --fix[^`]*)`/u.exec(lost.stdout)?.[1];
  ok(lost.status === 0 && lost.stdout.includes("could not be fetched") && offer === `core/scripts/twice.mjs --fix --since ${since}`,
    "a failed fetch keeps the requested pin on the offered workflow repair", offer);
  const held = offer && read(missing, ...offer.split(" "));
  ok(held?.status === 0 && held.stdout.includes("the job two taken out") && held.stdout.includes("could not be fetched")
    && fs.existsSync(page), "the offered command still withholds deletion offline and repairs the independent job", held?.stdout);
  const retry = offer && read(core, ...offer.split(" "));
  ok(retry?.status === 0 && /zephyr-notes\.md is .*the floor's text/u.test(retry.stdout)
    && fs.existsSync(page), "following the offered command fetches again and keeps the protected file", retry?.stdout);
  const more = report(Array(41).fill({ line: "match", fix: null }), "core/", null, false, since);
  ok(more.includes(`--all --since ${since}`), "the auditor's continuation also keeps the pin");
  git(core, "tag", "release-2");
  const releases = run(project("releases"), "--fetched", path.join(core, ".git"));
  ok(releases.stdout.includes(`--fix --since ${pin}`), "a sync without an old pin still offers to fetch the releases again");
}

{
  for (const args of [["--since"], ["--fetched", path.join(core, ".git"), "--since", "bad-pin"]]) {
    const dir = project(`bad-pin-${args.length}`);
    const r = run(dir, "--fix", ...args);
    ok(r.status === 0 && r.stdout.includes("Mend:") && !r.stdout.includes("bad-pin") && !r.stdout.includes("twice.mjs --fix")
      && fs.existsSync(path.join(dir, "notes/zephyr-notes.md")), "a missing or invalid pin never becomes a current-only repair", r.stdout);
  }
}

// Without the core fetched: what an earlier copy held is not found, and a pointer to a path left is listed alone.
{
  const dir = project("unfetched");
  const r = run(dir);
  ok(r.status === 0 && !/docs\/guide\.md is the core's/u.test(r.stdout) && /core\/old\/place\.md, which the copy does not hold\n/u.test(`${r.stdout}\n`), "with nothing fetched, nothing of an earlier copy is read, and a pointer to a path left is listed", r.stdout);
}

// The core's own repository holds no copy: nothing is read.
{
  const r = run(root);
  ok(r.status === 0 && /No copy of the core stands here/u.test(r.stdout), "in the core's own repository it reads nothing", r.stdout);
  ok(report([], "core/") .endsWith("nothing the scripts read."), "a project with nothing found says so");
}

done("what a project holds twice");
