// Tests the entry-files check (entry-files.mjs; tasks/tools.md, "One door in"): on small texts made here, then as it
// runs, in a scratch repository and on the starter kit's templates and the core's own entry files. Its tests workflow
// runs it on every pull request here. Git and Node's own modules.
//
//   node tests/entry-files-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ENTRY, lacking, verdict } from "../scripts/entry-files.mjs";
import { yamlMark } from "../scripts/parse-yaml.mjs";
import { LONGEST } from "../scripts/yaml-keys.mjs";
import { mended } from "../scripts/mend.mjs";
import { followLinks, ruleFiles } from "../scripts/rule-files.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what) => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(root, "scripts/entry-files.mjs"), SCRIPT_URL = pathToFileURL(SCRIPT).href;
const reader = files => f => (f in files ? files[f] : null);
const AGENTS = "# p\n\nRead these (Claude Code imports them):\n\n@core-manifest.md\n@core/floor/security.md\n\nMore text, `core/tasks/roles.md` named in passing.\n";
const KIRO = "---\ninclusion: always\n---\n#[[file:core-manifest.md]]\n#[[file:core/floor/security.md]]\n";
const AG = "---\ntrigger: always_on\n---\n@[m](../../core-manifest.md)\n@[s](../../core/floor/security.md)\n";

ok(lacking(reader({ "AGENTS.md": AGENTS, "CLAUDE.md": "@AGENTS.md\n@core/tools/claude.md\n", ".kiro/steering/core.md": KIRO, ".agents/rules/core.md": AG })).length === 0,
  "entry files that pull in each file AGENTS.md names, each in its tool's form, lack nothing");
const ranged = lacking(reader({ "AGENTS.md": AGENTS, ".kiro/steering/core.md": KIRO.replace("security.md]]", "security.md:1]]") }));
ok(ranged.length === 1 && ranged[0].missing.join() === "core/floor/security.md", "a Kiro include with a line range pulls in part of a file, so the file is still lacking");
ok(lacking(reader({ "AGENTS.md": AGENTS })).length === 0 && lacking(reader({ "CLAUDE.md": "x" })).length === 0,
  "an entry file the project does not hold, or a project with no AGENTS.md, is not looked for");
// (the one walk the base and the work tree read a link by, on a tree of links given as { path: text })
const walk = (links, f, folder = () => true) => followLinks(f, p => p in links, p => links[p] ?? null, folder);
ok(walk({ "a": "b/c", "b": "d" }, "a/e") === "d/c/e" && walk({ "a": "/etc" }, "a") === null && walk({ "a": "a" }, "a") === null && walk({ "a": "../x" }, "a") === null
  && walk({ "x": "d/e" }, "x/../y") === "d/y" && walk({}, "f/../y", p => p !== "f") === null && walk({}, "f/", p => p !== "f") === null,
  "one walk follows each link from its own folder, steps back by a `..` from the folder a link reached, refuses to step through a part that is no folder, and refuses one written from a root, one that climbs out and a loop past 40");
let l = lacking(reader({ "AGENTS.md": AGENTS, "CLAUDE.md": "@core-manifest.md\n" }));
ok(l.length === 1 && l[0].file === "CLAUDE.md" && l[0].missing.join() === "core/floor/security.md",
  "a CLAUDE.md that imports neither AGENTS.md nor each of its files lacks the one it leaves out");
l = lacking(reader({ "AGENTS.md": AGENTS, ".kiro/steering/core.md": "#[[file:core-manifest.md]]\n#[[file:core/tasks/roles.md]]\n" }));
ok(l.length === 1 && l[0].missing.join() === "core/floor/security.md", "a file named in passing is no @ line, and a steering file that leaves one out lacks it");
l = lacking(reader({ "AGENTS.md": AGENTS, ".agents/rules/core.md": "---\ntrigger: always_on\n---\n@[m](core-manifest.md)\n@[s](../../core/floor/security.md)\n" }));
ok(l.length === 1 && l[0].missing.join() === "core-manifest.md", "an Antigravity rule's path is read from the rule's own folder, so one written from the root lacks it");
l = lacking(reader({ "AGENTS.md": AGENTS, ".kiro/steering/core.md": "@core-manifest.md\n@core/floor/security.md\n" }));
ok(l.length === 1 && l[0].missing.length === 2, "a line in another tool's form pulls in nothing");

l = lacking(reader({ "AGENTS.md": AGENTS, ".kiro/steering/core.md": KIRO.replace("inclusion: always", "inclusion: manual"), ".agents/rules/core.md": AG.replace("always_on", "model_decision") }));
ok(l.length === 2 && l.every(x => x.off && x.off.includes("Mend:")), "an entry file its tool would not load at every start, by its front matter, is said so, with the key to set");
ok(lacking(reader({ "AGENTS.md": AGENTS, ".kiro/steering/core.md": "#[[file:core-manifest.md]]\n#[[file:core/floor/security.md]]\n" })).length === 0
  && lacking(reader({ "AGENTS.md": AGENTS, ".agents/rules/core.md": AG.replace("---\ntrigger: always_on\n---\n", "") })).length === 1,
  "a steering file with no front matter loads always, as Kiro's documentation says; an Antigravity rule with none does not");
l = lacking(reader({ "AGENTS.md": AGENTS, ".kiro/steering/core.md": "#[[file:core-manifest.md]]\n```\n#[[file:core/floor/security.md]]\n```\n<!-- #[[file:core/floor/security.md]] -->\n" }));
ok(l.length === 1 && l[0].missing.join() === "core/floor/security.md", "a line inside a fenced block or an HTML comment pulls in nothing");
// (#1584: the key read as YAML reads it, whatever form states it, and a failure where it cannot be told)
const kiro = fm => lacking(reader({ "AGENTS.md": AGENTS, ".kiro/steering/core.md": KIRO.replace("---\ninclusion: always\n---\n", fm) }));
const ag = fm => lacking(reader({ "AGENTS.md": AGENTS, ".agents/rules/core.md": AG.replace("---\ntrigger: always_on\n---\n", fm) }));
// (the key that decides is sure only as the line key: word, which every reader of lines and of YAML reads alike)
const keyLined = (x, key) => x.length === 1 && x[0].off.includes(`its ${key} is not written once as the line ${key}: <a word>`) && x[0].off.includes(`Mend: write ${key} once, as the line ${key}: <a word>`) && mended(`FAIL: ${x[0].off}`);
ok(["---\ninclusion : manual\n---\n", "---\n\"inclusion\": manual\n---\n", "---\n'inclusion': manual\n---\n", "---\r\ninclusion: manual # x\r\n---\r\n", "---\ninclusion : always\n---\n", "---\n\"inclusion\": \"always\"\n---\n"]
  .every(fm => keyLined(kiro(fm), "inclusion"))
  && ["---\ntrigger : always_on\n---\n", "---\n\"trigger\": always_on\n---\n", "---\ntrigger: \"always_on\"\n---\n", "---\ntrigger: always_on # x\n---\n", "---\n\"trigger\": 'always_on' # x\n---\n"].every(fm => keyLined(ag(fm), "trigger")),
  "a deciding key with a space before its colon, quoted, or with a comment or quotes after its value, fails as unsure, its mend to write it as key: word, since a reader of lines would not read it as YAML does");
ok(["---\ninclusion: >-\n  always\n---\n", "---\ndescription: |\n  inclusion: manual\n---\n", "---\ninclusion: always\ndescription: |\n  inclusion: manual\n---\n"].every(fm => keyLined(kiro(fm), "inclusion"))
  && ["---\ntrigger: >-\n  always_on\n---\n", "---\ntrigger: always_on\ndescription: |\n  trigger: manual\n---\n"].every(fm => keyLined(ag(fm), "trigger")),
  "a deciding key whose value is a block, or a line that names it inside another key's block value, fails as unsure for either tool");
ok(["---\n{inclusion: manual}\n---\n", "---\n\"incl\\u0075sion\": manual\n---\n", "---\n  inclusion: manual\n---\n", "---\ninclusion: |\n  manual\n---\n", "---\ninclusion: always\n  manual\n---\n", "---\n? inclusion\n: manual\n---\n", "---\na: &w always\ninclusion: *w\n---\n", "---\ninclusion: always\ninclusion: always\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("cannot be read for certain") && mended(`FAIL: ${x[0].off}`); })
  && ["---\n{trigger: always_on}\n---\n", "---\n\"trig\\u0067er\": always_on\n---\n"].every(fm => keyLined(ag(fm), "trigger")),
  "a flow mapping, an escape in a key, a root indented, a block or a value on two lines, a complex key, an alias and a key given twice each fail as unsure; where YAML finds the key on no line of the sure form, it is unsure too");
ok(["---\r\ninclusion: manual\r\n---\r\n", "---\ndescription: \"set inclusion: manual by hand\"\ninclusion: manual\n---\n"].every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes('inclusion is "manual"'); })
  && ["---\r\ntrigger: always_on\r\n---\r\n", "---\ntriggers: x\ndescription: >\n  two\n  lines\ntrigger: always_on\n---\n"].every(fm => ag(fm).length === 0)
  && ["---\ndescription: >\n  two\n  lines\ninclusion: always\n---\n", "---\n\"description\" : 'a'\ninclusion: always\n---\n"].every(fm => kiro(fm).length === 0),
  "the deciding key as key: word reads, broken by CRLF too, while the other keys are read as YAML reads them, a quoted key or a folded value among them, and a key that only starts with its name, or the name inside a value, is no other line naming it");
ok(["---\ninclusion: always\ninclusion: manual\n---\n", "---\ninclusion: always\n\"inclusion\": manual\n---\n", "---\nx: &a {inclusion: manual}\n<<: *a\n---\n", "---\ninclusion:\n---\n", "---\ninclusion: *a\n---\n",
  "---\ninclusion: manual\n", "--- x\ninclusion: manual\n---\n", "\n---\ninclusion: manual\n---\n", "---\ninclusion:manual\n---\n", "---\n- inclusion: manual\n---\n", "---\n--- # c\ninclusion: manual\n---\n", "---\ninclusion: manual\n...\n---\n", "---\n# x\rinclusion: manual\n---\n", "---\n# x\u2028inclusion: manual\n---\n", "---\n# a\x0cinclusion: manual\n---\n", "---\n# a\x1cinclusion: manual\n---\n", "\x1c---\ninclusion: manual\n---\n", "\u0085---\ninclusion: manual\n---\n", "# T --- x\n\ntext\n\n---\ninclusion: manual\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("cannot be read for certain") && mended(`FAIL: ${x[0].off}`); })
  && ["---\ntrigger: always_on\ntrigger: manual\n---\n", "---\n--- !!map\ntrigger: always_on\n---\n", "---\n----: 1\ntrigger: always_on\n---\n", "---\nx: \"a\r---\r\"\ntrigger: always_on\n---\n", "---\nx: \"a\u2029...\u2029\"\ntrigger: always_on\n---\n", "---\nx: \"a\u0085\"\ntrigger: always_on\n---\n", "---\nd: |\n  ---\ntrigger: always_on\n---\n", "---\nd: a\n ---\ntrigger: always_on\n---\n", "---\n# a\x0b---\ntrigger: always_on\n---\n", "---\nd: |\n  \x1e---\ntrigger: always_on\n---\n", "---\nd: |\n  \u00a0---\ntrigger: always_on\n---\n", "---\nd: a\n  \u3000---\ntrigger: always_on\n---\n"].every(fm => ag(fm).length === 1),
  "front matter whose key cannot be told for certain (a key given twice, a merge key, a value that is no text, an alias to nothing, no closing ---, more than --- on its first line or anything before it, a line among it that some readers end it at, a line break but LF or CRLF, no mapping) fails, with its mend");
ok(["---\ninclusion: !foo always\n---\n", "---\n__proto__: {inclusion: manual}\ninclusion: always\n---\n", "---\nconstructor: x\ninclusion: always\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("cannot be read for certain") && mended(`FAIL: ${x[0].off}`); })
  && ag("---\ntrigger: !foo always_on\n---\n").length === 1,
  "so does one whose readers may differ: a tag the core schema does not resolve, or a key every object already has");
ok(["---\na: &k inclusion\n*k : manual\ninclusion: always\n---\n", "---\n? {inclusion: x}\n: manual\ninclusion: always\n---\n", "---\n1: x\ninclusion: always\n---\n", "---\n: manual\ninclusion: always\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("cannot be read for certain") && x[0].off.includes("key not text") && x[0].off.includes("Mend: write its front matter plainly") && mended(`FAIL: ${x[0].off}`); })
  && kiro("---\na: &k inclusion\n*k : manual\ninclusion: always\n---\n")[0].off.includes("key not text at line 2, column 1")
  && ["---\ndescription: a --- b ... c\ninclusion: always\n---\n", "---\ndescription: >\n  a\n  b --- c\ninclusion: always\n---\n", "---\ndescription: |\n  ... more\ninclusion: always\n---\n", "---\ndescription: \"caf\u00e9, \u6f22\u5b57\"\ninclusion: always\n---\n"].every(fm => kiro(fm).length === 0)
  && ["---\na: &k trigger\n*k : manual\ntrigger: always_on\n---\n", "---\na: &k trigger\n*k : always_on\n---\n"]
    .every(fm => { const x = ag(fm); return x.length === 1 && x[0].off.includes("key not text") && mended(`FAIL: ${x[0].off}`); }),
  "and one with a key that is no text (an alias, which can give a key twice past the check of one, a mapping, a number or none), for either tool's key, its place named, while front matter with --- or ... inside a line reads");
const under = body => kiro(`---\ninclusion: always\n${body}\n---\n`);
ok(["d: a # c", "d: 'a' # c", "d: ?a", "d: :a", "d: |2\n   a", "d: x\n  - a", "d: |\n  a\n# c"].every(b => { const x = under(b); return x.length === 1 && x[0].off.includes("is not of the plain form's lines") && mended(`FAIL: ${x[0].off}`); })
  && under("a:\n  - p\nb:\n    - q").length === 0
  && (() => { try { yamlMark("a".repeat(LONGEST + 1)); return false; } catch (e) { return /longer than/u.test(e.message); } })(),
  "a comment after a value, a plain value that starts with ? or :, a block with an indentation indicator, a list under a plain value and a line at the line's start after a block's are each not of the plain form's lines, while two lists each at an indent of its own read; a text past LONGEST is never lexed");
ok(["---\na:\n  - inclusion: manual\n---\n", "---\na:\n  \"inclusion\": manual\n---\n", "---\ninclusion:  always\n---\n", "---\ninclusion: always\na:\n  ? inclusion\n---\n"].every(fm => keyLined(kiro(fm), "inclusion"))
  && ["---\na: {inclusion: manual}\n---\n", "---\na:\n  {inclusion: manual}\n---\n", "---\na: [inclusion, manual]\ninclusion: always\n---\n"].every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("cannot be read for certain") && mended(`FAIL: ${x[0].off}`); })
  && kiro("---\ndescription: \"x inclusion: manual\"\ninclusion: always\n---\n").length === 0,
  "a line that starts with the deciding key past a list's mark, a quote or indentation, or the key with two spaces after its colon, is unsure, its mend to write it as key: word; the key in a flow collection is unsure too, while the key inside a quoted value names it on no line");
ok(["---\ntrigger: always_on\nd:\n  : x\n---\n", "---\ntrigger: always_on\nd:\n  a:\n  :\n---\n", "---\ntrigger: always_on\nd: [x,?]\n---\n", "---\ntrigger: always_on\nd:\n  1: x\n---\n", "---\ntrigger: always_on\nd:\n  '': x\n---\n"]
  .concat(["---\ntrigger: always_on\nd: 'x''\n---\n", "---\ntrigger: always_on\nd: \"x\\\"\n---\n", "---\ntrigger: always_on\nd: \"a \\\" b\"\n---\n", "---\ntrigger: always_on\nd: 'a\n  b'\n---\n", "---\ntrigger: always_on\nd: a\n  b\n---\n", "---\ntrigger: always_on\nd:\n  e: f\n---\n", "---\ntrigger: always_on\nd:\n  - a\n   - b\n---\n", "---\ntrigger: always_on\nd:\n- a\n---\n", "---\ntrigger: always_on\nd: a:\n---\n", "---\ntrigger: always_on\nd: `a`\n---\n", "---\ntrigger: always_on\nd: |x\n  a\n---\n", "---\ntrigger: always_on\nd: -a\n---\n", "---\ntrigger: always_on\nd:\n  - [a]\n---\n"])
  .every(fm => { const x = ag(fm); return x.length === 1 && x[0].off.includes("cannot be read for certain") && mended(`FAIL: ${x[0].off}`); })
  && ag("---\ntrigger: always_on\nd: 'it''s'\ne: 'x'''\nf: \"a 'b' c\"\ng: a-b, c/d.e\nglobs:\n  - \"*.ts\"\n  - src/x\n---\n").length === 0,
  "a key left out, empty or no text below the top, a nested mapping, a quoted text not closed on its line or with a backslash in double quotes, a plain value run onto a second line or starting with an indicator, and a list unindented, indented unalike or of no plain value, fail as unsure; quoted text closed, a doubled quote inside single quotes, and a list of plain or quoted values read");
ok(["---\n[inclusion]: manual\n---\n", "---\n? [inclusion]\n: manual\n---\n", "---\ninclusion: always\n[inclusion]: manual\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("key not text") && mended(`FAIL: ${x[0].off}`); })
  && ["---\n!!omap [inclusion: manual]\n---\n", "---\n!!set {inclusion}\n---\n"]
    .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("no mapping of keys") && mended(`FAIL: ${x[0].off}`); })
  && ["---\n[trigger]: always_on\n---\n", "---\n!!omap [trigger: always_on]\n---\n", "---\n!!set {trigger}\n---\n"].every(fm => ag(fm).length === 1),
  "a list as a key, and an ordered map or a set as the whole, which other readers read as the key, fail as unsure; for an Antigravity rule, where an unread trigger fails already, they fail too");
ok(["\uFEFF---\ninclusion: always\n---\n", "\uFEFF---\r\ninclusion: always\r\n---\r\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("a byte-order mark stands before its first ---") && x[0].off.includes("not even a byte-order mark") && mended(`FAIL: ${x[0].off}`); })
  && ag("\uFEFF---\ntrigger: always_on\n---\n").length === 1,
  "front matter after a byte-order mark, as an editor on Windows may save it, fails for either tool, its mend to save the file without one");
ok(["--- \ninclusion: always\n---\n", "---\t\ninclusion: always\n---\n", "---\ninclusion: always\n--- \n", "---\ninclusion: always\n---\t\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && /its (first|closing) line is more than ---/.test(x[0].off) && mended(`FAIL: ${x[0].off}`); })
  && ["--- \ntrigger: always_on\n---\n", "---\ntrigger: always_on\n---\t\n"].every(fm => ag(fm).length === 1),
  "a space or tab after either --- fails for either tool, as no plain form");
ok(["= yaml =\ninclusion: manual\n= yaml =\n", "\uFEFF= yaml =\ninclusion: manual\n= yaml =\n", "# T = yaml = x\n\n= yaml =\ninclusion: manual\n= yaml =\n", "= yaml =\r\ninclusion: manual\r\n...\r\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("holds = yaml =") && mended(`FAIL: ${x[0].off}`); })
  && ag("= yaml =\ntrigger: always_on\n= yaml =\n").length === 1
  && ["+++\ninclusion = \"manual\"\n+++\n", "\uFEFF +++\ninclusion = \"manual\"\n+++\n", "+++\rinclusion = \"manual\"\r+++\r\n# x\n", "+++ \ninclusion = \"manual\"\n+++\n", "\x1c+++\ninclusion = \"manual\"\n+++\n", "+++ toml\ninclusion = \"manual\"\n+++\n"].every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("starts with +++") && mended(`FAIL: ${x[0].off}`); })
  && ["# The yaml = sign\n\ntext\n", "# A\n\n= yaml =\ninclusion: manual\n= yaml =\n"].every(fm => kiro(fm).length === 0),
  "a first line that holds = yaml =, or starts with +++, other fences some readers start front matter at, fails for either tool; one that only names yaml, or = yaml = past the first line, reads as no front matter");
ok(["\uFFFD---\ninclusion: manual\n---\n", "\uFFFD\uFFFD-\0-\0-\0\n\0i\0n\0", "---\ndescription: a\uFFFDb\ninclusion: always\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("cannot be read for certain") && mended(`FAIL: ${x[0].off}`); })
  && kiro("---\ninclusion: always\ndescription: a\u200db\n---\n")[0]?.off.includes("(U+200D, on the file's line 3)"),
  "a byte that is no UTF-8 before or among the front matter, or a file in another encoding, fails; a character not allowed is named, with its line");
ok(["---\ninclusion: always\n... x\n---\n", "---\ninclusion: always\n...\tx\n---\n", "---\ninclusion: always\n... \n---\n", "---\ninclusion: always\n...x: 1\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("starts with ...") && mended(`FAIL: ${x[0].off}`); })
  && ag("---\ntrigger: always_on\n... x\n---\n").length === 1
  && kiro("---\ndescription: |\n  ...more\ninclusion: always\n---\n").length === 0,
  "a line among it that starts with ... at its start, whatever follows, fails for either tool; an indented ... with more after it reads");
ok([" ---\ninclusion: manual\n---\n", "\n\n---\ninclusion: manual\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("something stands before its first ---") && mended(`FAIL: ${x[0].off}`); })
  && kiro("# Rules\n\n---\n\nmore\n").length === 0
  && kiro("---\nconstructor: x\ninclusion: always\n---\n")[0]?.off.includes("none every object already has"),
  "one or more blanks before the first --- fail, while a --- in a file's body, past its first line, opens no front matter; the mend names keys every object has");
ok(["---\ninclusion: always\n  ...\n---\n", "---\ninclusion: always\n  ... \n---\n", "---\ninclusion: always\n\t...\t\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("starts with --- or is ...") && mended(`FAIL: ${x[0].off}`); }),
  "an indented line among it that is ... alone, spaces or tabs after it or not, fails");
ok([Buffer.from("---\ninclusion: manual\n---\n", "utf16le").toString("utf8"), "# a\0b\n\ntext\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("holds a NUL or a byte that is no UTF-8") && mended(`FAIL: ${x[0].off}`); })
  && kiro("# R\uFFFDgles\n\ntext\n")[0]?.off.includes("Mend: save the file as UTF-8"),
  "a file in UTF-16 with no byte-order mark, a NUL in the first line, or a first line in another encoding fails, its mend to save the file as UTF-8");
ok(kiro("\uFEFF ---\ninclusion: always\n---\n")[0]?.off.includes("a byte-order mark stands before its first ---")
  && kiro("\u200b---\ninclusion: always\n---\n")[0]?.off.includes("something stands before its first --- (U+200B)")
  && kiro("---\ninclusion: always\ndescription: a\x0cb\n---\n")[0]?.off.includes("(U+000C, on the file's line 3)"),
  "a byte-order mark before blanks and the first --- is named as one, and what else stands before it, or a character not allowed among it, is named by its code point");
ok(["{\n\"inclusion\": \"manual\"\n}\n", "}\n\"inclusion\": \"manual\"\n{\n", " { \n\"inclusion\": \"manual\"\n}\n", "\n{\n\"inclusion\": \"manual\"\n}\n", " \n\t\r\n}\n\"inclusion\": \"manual\"\n{\n", "\n\n{\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("its first line, past any blank ones, is { or }") && mended(`FAIL: ${x[0].off}`); })
  && ag("\n{\n\"trigger\": \"manual\"\n}\n").length === 1 && ["# A { b }\n\ntext\n", "\n{ a }\n\ntext\n", "# A\n{\n\"inclusion\": \"manual\"\n}\n"].every(fm => kiro(fm).length === 0),
  "a first line of { or }, blank lines before it or not, which JSON front matter opens at for some readers, fails for either tool; one that only holds a brace, or a brace past the first line that is not blank, reads as no front matter");
ok(["---\n---\n", "---\n\n---\n", "---\r\n\r\n---\r\n", "---\n \t\n\n---\n# T\n\n---\ninclusion: manual\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("it is empty, which some readers do not end at its closing ---") && mended(`FAIL: ${x[0].off}`); })
  && ag("---\n---\ntrigger: manual\n---\n").length === 1,
  "front matter with no line but blank ones, which some readers read on past into the body, fails as unsure for either tool");
ok(["---\ninclusion: always\nd: !!str x\n---\n", "---\ninclusion: always\nn: !!int 1\n---\n", "---\ninclusion: always\nm: !!map {a: 1}\n---\n", "---\n!!map\ninclusion: always\n---\n", "---\ninclusion: always\na: &x 1\n---\n", "---\ninclusion: always\na: &x 1\nb: *x\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && /it holds (a tag|an anchor) \((!!|&)/u.test(x[0].off) && x[0].off.includes("Mend: write its front matter plainly") && mended(`FAIL: ${x[0].off}`); })
  && ag("---\ntrigger: always_on\nd: !!str x\n---\n").length === 1
  && ["---\ninclusion: always\nd: \"!!str &x *y\"\n---\n", "---\ninclusion: always\nd: a!b&c*d\n---\n"].every(fm => kiro(fm).length === 0)
  && kiro("---\ninclusion: always\nd: =\n---\n")[0]?.off.includes("a value = alone") && ag("---\ntrigger: always_on\nd: =\n---\n").length === 1 && kiro("---\ninclusion: always\nd: \"=\"\n---\n").length === 0,
  "a tag, even one the core schema resolves, an anchor or alias, on any key, and a value = alone, fail as unsure for either tool, as the mend says; the same marks inside a quoted value or a word read");
ok(["---\n# only a comment\n---\n", "---\n# c\ninclusion: always\n---\n", "---\ninclusion: always\n# c\n---\n", "---\ninclusion: always\n? a\n---\n", "---\ninclusion: always\na.b: c\n---\n", "---\n\ninclusion: always\n---\n", "---\ninclusion: always\n#+key: x\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("is not of the plain form's lines") && x[0].off.includes("no comment, flow mapping or list, nested mapping") && mended(`FAIL: ${x[0].off}`); })
  && kiro("---\n# c\ninclusion: always\n---\n")[0].off.includes("the file's line 2 is not")
  && ag("---\ntrigger: always_on\n# c\n---\n").length === 1
  && ["---\ninclusion: always\n\"d\" : |\n  a\n\n  # b\nlist:\n  - x\n\n  - 'y'\nd2: z\ne: >-\n  f\n---\n", "---\ninclusion: always\nd:\n---\n"].every(fm => kiro(fm).length === 0),
  "a line among the front matter that is not of the plain form's lines (a comment, a complex key, a key that is no word, a blank first line) fails as unsure for either tool, its line named; a quoted key, a block, an indented list, and an empty value read");
ok(["---\ninclusion: always\nd:\tx\n---\n", "---\ninclusion: always\nd\t: x\n---\n", "---\ninclusion: always\nd: x \t\n---\n", "---\ninclusion: always\nd: a\t# c\n---\n", "---\ninclusion: always\nd:\n \tx\n---\n", "---\ninclusion: always\nd: a\n  \tb\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("it holds a tab outside quotes") && x[0].off.includes("tabs only inside quotes") && mended(`FAIL: ${x[0].off}`); })
  && ag("---\ntrigger: always_on\nd:\tx\n---\n").length === 1 && ["---\ninclusion: always\nd: 'a\t#'\n---\n", "---\ninclusion: always\nd: \"a\tb\"\n---\n"].every(fm => kiro(fm).length === 0),
  "a tab outside quotes, which some readers refuse, fails as unsure for either tool, while one inside quotes reads");
ok(["---\ninclusion: always\nd: 2001-02-30\n---\n", "---\ninclusion: always\nd: 2001-01-01\n---\n", "---\ninclusion: always\nd:\n  - 2001-02-30\n---\n", "---\ninclusion: always\nd: [2001-02-30]\n---\n", "---\ninclusion: always\nd: 0b_\n---\n", "---\ninclusion: always\nd: 0o17\n---\n", "---\ninclusion: always\nd: yes\n---\n", "---\ninclusion: always\non: x\n---\n", "---\ninclusion: always\nYes: x\n---\n", "---\ninclusion: always\nd: 1:20\n---\n", "---\ninclusion: always\nd: 2001-12-14 21:59:43.10 +99:99\n---\n"]
  .every(fm => { const x = kiro(fm); return x.length === 1 && x[0].off.includes("reads otherwise to readers of YAML 1.1") && x[0].off.includes("a date, a number in another base, yes, no, on or off only in quotes") && mended(`FAIL: ${x[0].off}`); })
  && ag("---\ntrigger: always_on\nd: 2001-02-30\n---\n").length === 1
  && ["---\ninclusion: always\nd: <<\n---\n", "---\ninclusion: always\nd: =\n---\n"].every(fm => kiro(fm)[0]?.off.includes("alone, which readers of YAML 1.1 take for a type"))
  && ["---\ninclusion: always\nd: \"2001-02-30\"\nm: 1\ne: '0b_'\nf: 'on'\n---\n"].every(fm => kiro(fm).length === 0)
  && kiro(`---\ninclusion: always\nd: &${"a".repeat(100)} x\n---\n`)[0]?.off.includes(`(&${"a".repeat(39)}…)`),
  "a value or key that YAML 1.1 reads otherwise (a date, a number in another base, yes, on), and << or = alone as a value, fail as unsure for either tool, while the same quoted, and a plain number, read; a long mark is shown cut short");
ok(["---\nInclusion: manual\ninclusion: always\n---\n", "---\nINCLUSION: manual\n---\n"].every(fm => keyLined(kiro(fm), "inclusion"))
  && keyLined(ag("---\nTrigger: manual\ntrigger: always_on\n---\n"), "trigger"),
  "a line that names the deciding key in another case, which a reader that ignores case reads as the key, fails as unsure for either tool");
{
  // (timed by the child's own limit: a run past 5 seconds is stopped, and fails the case)
  const code = `import { lacking } from ${JSON.stringify(SCRIPT_URL)};
const many = n => "---\\n" + Array.from({ length: n }, (_, i) => "k" + i + ": 1").join("\\n") + "\\ninclusion: always\\n---\\n#[[file:a.md]]\\n";
const read = t => lacking(f => (f === "AGENTS.md" ? "@a.md\\n" : f === ".kiro/steering/core.md" ? t : null));
const nest = "---\\ninclusion: always\\nx: " + "[".repeat(1900) + "]".repeat(1900) + "\\n---\\n#[[file:a.md]]\\n";
const aliases = "---\\ninclusion: always\\na: &a [1, 2]\\nb: [" + Array(1300).fill("*a").join(",") + "]\\n---\\n#[[file:a.md]]\\n";
console.log(JSON.stringify([many(380).length, read(many(380)), read(many(600)), [nest, aliases].map(t => t.length < 4096 && read(t).length)]));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8", timeout: 5000 });
  let got = null; try { got = JSON.parse(r.stdout); } catch { /* said below */ }
  ok(r.status === 0 && got && got[0] < 4096 && got[1].length === 0 && got[2].length === 1 && got[2][0].off.includes("longer than 4096 characters") && got[2][0].off.includes("Mend: cut the front matter to under 4096 characters") && mended(`FAIL: ${got[2][0].off}`)
    && got[3].every(n => n === 1),
    "front matter is read up to 4096 characters, within 5 seconds, the forms that cost the YAML reader most (nesting, aliases) among it, and one past that fails, with a mend that cuts it", `${r.stdout}${r.stderr}${r.error ?? ""}`);
}
const v0 = verdict(reader({ "AGENTS.md": AGENTS, ".kiro/steering/core.md": KIRO.replace("inclusion: always", "inclusion: manual") }));
ok(v0.fails.length === 1 && v0.fails[0].includes("is not loaded at a session's start") && mended(`FAIL: ${v0.fails[0]}`), "its failure says so, with the mend");

const head = reader({ "AGENTS.md": `${AGENTS}@core/roles/shared/git.md\n`, ".kiro/steering/core.md": "#[[file:core-manifest.md]]\n" });
const base = reader({ "AGENTS.md": AGENTS, ".kiro/steering/core.md": "#[[file:core-manifest.md]]\n" });

let v = verdict(head, base);
ok(v.fails.length === 1 && v.fails[0].includes("core/roles/shared/git.md") && v.notes.length === 1 && v.notes[0].includes("core/floor/security.md"),
  "against a base, only what the pull request leaves out fails; what the base already lacked is noted (nothing locks a project)");
const reads = new Map(), counted = Object.assign(f => { reads.set(f, (reads.get(f) ?? 0) + 1); return base(f); }, { held: () => true });
const many = Array.from({ length: 50 }, (_, i) => `@core/roles/shared/x${i}.md\n`).join("");
v = verdict(reader({ "AGENTS.md": `${AGENTS}${many}`, ".kiro/steering/core.md": "#[[file:core-manifest.md]]\n" }), counted);
ok(v.fails.length === 50 && v.fails[49].includes("x49.md") && Math.max(...reads.values()) <= 2,
  "against a base it held, each file there is read at most twice however many imports the head lacks, since each read is a call to git", JSON.stringify([...reads]));
v = verdict(head);
ok(v.fails.length === 2 && v.notes.length === 0, "with no base, as in the core's own repository, everything fails");
ok(v.fails.every(f => f.includes("Mend: add the line #[[file:")), "each failure names the line to add, in the tool's own form");
const added = ENTRY.find(e => e.file === ".agents/rules/core.md").line("core/roles/shared/git.md");
ok(lacking(reader({ "AGENTS.md": `${AGENTS}@core/roles/shared/git.md\n`, ".agents/rules/core.md": `${AG}${added}\n` })).length === 0, "the line a mend names is one the check then reads");

// as it runs: in a scratch repository, a failure with its mend; against its base, a note and a pass
const dir = scratchDir("entry-files-");
const git = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const write = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
const run = (env = {}) => {
  try { return { status: 0, out: execFileSync(process.execPath, [SCRIPT], { cwd: dir, encoding: "utf8", env: { ...process.env, ENTRY_BASE: "", ...env }, stdio: ["ignore", "pipe", "pipe"] }) }; }
  catch (e) { return { status: e.status, out: `${e.stdout}${e.stderr}` }; }
};
try {
  git("init", "-q"); git("config", "user.email", "x@example.invalid"); git("config", "user.name", "x"); git("config", "commit.gpgsign", "false");
  // (links on: where they are off, as Git for Windows often sets them, git keeps a file once committed as a link a link
  // whatever stands there later, so a base the cases below write as a regular file would hold a link of its text, #2041)
  git("config", "core.symlinks", "true");
  write("AGENTS.md", AGENTS); write(".kiro/steering/core.md", "#[[file:core-manifest.md]]\n"); git("add", "-A"); git("commit", "-qm", "base");
  let r = run();
  ok(r.status === 0 && r.out.includes("note") && r.out.includes("#[[file:core/floor/security.md]]"), "run in a project with no base, as on a push to main, a steering file that lacks one is noted and fails nothing");
  const own = (() => { try { return { status: 0, out: execFileSync(process.execPath, [SCRIPT, "--core"], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) }; } catch (e) { return { status: e.status, out: `${e.stdout}${e.stderr}` }; } })();
  ok(own.status === 1 && mended(own.out) && own.out.includes("#[[file:core/floor/security.md]]"), "run as the core's own (--core), it fails, saying its mend");
  r = run({ ENTRY_BASE: "HEAD" });
  ok(r.status === 0 && r.out.includes("note") && r.out.includes("core/floor/security.md"), "run against a base that lacked it too, it is noted and passes");
  write("AGENTS.md", `${AGENTS}@core/roles/shared/git.md\n`);
  r = run({ ENTRY_BASE: "HEAD" });
  ok(r.status === 1 && mended(r.out) && r.out.includes("#[[file:core/roles/shared/git.md]]"), "against its base, a file the pull request adds to AGENTS.md and to no entry file fails, saying its mend");
  write("AGENTS.md", AGENTS);
  write(".kiro/steering/core.md", KIRO);
  ok(run().status === 0, "once the line is added, it passes");
  // (an entry file the base held as a link inside the project reads there as the file it leads to, as the work tree's)
  git("add", "-A"); git("commit", "-qm", "kiro");
  fs.symlinkSync("AGENTS.md", path.join(dir, "CLAUDE.md")); git("add", "-A"); git("commit", "-qm", "linked");
  ok(run({ ENTRY_BASE: "HEAD" }).status === 0, "a tracked link inside the project reads as the file it leads to, at the base and in the work tree alike");
  fs.rmSync(path.join(dir, "CLAUDE.md")); write("CLAUDE.md", "@core-manifest.md\n");
  r = run({ ENTRY_BASE: "HEAD" });
  ok(r.status === 1 && r.out.includes("FAIL") && r.out.includes("@core/floor/security.md"), "against a base that held it as a link, an entry file that now pulls in less fails");
  const away = path.join(path.dirname(dir), `${path.basename(dir)}-away.md`);
  fs.writeFileSync(away, "@elsewhere.md\n");
  try {
    const swap = (f, make) => { fs.rmSync(path.join(dir, f), { recursive: true, force: true }); make(path.join(dir, f)); };
    const refused = what => { const res = run({ ENTRY_BASE: "HEAD" }); ok(res.status === 1 && mended(res.out) && res.out.includes("stands here but is not read"), what); };
    swap("CLAUDE.md", f => fs.symlinkSync(away, f));
    refused("against a base that read it, an entry file that is a link leading out of the project fails, saying its mend");
    r = run();
    ok(r.status === 0 && r.out.includes("note") && r.out.includes("stands here but is not read"), "with no base, the same is noted and fails nothing");
    swap("CLAUDE.md", f => fs.symlinkSync("nowhere.md", f));
    refused("so does one that is a link leading nowhere");
    swap("CLAUDE.md", f => fs.writeFileSync(f, `@AGENTS.md\n${"x".repeat(1 << 20)}\n`));
    refused("and one past the bound");
    swap("CLAUDE.md", f => fs.symlinkSync("AGENTS.md", f));
    ok(run({ ENTRY_BASE: "HEAD" }).status === 0, "once it is again what the base held, it passes");
    swap("AGENTS.md", f => fs.symlinkSync(away, f));
    refused("and AGENTS.md as a link leading out of the project fails too");
    // (what the base held: a file past the bound, nothing, or a file behind a folder that is a link)
    const commit = what => { git("add", "-A"); git("commit", "-qm", what); };
    swap("AGENTS.md", f => fs.writeFileSync(f, AGENTS));
    swap("CLAUDE.md", f => fs.writeFileSync(f, `@AGENTS.md\n${"x".repeat(1 << 20)}\n`)); commit("past the bound");
    r = run({ ENTRY_BASE: "HEAD" });
    ok(r.status === 0 && r.out.includes("note") && r.out.includes("stands here but is not read"), "against a base that held it past the bound too, an entry file past the bound is noted and fails nothing");
    swap("CLAUDE.md", f => fs.symlinkSync("nowhere.md", f)); commit("a link that leads nowhere");
    r = run({ ENTRY_BASE: "HEAD" });
    ok(r.status === 0 && r.out.includes("note") && r.out.includes("stands here but is not read"), "against a base that held the same link leading nowhere, it is noted and fails nothing");
    swap("CLAUDE.md", f => fs.writeFileSync(f, "@AGENTS.md\n")); commit("within the bound");
    write(".agents/rules/.keep", ""); swap(".agents/rules/core.md", f => fs.symlinkSync("nowhere.md", f));
    refused("against a base that held nothing there, an entry file the pull request adds as a link leading nowhere fails, saying its mend");
    swap(".agents/rules/core.md", f => fs.writeFileSync(f, AG)); commit("antigravity");
    for (const [up, file] of [[".kiro", ".kiro/steering/core.md"], [".kiro/steering", ".kiro/steering/core.md"], [".agents", ".agents/rules/core.md"]]) {
      const kept = fs.readFileSync(path.join(dir, file), "utf8");
      swap(up, f => fs.symlinkSync("nowhere", f));
      refused(`against a base that read it, ${file} behind ${up} made a link leading nowhere fails, saying its mend`);
      fs.rmSync(path.join(dir, up)); write(file, kept);
    }
    ok(run({ ENTRY_BASE: "HEAD" }).status === 0, "once each folder is again what the base held, it passes");
    write("docs/ag2/rules/core.md", AG); swap(".agents", f => fs.symlinkSync(path.join(dir, "docs/ag2"), f));
    refused("against a base that read it, an entry file behind a folder made a link written from the machine's root fails, saying its mend");
    swap(".agents", () => write(".agents/rules/core.md", AG)); fs.rmSync(path.join(dir, "docs/ag2"), { recursive: true });
    swap("CLAUDE.md", f => fs.symlinkSync(`../${path.basename(dir)}/AGENTS.md`, f));
    refused("and so does an entry file made a link that climbs above the project's root, whatever it leads to");
    swap("CLAUDE.md", f => fs.writeFileSync(f, "@AGENTS.md\n"));
    ok(run({ ENTRY_BASE: "HEAD" }).status === 0, "once each is again what the base held, it passes");
    // (a base that held a link leading nowhere by a longer way: through a second link, or through a part that is not there)
    write("z/.keep", "");
    // (whether the system reads a `..` in a link's text by its spelling, as Windows does, rather than from the folder
    // the link before it reached: there the two cases marked so reach a folder or file that stands, and nothing is unread)
    const bySpelling = (() => { const p = path.join(dir, "probe"); fs.symlinkSync("nothere/..", p); try { return fs.existsSync(p); } finally { fs.rmSync(p, { force: true }); } })();
    for (const [what, made, spelt = false] of [
      ["CLAUDE.md led through a second link to a folder lacking the file", () => { swap("CLAUDE.md", f => fs.symlinkSync("x/c.md", f)); fs.symlinkSync("z", path.join(dir, "x")); }],
      [".agents led through a second link to a folder lacking the rest", () => { swap(".agents", f => fs.symlinkSync("x/y", f)); fs.symlinkSync("z", path.join(dir, "x")); }],
      [".agents led up out of a folder that is not there", () => swap(".agents", f => fs.symlinkSync("w/..", f)), true],
      ...["AGENTS.md/", "AGENTS.md/.", "README.md/../AGENTS.md", "nothere/../AGENTS.md"].map(to => [`CLAUDE.md led through a part that is no folder (${to})`, () => { write("README.md", "x\n"); swap("CLAUDE.md", f => fs.symlinkSync(to, f)); }]),
      ["CLAUDE.md led through a link and back up from the folder it reached, which lacks the file", () => { swap("CLAUDE.md", f => fs.symlinkSync("x/../AGENTS.md", f)); write("docs/d/.keep", ""); fs.symlinkSync("docs/d", path.join(dir, "x")); }, true],
    ]) {
      made(); commit(what);
      r = run({ ENTRY_BASE: "HEAD" });
      ok(r.status === 0 && (spelt && bySpelling ? !r.out.includes("note") && !r.out.includes("stands here but is not read") : r.out.includes("note") && r.out.includes("stands here but is not read")), `against a base where ${what}, left so, it is noted and fails nothing${spelt ? " (where the system reads its `..` by its spelling, it reaches what stands, and nothing is noted or fails)" : ""}`);
      fs.rmSync(path.join(dir, "x"), { force: true }); swap("CLAUDE.md", f => fs.writeFileSync(f, "@AGENTS.md\n")); swap(".agents", () => write(".agents/rules/core.md", AG)); commit(`${what}, undone`);
    }
    // (a link through a folder link, then back up from the folder it reached, to a file there: read as the system reads it)
    write("docs/d/.keep", ""); write("docs/A2.md", "@AGENTS.md\n"); fs.symlinkSync("docs/d", path.join(dir, "x")); swap("CLAUDE.md", f => fs.symlinkSync("x/../A2.md", f)); commit("CLAUDE.md through a folder link and up");
    // (where the system reads the `..` by its spelling, as Windows does, the work tree reads nothing there that the base
    // read, and the check rightly fails, saying so)
    const readsThere = (() => { try { return fs.readFileSync(path.join(dir, "CLAUDE.md"), "utf8") === "@AGENTS.md\n"; } catch { return false; } })();
    r = run({ ENTRY_BASE: "HEAD" });
    ok(readsThere ? r.status === 0 && !r.out.includes("note") && !r.out.includes("stands here but is not read") : r.status === 1 && r.out.includes("stands here but is not read"), "against a base that held an entry file as a link through a folder link and back up from the folder it reached, left so, it is read and passes where the system reads it so, and fails, saying so, where it reads the `..` by its spelling");
    fs.rmSync(path.join(dir, "x")); swap("CLAUDE.md", f => fs.writeFileSync(f, "@AGENTS.md\n")); commit("CLAUDE.md through a folder link and up, undone");
    const awayDir = `${away}.d`;
    fs.mkdirSync(path.join(awayDir, "rules"), { recursive: true }); fs.writeFileSync(path.join(awayDir, "rules/core.md"), AG);
    swap(".agents", f => fs.symlinkSync(awayDir, f)); commit("antigravity's folder elsewhere");
    r = run({ ENTRY_BASE: "HEAD" });
    ok(r.status === 0 && r.out.includes("note") && r.out.includes(".agents/rules/core.md stands here but is not read"), "against a base that held the same folder as a link leading out of the project, it is noted and fails nothing");
    write("docs/ag/.keep", ""); swap(".agents", f => fs.symlinkSync("docs/ag", f)); commit("antigravity's folder inside");
    write("docs/ag/rules/.keep", ""); fs.symlinkSync("nowhere.md", path.join(dir, "docs/ag/rules/core.md"));
    refused("against a base whose folder on the way was a link to a folder that held nothing there, an entry file added as a link leading nowhere fails, saying its mend");
    fs.rmSync(path.join(dir, "docs/ag/rules"), { recursive: true });
    swap(".kiro", f => fs.symlinkSync("nowhere", f)); commit("kiro's folder a link leading nowhere");
    r = run({ ENTRY_BASE: "HEAD" });
    ok(r.status === 0 && r.out.includes("note") && r.out.includes(".kiro/steering/core.md stands here but is not read"), "against a base that held the same folder as a link leading nowhere, it is noted and fails nothing");
  } finally { fs.rmSync(away, { force: true }); fs.rmSync(`${away}.d`, { recursive: true, force: true }); }
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

// (a base that held a file it did not read, past the bound or behind a submodule, and an AGENTS.md read in neither)
const un = scratchDir("entry-files-unread-");
try {
  const g = (...a) => execFileSync("git", a, { cwd: un, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const put = (f, t) => { fs.rmSync(path.join(un, f), { recursive: true, force: true }); fs.mkdirSync(path.dirname(path.join(un, f)), { recursive: true }); fs.writeFileSync(path.join(un, f), t); };
  const commit = what => { g("add", "-A"); g("commit", "-qm", what); };
  const runs = () => { try { return { status: 0, out: execFileSync(process.execPath, [SCRIPT], { cwd: un, encoding: "utf8", env: { ...process.env, ENTRY_BASE: "HEAD" }, stdio: ["ignore", "pipe", "pipe"] }) }; } catch (e) { return { status: e.status, out: `${e.stdout}${e.stderr}` }; } };
  const big = `${"x".repeat(1 << 20)}\n`, lacks = "pulls in none of `core/floor/security.md`";
  g("init", "-q"); g("config", "user.email", "x@example.invalid"); g("config", "user.name", "x"); g("config", "commit.gpgsign", "false");
  put("AGENTS.md", AGENTS); put("CLAUDE.md", `@core-manifest.md\n${big}`); commit("an entry file past the bound");
  put("CLAUDE.md", "@core-manifest.md\n");
  let u = runs();
  ok(u.status === 0 && u.out.includes(`note (it stood so before this pull request, so it fails nothing): CLAUDE.md (Claude Code's entry file) ${lacks}`),
    "against a base that held an entry file past the bound, a pull request that trims it under the bound has what it lacks noted, since the base may have lacked it too", u.out);
  put("AGENTS.md", `${AGENTS}${big}`); commit("AGENTS.md past the bound");
  put("AGENTS.md", AGENTS);
  u = runs();
  ok(u.status === 0 && u.out.includes(lacks) && u.out.includes("note"), "and so does one that trims AGENTS.md under it", u.out);
  put("AGENTS.md", `${AGENTS}${big}`);
  u = runs();
  ok(u.status === 0 && u.out.includes("note") && u.out.includes("AGENTS.md stands here but is not read"), "an AGENTS.md left past the bound, as the base held it, is noted and fails nothing", u.out);
  const away = path.join(path.dirname(un), `${path.basename(un)}-away.md`);
  fs.writeFileSync(away, "@elsewhere.md\n");
  try {
    fs.rmSync(path.join(un, "CLAUDE.md")); fs.symlinkSync(away, path.join(un, "CLAUDE.md"));
    u = runs();
    ok(u.status === 1 && mended(u.out) && u.out.includes("FAIL: CLAUDE.md stands here but is not read"), "beside an AGENTS.md left unread, an entry file made a link leading out of the project still fails, saying its mend", u.out);
  } finally { fs.rmSync(away, { force: true }); }
  put("AGENTS.md", AGENTS); put("CLAUDE.md", "@AGENTS.md\n"); put(".agents/rules/core.md", AG); commit("each read");
  fs.rmSync(path.join(un, ".agents"), { recursive: true }); fs.symlinkSync("nowhere", path.join(un, ".agents"));
  u = runs();
  ok(u.status === 1 && u.out.includes(".agents/rules/core.md stands here but is not read, reached through the link `.agents`") && u.out.includes("(here `.agents`)"), "a file behind a folder made a link leading nowhere fails naming that link, in its mend too", u.out);
  fs.rmSync(path.join(un, ".agents")); put("agents-real/rules/core.md", `${AG}${big}`); fs.symlinkSync("agents-real", path.join(un, ".agents"));
  u = runs();
  ok(u.status === 1 && u.out.includes(".agents/rules/core.md stands here but is not read: ") && !u.out.includes("(here `.agents`)"), "a file past the bound behind a link the read follows fails without naming that link, which is not why it is not read", u.out);
  fs.rmSync(path.join(un, ".agents")); fs.rmSync(path.join(un, "agents-real"), { recursive: true }); put(".agents/rules/core.md", AG);
  g("update-index", "--add", "--cacheinfo", `160000,${g("rev-parse", "HEAD").trim()},.kiro`); g("commit", "-qm", "a submodule where a tool's folder stands");
  u = runs();
  ok(u.status === 0 && u.out.includes("note") && u.out.includes(".kiro/steering/core.md stands here but is not read") && u.out.includes(".kiro/steering, where an agent tool takes its instructions from, lies in a submodule"),
    "against a base that held a submodule on the way to an entry file, left so, the entry file and the tool's folder are noted and fail nothing", u.out);
  fs.rmSync(path.join(un, ".agents"), { recursive: true }); fs.mkdirSync(path.join(un, ".kiro/rules"), { recursive: true });
  fs.writeFileSync(path.join(un, ".kiro/rules/core.md"), AG); fs.symlinkSync(".kiro", path.join(un, ".agents"));
  u = runs();
  ok(u.out.includes(".agents/rules/core.md stands here but is not read, reached through the link `.agents`"), "a file reached through a link into a submodule names that link", u.out);
  if (process.platform !== "win32") {
    fs.rmSync(path.join(un, ".agents")); fs.mkdirSync(path.join(un, "a/b/rules"), { recursive: true });
    fs.writeFileSync(path.join(un, "a/b/rules/core.md"), AG); fs.symlinkSync("a\\b", path.join(un, ".agents"));
    u = runs();
    ok(u.out.includes(".agents/rules/core.md stands here but is not read, reached through the link `.agents`"), "a link whose text holds a backslash, which Linux and macOS do not follow as a folder's path, is named where the file behind it is not read", u.out);
    fs.rmSync(path.join(un, ".agents")); fs.mkdirSync(path.join(un, "inner/rules"), { recursive: true });
    fs.symlinkSync("nowhere.md", path.join(un, "inner/rules/core.md")); fs.symlinkSync("inner", path.join(un, ".agents"));
    u = runs();
    ok(u.out.includes(".agents/rules/core.md stands here but is not read, reached through the link `inner/rules/core.md`:") && !u.out.includes("`.agents`"),
      "a link that leads nowhere behind a link to a folder inside the project is named, and the folder's link, which is not why, is not", u.out);
  }
} finally { fs.rmSync(un, { recursive: true, force: true }); }

// the starter kit's entry files pull in what its AGENTS.md names, each with its tool's part; and the core's own
const kit = name => fs.readFileSync(path.join(root, "setup/template", name), "utf8");
const kitAgents = kit("AGENTS.md.tmpl"), kitFiles = { "AGENTS.md": kitAgents, "CLAUDE.md": kit("CLAUDE.md.tmpl"), ".kiro/steering/core.md": kit("kiro-steering.md.tmpl"), ".agents/rules/core.md": kit("antigravity-rule.md.tmpl") };
ok(/^@core-manifest\.md$/mu.test(kitAgents) && lacking(reader(kitFiles)).length === 0, "the starter kit's entry files pull in every file its AGENTS.md names");
ok(kitFiles[".kiro/steering/core.md"].includes("#[[file:core/tools/kiro.md]]") && kitFiles[".agents/rules/core.md"].includes("(../../core/tools/antigravity.md)"),
  "and each its own tool's part");
const own = f => (fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), "utf8") : null);
ok(lacking(own).length === 0 && ENTRY.every(e => own(e.file) !== null), "the core's own entry files stand and pull in every file its AGENTS.md names");

// the rule files the copies and pointer checks read take in the entry files and every file of a tool's folders
const rfRead = reader({ "SECURITY.md": "**the rule files:** `docs/t.md`;", "AGENTS.md": "", ".kiro/steering/core.md": "", ".kiro/steering/api.md": "", ".agents/rules/x.md": "", "GEMINI.md": "" });
const rfList = d => (d === ".kiro/steering" ? [".kiro/steering/core.md", ".kiro/steering/api.md", ".kiro/steering/out.md"] : d === ".agents/rules" ? [".agents/rules/x.md"] : []);
const rf = ruleFiles(rfRead, rfList, { tools: true });
ok([".kiro/steering/core.md", ".kiro/steering/api.md", ".agents/rules/x.md", "GEMINI.md", "docs/t.md", "AGENTS.md"].every(f => rf.includes(f)) && new Set(rf).size === rf.length,
  "with the tools' files, the rule files are the entry files, GEMINI.md, every file git tracks in a tool's folders of instructions, and SECURITY.md's list, each once");
ok(!rf.includes(".kiro/steering/out.md"), "and a file of a tool's folder that the reader cannot read, such as a link that leads out of the project, is none of them");
ok(JSON.stringify(ruleFiles(rfRead, rfList).sort()) === JSON.stringify(["AGENTS.md", "SECURITY.md", "docs/t.md"]),
  "without them, the list is the floor's files and SECURITY.md's, as it was before the tools' files came");

// (where the YAML package is not installed, a front matter is not read at all: that fails against a base whatever the
// base held, since it says nothing of what the pull request did)
{
  const bare = scratchDir("entry-files-bare-");
  try {
    fs.cpSync(path.dirname(SCRIPT), path.join(bare, "core/scripts"), { recursive: true });
    const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(bare, f)), { recursive: true }); fs.writeFileSync(path.join(bare, f), t); };
    for (const a of [["init", "-q"], ["config", "user.email", "x@example.invalid"], ["config", "user.name", "x"], ["config", "commit.gpgsign", "false"]]) execFileSync("git", a, { cwd: bare });
    put("AGENTS.md", AGENTS); put(".kiro/steering/core.md", KIRO);
    for (const a of [["add", "AGENTS.md", ".kiro"], ["commit", "-qm", "base"]]) execFileSync("git", a, { cwd: bare });
    put(".kiro/steering/core.md", KIRO.replace("inclusion: always", "inclusion: manual"));
    let r;
    try { r = { status: 0, out: execFileSync(process.execPath, ["core/scripts/entry-files.mjs"], { cwd: bare, encoding: "utf8", env: { ...process.env, ENTRY_BASE: "HEAD" }, stdio: ["ignore", "pipe", "pipe"] }) }; }
    catch (e) { r = { status: e.status, out: `${e.stdout}${e.stderr}` }; }
    ok(r.status === 1 && /^FAIL: .*its front matter was not read: .*yaml.*Mend: /mu.test(r.out) && !/^note/mu.test(r.out),
      "with the YAML package not installed, a front matter not read fails against a base that held one too, saying its mend", r.out);
    // (where the job's install could not reach the registry, it is said as a warning and fails nothing by that alone,
    // and what the file pulls in is still checked: #654, point 4)
    const unreached = () => { try { return { status: 0, out: execFileSync(process.execPath, ["core/scripts/entry-files.mjs"], { cwd: bare, encoding: "utf8", env: { ...process.env, ENTRY_BASE: "HEAD", CORE_PACKAGES_UNREACHED: "1" }, stdio: ["ignore", "pipe", "pipe"] }) }; } catch (e) { return { status: e.status, out: `${e.stdout}${e.stderr}` }; } };
    r = unreached();
    ok(r.status === 0 && /^::warning::Whether \.kiro\/steering\/core\.md loads .* was not checked: .*Mend: /mu.test(r.out) && /was not checked \(the warning above\)$/mu.test(r.out),
      "where the registry could not be reached, a front matter not read is a warning, and the run says the check did not fully run", r.out);
    put(".kiro/steering/core.md", "---\ninclusion: manual\n---\n#[[file:core-manifest.md]]\n");
    r = unreached();
    ok(r.status === 1 && /^FAIL: .*pulls in none of `core\/floor\/security\.md`/mu.test(r.out), "and what the file pulls in is still checked, its lack failing", r.out);
  } finally { fs.rmSync(bare, { recursive: true, force: true }); }
}

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
