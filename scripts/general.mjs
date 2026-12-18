// The core's rules fit any project ("Rules are written for any project" in AGENTS.md): fails the floor or a module that
// uses a word true only for some of the projects that take the core, such as one that assumes a game, its players or a
// live site. The words, with what to say instead, are its config's (scripts/general.json), which also names the files
// a word may stand in; a word a project finds untrue for it joins that list. One word is no part of the list: the login
// of the account the core is under (core-address.mjs), which the rules name only as the *owner's account*.
// A word may name folders it is not read in ("outside"), and be matched in its own case ("case"), as a model's name
// is, which stands in a tool's part alone (tasks/roles.md, "The rules name tiers, never a model"; #467).
// A model is named by its family alone, in a tool's part too: its version or id fails in each file the words are read in
// ("paths" below, so not AGENTS.md, core-changes/ or the starter kit's templates; tools/claude.md,
// "Name models by family alone"; core archive 81), which its entry's "why" says in place of the words' own reason.
// A word may also name folders ("added") whose dated records it reads only where a change adds a line, against the
// commit --base names: there the owner is never "he" or "his" in new text, while older records stay as they were
// (core archive 201). Binary evidence and lines quoting the owner's own words with ">" are left out. Without
// --base those folders are not read, and it says so.
// The config's second list, "phrases", is the phrases a rule may not use ("A rule is written to one pattern" in
// AGENTS.md; core archive 214), nor a brief (tasks/helpers.md, "A brief is written as a rule is"; core archive 229).
// It reports each one that stands in the files it names and in the Markdown files of the folders it names, a
// template's (.md.tmpl) included, so the starter kit's templates too. It fails one in a line a change adds against
// --base to any file there or under those folders, save a template of another kind (a workflow's) in a folder of
// templates, a line moved word for word and one quoted with ">" aside. A phrase in code marks (`clean`) is named, not
// used, and is not read. Without --base it only reports, and says so.
// This repository only, run by size.yml with the base. Reads only; git and Node's own modules.
//
//   node scripts/general.mjs scripts/general.json [--base <commit>]
import { isUtf8 } from "node:buffer";
import fs from "node:fs";
import path from "node:path";
import { OWNER } from "./core-address.mjs";
import { asText, parseBounded, reportRules } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { real, regular } from "./reading.mjs";
import { ownText } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { gitPath } from "./git-path.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

guard(import.meta.url); // (an error it does not catch fails with its mend: mend.mjs)

const links = new Set();
let found = 0;
// An input problem can follow a word violation or a link already found.
function badInput(message) {
  if (!found && !links.size) reportRules([]);
  console.log(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const at = args.indexOf("--base");
const baseRev = at >= 0 ? args[at + 1] : null;
// (a commit, never an option: git is asked whether it is one, and it stands after --end-of-options)
if (at >= 0 && (!/^[\w^~./][\w^~./-]*$/.test(baseRev ?? "") || (() => { try { gitExec(["rev-parse", "--verify", "--quiet", "--end-of-options", `${baseRev}^{commit}`], { stdio: "ignore" }); return false; } catch { return true; } })())) badInput(own`FAIL --base needs a commit of this repository, and "${baseRev ?? ""}" is none. Mend: fetch the base (git fetch origin main) and name its commit after --base`);
const configFile = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--base") ?? "scripts/general.json";
const configText = ownText(configFile, { linked: false });
if (configText === null) badInput(asText(own`FAIL the config ${configFile} is not here as a regular file. Mend: name the config's own file, scripts/general.json in the core`));
const config = parseBounded(configText);
// (each file and folder read only where it is a real one of the checkout's own, no link on its way, and each link met
// where the rules stand fails: reading.mjs)
const kindOf = p => { const kind = real(".", p); if (kind === "link") links.add(p); return kind; };
const filesIn = (dir, kinds) => kindOf(dir) !== "folder" ? [] : fs.readdirSync(dir).filter(f => kinds.test(f)).map(f => path.posix.join(dir, f)).filter(f => kindOf(f) === "file");
const linesOf = file => (regular(".", file) ?? "").split("\n");
const account = { pattern: OWNER.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&"), say: "the *owner's account*, or the repository's own address" };
const words = [...config.words, account].map(w => ({ re: new RegExp(w.pattern, w.case ? "u" : "iu"), say: w.say, why: w.why ?? "fits only some projects", outside: w.outside ?? [] }));
const exempt = new Set(config.exempt);
if (!config.words.length) badInput(own`FAIL the config's list \"words\" is empty, so the check would pass anything. Mend: put its words back in scripts/general.json`);
const files = config.paths
  .flatMap(dir => filesIn(dir, /\.md$/u))
  .filter(f => !exempt.has(f))
  .sort();
if (!files.length) badInput(own`FAIL no file of the floor or the modules was read (${config.paths.join(", ")}), so the check would pass anything. Mend: run it from the core's root, or name in the config's "paths" the folders that hold them`);

// The lines a change adds under the given files and folders, against the base: each line a hunk of git's own diff
// adds, counted by the hunk's own header (so no added line is taken for a file's), by its file and line number; one the
// same diff takes away elsewhere word for word is left out, a record moved and not written anew (each line taken away
// excuses one line added, so a second copy of a moved line is read as new).
function addedLines(where, { records = false } = {}) {
  // Force the diff even when a pull request sets -diff. For dated records, consult the committed bytes at each
  // side. With Git's NUL test alone, an otherwise valid UTF-8 record could be hidden by one byte.
  const maxBuffer = 1 << 28;
  const diff = gitExec(["-c", "core.quotePath=false", "diff", "--no-renames", "--no-ext-diff", "--no-textconv", "--text", "--no-color", ...(records ? ["--full-index"] : []), "-U0", "--end-of-options", baseRev, "HEAD", "--", ...where], { encoding: "utf8", maxBuffer });
  const blob = id => {
    if (/^0+$/u.test(id)) return Buffer.alloc(0);
    try { return gitExec(["cat-file", "blob", id], { maxBuffer }); }
    catch (error) {
      // A small edit to an oversized blob can still fit in the diff. Keep checking its hunks.
      if (error.code === "ENOBUFS") return null;
      throw error;
    }
  };
  const binary = bytes => bytes.subarray(0, 8000).includes(0) && !isUtf8(bytes);
  const lines = bytes => bytes.length ? bytes.toString("utf8").replace(/\n$/u, "").split("\n") : [];
  const added = [], removed = new Map();
  const remove = text => removed.set(text, (removed.get(text) ?? 0) + 1);
  let file = "", line = 0, plus = 0, minus = 0;
  let gitlink = false, replacement = null;
  for (const l of diff.split("\n")) {
    if (plus || minus) {
      if (l.startsWith("+") && plus) { if (replacement === null) added.push({ file, line: line++, text: l.slice(1) }); plus--; }
      else if (l.startsWith("-") && minus) { if (replacement === null) remove(l.slice(1)); minus--; }
      continue;
    }
    if (records) {
      if (l.startsWith("diff --git ")) { gitlink = false; replacement = null; }
      if (/^(?:new|deleted) file mode 160000$/u.test(l)) gitlink = true;
      const index = /^index ([a-f0-9]+)\.\.([a-f0-9]+)(?: ([0-7]{6}))?$/u.exec(l);
      if (index && !gitlink && index[3] !== "160000") {
        const oldBytes = blob(index[1]), newBytes = blob(index[2]);
        if (!oldBytes || !newBytes) continue;
        const oldBinary = binary(oldBytes), newBinary = binary(newBytes);
        // A binary side contributes no lines, even when bytes happen to match a line in a text replacement.
        if (oldBinary || newBinary) {
          if (!oldBinary) lines(oldBytes).forEach(remove);
          replacement = newBinary ? [] : lines(newBytes);
        }
      }
    }
    const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (hunk) { minus = hunk[1] === undefined ? 1 : Number(hunk[1]); line = Number(hunk[2]); plus = hunk[3] === undefined ? 1 : Number(hunk[3]); continue; }
    if (l.startsWith("+++ ")) {
      file = gitPath(l.slice(4)).replace(/^b\//, "");
      replacement?.forEach((text, i) => added.push({ file, line: i + 1, text }));
    }
  }
  return added.filter(a => { if (!removed.get(a.text)) return true; removed.set(a.text, removed.get(a.text) - 1); return false; });
}
const quoted = text => /^\s*>/.test(text);

for (const file of files) {
  linesOf(file).forEach((line, i) => {
    for (const { re, say, why, outside } of words) {
      if (outside.some(dir => file.startsWith(`${dir}/`))) continue;
      const hit = line.match(re);
      if (hit) { found++; console.log(asText(own`FAIL ${file}:${i + 1}: "${hit[0]}" ${why}. Mend: say ${say}`)); }
    }
  });
}
console.log(`${files.length} files of the floor and the modules read for ${words.length} words: ${found} found`);

for (const w of config.words.filter(w => w.added?.length)) {
  if (!baseRev) { console.log(`no --base given: the lines added under ${w.added.join(", ")} were not read`); continue; }
  const re = new RegExp(w.pattern, "iu");
  const added = addedLines(w.added, { records: true });
  for (const a of added) {
    const hit = quoted(a.text) ? null : a.text.match(re);
    if (hit) { found++; console.log(asText(own`FAIL ${a.file}:${a.line}: "${hit[0]}" in a line this change adds. Mend: say ${w.say}`)); }
  }
  console.log(`${added.length} lines added under ${w.added.join(", ")} since ${baseRev} read for "${w.pattern}"`);
}

// the phrases a rule may not use: each that stands reported, each in a line this change adds failed
const { paths: phrasePaths = [], list: phraseList = [] } = config.phrases ?? {};
if (!phraseList.length) badInput(own`FAIL the config's list of phrases a rule may not use is empty, so the check would pass anything. Mend: put its phrases back in scripts/general.json`);
const phrases = phraseList.map(p => ({ re: new RegExp(p.pattern, "iu"), say: p.say }));
const used = text => quoted(text) ? [] : phrases.map(p => ({ ...p, hit: text.replace(/`[^`]*`/gu, "").match(p.re) })).filter(p => p.hit);
const absent = phrasePaths.filter(p => kindOf(p) === null);
if (absent.length) badInput(own`FAIL the files and folders read for the phrases are not there: ${absent.join(", ")}. Mend: run it from the core's root, or name in the config's "phrases" the files that stand`);
const ruleFiles = phrasePaths.flatMap(p => kindOf(p) === "file" ? [p] : filesIn(p, /\.md(\.tmpl)?$/u)).sort();
if (!ruleFiles.length) badInput(own`FAIL no rule file was read for the phrases, so the check would pass anything. Mend: run it from the core's root, or name in the config's \"phrases\" the folders that hold the rules`);
const fresh = new Set();
let failedPhrases = 0, reported = 0;
if (baseRev) {
  // (a template of another kind is left out only under a folder of templates, one that holds a Markdown template)
  const kits = phrasePaths.filter(p => ruleFiles.some(f => f.startsWith(`${p}/`) && /\.md\.tmpl$/u.test(f)));
  const other = file => /\.tmpl$/u.test(file) && !/\.md\.tmpl$/u.test(file) && kits.some(k => file.startsWith(`${k}/`));
  for (const a of addedLines(phrasePaths).filter(a => !other(a.file))) {
    fresh.add(`${a.file}:${a.line}`);
    for (const { hit, say } of used(a.text)) { failedPhrases++; console.log(asText(own`FAIL ${a.file}:${a.line}: "${hit[0]}" in a rule or brief this change writes. Mend: ${say}`)); }
  }
} else console.log("no --base given: the phrases are only reported, none failed");
for (const file of ruleFiles) {
  linesOf(file).forEach((line, i) => {
    if (fresh.has(`${file}:${i + 1}`)) return;
    for (const { hit, say } of used(line)) { reported++; console.log(asText(`${file}:${i + 1}: "${hit[0]}" reported, standing before this change; ${say} (the audit brings it to the pattern, #259)`)); }
  });
}
console.log(`${ruleFiles.length} rule and brief files read for ${phrases.length} phrases neither may use: ${failedPhrases} in what this change writes, ${reported} standing`);
found += failedPhrases;
for (const l of [...links].sort()) { found++; console.log(asText(own`FAIL ${l} is a symbolic link where the rules stand, and is read as nothing. Mend: put the file or folder itself in its place, or take the link out`)); }
process.exit(found ? 1 : 0);
