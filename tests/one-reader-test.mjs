// Tests of the check that holds the core's scripts to their one reader (scripts/one-reader.mjs; #1579): the core's own
// scripts pass it, each of them counted from scripts/ itself; and on a scratch folder, each way of reading a file past
// the reader fails with its mend, at any depth and in each kind of script, where a write, a listing, a comment and the
// reader itself pass. Node's own modules only.
//
//   node tests/one-reader-test.mjs
import fs from "node:fs";
import path from "node:path";
import { report, scriptsOf } from "../scripts/one-reader.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();

{
  const own = report();
  ok(own.status === 0, "every script of the core's reads a file's content through its one reader", own.err.slice(0, 20).join("\n"));
  ok(scriptsOf(path.join(import.meta.dirname, "..", "scripts")).includes("staged/gh.cjs"), "the scripts are counted from the folder itself, at any depth and of each kind");
}

{
  const reads = {
    "a.mjs": `import fs from "node:fs";\nfs.readFileSync("x", "utf8");`,
    "b.mjs": `import { readFile } from "node:fs/promises";`,
    "c.mjs": `import { open as o } from "node:fs";`,
    "d.cjs": `const { read } = require("fs");`,
    "e.mjs": `import fs from "node:fs";\nconst r = fs["readFileSync"];`,
    "f.mjs": `import fs from "node:fs";\nawait fs.promises.readFile("x");`,
    "g.mjs": `import fs from "node:fs";\nconst fd = fs.openSync("x", "r");`,
    "h.mjs": `import fs from "node:fs";\nconst fd = fs.openSync("x");`,
    "j.mjs": `import fs from "node:fs";\nconst fd = fs.openSync("x", fs.constants.O_RDWR | fs.constants.O_WRONLY);`,
    "deep/i.js": `require("fs").createReadStream("x");`,
    "k.mjs": `import fs from "node:fs";\nfs.open("x", "r", () => {});`,
    "l.mjs": `import * as f from "node:fs";\nf.readv(3, []);`,
    "m.cjs": `const f = require("fs");\nf.read(3, () => {});`,
    "n.mjs": `import fs from "node:fs";\nconst { promises } = fs;`,
    "o.mjs": "import fs from \"node:fs\";\nconst r = fs[`readFileSync`];",
    "s.mjs": `import fs from "node:fs";\nnew fs.ReadStream("x");`,
    "t.ts": `import { readFileSync } from "node:fs";`,
    "u.mjs": `const t = ${"`${".repeat(250)}1${"}`".repeat(250)};\nimport fs from "node:fs";\nfs.readFileSync("x");`,
    "big.mjs": `// ${"x".repeat(8 << 20)}\n`,
    "q.mjs": `import fs, { statSync } from "node:fs";\nconst name = "read" + "FileSync"; fs[name]("x");`,
    "v.mjs": `const fs = await import("node:fs");\nfs.open("x", "r", () => {});`,
    "w.mjs": `const { open } = await import("fs");`,
    "x.mjs": `import { default as f } from "node:fs";\nf.read(3, () => {});`,
    "y.mjs": `const f = process.getBuiltinModule("fs");\nf.open("x", () => {});`,
    "z.mjs": `const { readv } = process.getBuiltinModule("node:fs");`,
    "aa.mjs": `import fs from "node:fs";\nconst g = fs, h = g;\nh.open("x", () => {});`,
    "ab.mjs": `(await import("node:fs")).open("x", () => {});`,
    "ac.cjs": `require("fs").open("x", () => {});`,
    "ad.mjs": `import fs from "node:fs";\nfs["open"]("x", () => {}); fs['readv'](3, []);`,
    "ae.mjs": `const m = await import("node:fs");\nm.open("x", () => {});`,
    "af.cjs": `const o = require("fs").open;`,
    "ag.mjs": `const r = process.getBuiltinModule("node:fs").read;`,
    "ah.cjs": `const o = require("fs")["open"];`,
    "ai.mjs": `import fs from "node:fs";\nfs?.open("x", () => {}); fs?.["readv"](3, []);`,
    "aj.mjs": `const { default: f } = await import("node:fs");`,
    "ak.mjs": `import fs from "node:fs";\nconst { ["open"]: o } = fs;`,
    "al.mjs": `import fs from "node:fs";\nconst { ...r } = fs;`,
    "am.mjs": `import fs from "node:fs";\nuse(fs); const m = { m: fs }, c = x ? fs : null, l = [fs];`,
    "an.mjs": `import fs from "node:fs";\nReflect.get(fs, "open");`,
    "ao.mjs": `const n = "node:fs";\nconst f = await import(n);`,
    "ap.mjs": `import data from "./data.json" with { type: "json" };`,
    "aq.cjs": `const data = require("./data.json");`,
    "as.mjs": `const data = await import("./data.json", { with: { type: "json" } });`,
    "at.mjs": `export * from "node:fs";`,
    "au.mjs": `export * as m from "node:fs";\nexport { default as n } from "fs";`,
    "av.mjs": `import("node:fs").then(m => m);`,
    "aw.mjs": `const p = import("node:fs");\np.then(({ existsSync }) => existsSync);`,
    "ax.mjs": `import * as fs from "node:fs";\nconst f = fs.default;`,
    "ay.cjs": `const fs = require("fs");\nmodule.exports = fs;`,
    "az.cjs": `const { "open": o, 'read': r } = require("node:fs");`,
    "ba.mjs": `import { "open" as o } from "node:fs";`,
    "bb.mjs": `import "./data.json" with { type: "json" };`,
    "bc.mjs": `const { "default": f } = await import("node:fs");\nf.open("x", () => {});`,
    "bd.mjs": `import { "default" as f } from "node:fs";\nf.read(3, () => {});`,
    "be.mjs": `import fs from "node:fs";\nfs["read\\u0046ileSync"]("x"); fs["\\x6fpen"]("x", () => {});`,
    "bf.mjs": `import fs from "node:fs";\nfs.re\\u0061dFileSync("x");`,
    "bh.cjs": `const f = require("node\\72fs");\nf.open("x", () => {});`,
    "bi.mjs": `import fs from "node:fs";\nlet n = 1; n++ / console.log(fs.readFileSync("x", "utf8")) / 2;`,
    "bj.mjs": `import fs from "node:fs";\nconst x = {} / fs.open("x", () => {}) / 2;`,
    "bk.cjs": `const of = 2, f = require("fs");\nof / f.read(3, () => {}) / 1;`,
    "bl.mjs": `for (const m of /a\\/b/g.exec("c")) m;`,
    "bm.mjs": `import fs from "node:fs";\nconst o = {}; o.delete / fs.readFileSync("x") / 2; o?.in / fs.open("x", () => {}) / 1;`,
    "bn.mjs": `import fs from "node:fs";\nlet n = ++/'/.lastIndex; fs.readFileSync("x"); /'/;`,
    "bo.mjs": `import fs from "node:fs";\nexport default /'/; fs.readFileSync("x"); /'/;`,
    "bp.mjs": `import fs from "node:fs"; // a comment\rfs.readFileSync("x");`,
    "bq.mjs": `import fs from "node:fs"; // a comment\u2028fs.open("x", () => {});`,
    "br.mjs": `import fs from "node:fs";\r\nconst s = "a\\\r\n"; fs.readFileSync("x"); "b";`,
    "bs.mjs": `import fs from "node:fs";\nfs\u00a0.open("x", () => {}); fs\u3000.read(3, () => {}); fs\ufeff.readv(3, []);`,
    "bt.mjs": `import fs from "node:fs";\nconst f = fs.valueOf(); f.open("x", () => {});`,
    "bu.cjs": `const g = require("fs")["valueOf"]();\ng.read(3, () => {});`,
    "bv.mjs": `import fs from "node:fs";\nconst g = fs.__lookupGetter__("promises"); g().open("x"); fs["constructor"];`,
    "bw.mjs": `import fs from "node:fs";\nnew fs.FileReadStream("x");`,
    "bx.mjs": `import fs from "node:fs";\nconst { __lookupGetter__: g } = fs;`,
    "by.mts": `import fs from "node:fs";\nlet n = 1;\nn! / fs.readFileSync("x", "utf8") / 2;`,
    "bz.cjs": "const f = require(`node:fs`);\nf.open(\"x\", () => {});",
    "cg.cjs": "const d = require((\"./data.json\"));",
    "ch.mjs": "const d = await import((\"./data\"), { with: { type: \"json\" } });",
    "ci.cjs": "const d = (require)(\"./data.json\");",
    "cf.mts": `import fs from "node:fs";\nfunction n<T>() {}\nn<number> / console.log(fs.readFileSync("x", "utf8")) / 2;`,
    "ca.mjs": "const f = await import(`node:${\"fs\"}`), g = process.getBuiltinModule`fs`;",
    "cb.cjs": "const f = require?.(`fs`);",
    "cc.cjs": "const f = require((`fs`));",
    "cd.cjs": "const f = (require)(`fs`);",
    "ce.mjs": "const f = await import(String(`fs`));",
    "bg.cjs": `const f = require("\\u0066s");\nf.open("x", () => {});`,
    "ar.mjs": `import fs from "node:fs";\nconst g = fs ?? null;`,
  };
  const passes = {
    "own-read.mjs": `import fs from "node:fs";\nfs.readFileSync("x");`,
    "pu.mjs": "import fs from \"node:fs\";\nconst named = x => /readFileSync/.test(x);\nfs.writeFileSync(\"x\", \"y\");",
    "pt.cjs": "const p = require(\"node:path\");\nconsole.log(p.join(`a`, `b`), [`c`].map(x => `${x}`));",
    "p.mjs": `import fs from "node:fs";\nfs.writeFileSync("x", "y"); fs.readdirSync("."); fs.statSync("x");\nconst fd = fs.openSync("log", "a"), w = fs.openSync("rec", fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_NOFOLLOW);\n// fs.readFileSync, said in a comment\nimport { ownText } from "./own-read.mjs";\nownText("x");`,
    "notes.md": "fs.readFileSync(\"x\")",
    "r.mjs": `import fs from "node:fs";\nfs["writeFileSync"]("x", "y"); const open = () => 1; open();`,
    "pa.mjs": `const fs = await import("node:fs"), g = fs;\ng.writeFileSync("x", "y");`,
    "pc.mjs": `import fs from "node:fs";\nfs.writeFileSync("x", "a\\n\\t\\u00e9"); const t = \`\${/^\\d+$/u.test(n) ? n : ""}\`;`,
    "pd.mjs": `import fs from "node:fs";\nfunction g() {}\n/x/.test("y"); for (const m of (/a\\/b/g).exec("c") ?? []) fs.writeFileSync("x", m);`,
    "pe.mjs": `import fs from "node:fs";\r\nfs.writeFileSync("x", "\\u2028\\r");\r\n`,
    "pb.mjs": `const w = require("fs").writeFileSync, { statSync, "existsSync": e } = require("fs");\nimport fs from "node:fs";\nfs?.existsSync("x"); const names = ["fs", "path"];\nconst list = fs2 => fs2.map(String);`,
  };
  const dir = scratchDir("one-reader-test-");
  for (const [f, text] of Object.entries({ ...reads, ...passes })) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
  const away = scratchDir("one-reader-away-");
  fs.writeFileSync(path.join(away, "far.mjs"), `import fs from "node:fs";\nfs.readFileSync("x");`);
  if (process.platform !== "win32") { fs.symlinkSync(path.join(away, "far.mjs"), path.join(dir, "far.mjs")); reads["far.mjs"] = ""; }
  fs.writeFileSync(path.join(dir, "hook.mjs"), `import fs from "node:fs";\nfs.readFileSync(0, "utf8");`);
  const command = `bash -c 'f=$(git show refs/remotes/origin/main:scripts/hook.mjs) || exit 0; node --input-type=module -e "$f"'`;
  const settings = JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: "command", command }] }] } }), elsewhere = JSON.stringify({ permissions: { allow: [command] } });
  ok(report(dir, settings).err.every(l => !l.includes("scripts/hook.mjs:")) && [ "", elsewhere].every(t => report(dir, t).err.some(l => l.includes("scripts/hook.mjs:"))),
    "a script a hook of Claude Code's settings runs as text, which can import nothing, passes, and only that one, named nowhere else in the settings");
  // (the same written alone into a folder of the hook's own and run there, as tool-hooks.mjs is, past Windows' command line)
  const alone = `bash -c 'f=$(git show refs/remotes/origin/main:scripts/hook.mjs 2>/dev/null) || exit 0; d=$(mktemp -d) || exit 1; trap "rm -rf -- \\"\\$d\\"" EXIT; printf %s "$f" > "$d/hook.mjs"; node "$d/hook.mjs" edit'`;
  ok(report(dir, JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: "command", command: alone }] }] } })).err.every(l => !l.includes("scripts/hook.mjs:")), "and so does one a hook writes alone into a folder of its own and runs there");
  const got = report(dir, ""), failed = new Set(got.err.map(l => /^FAIL: scripts\/([^:]+):/u.exec(l)?.[1]));
  ok(got.status === 1 && Object.keys(reads).every(f => failed.has(f)), "each way of reading past the reader fails: readFileSync, the promises by name or path, open, read, createReadStream and FileReadStream taken by name or reached through the module, the module reached by what a name or template holds, loaded by import() or getBuiltinModule, taken by default as or under another name, or loaded and not bound or with a member taken, by `?.`, a computed, rest or default key, passed on, chosen between or reached by Reflect, its name held in a string, a JSON module loaded by `from` or `import()`, its name or the load wrapped in parentheses, the module exported again or set on another object, an import() not awaited, its `default` member or one it does not hold as its own (valueOf, __lookupGetter__), by a member or a key, a module loaded by a name written as a template, as its argument, tagged, called by `?.(`, wrapped in parentheses or deep in what it is given, a read or `default` taken by a quoted name, a name written with an escape, in a string or out of one, code after a postfix ++, TypeScript's postfix ! or the > of its type arguments, a }, a keyword taken as a member or a name that a / may divide, a regular expression after a prefix ++ or `export default`, a line ended by a lone CR or U+2028, a string continued past a CRLF, a name followed by a no-break or other Unicode space, a regular expression there that holds a backslash, out of parentheses, a JSON module imported for its effect, a name as a string, an open to read, and a link where a script stands that leads out of the folder", got.err.join("\n"));
  ok(Object.keys(passes).every(f => !failed.has(f)), "a write, a listing, an open to append, a write through the module loaded by import() under another name, a write or a look taken from a load, by `?.`, a list of modules' names, a write named as a plain string, a string holding escapes, lines ended by CRLF, a regular expression in a template or after an arrow, templates after a load that are none of its arguments, a regular expression after a block or in parentheses after `of`, a function of the script's own named open, a comment, a file of no script and the reader itself pass", got.err.join("\n"));
  ok(mended(got.err.join("\n")) && got.err.every(l => /own-read\.mjs/u.test(l)), "each failure names the line and says its mend, the reader to read through");
}

done("the check of the one reader");
