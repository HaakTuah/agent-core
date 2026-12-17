// #1852 point 2, tasks/code-shape.md: raw input belongs at the declared entrance.
import { fileOf, parseBaseline, readerOf, survey, verdict } from "../scripts/shape.mjs";
import { written } from "../scripts/shape-baseline.mjs";
import { READERS } from "../scripts/shape-readers.mjs";
import { shapeWritten } from "../scripts/step-checks-shape.mjs";
import { cfg, config, ids, lostBaseline, mended, same } from "../scripts/shape-scratch.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const extra = { systems: {
  store: { paths: ["src/"], entrance: "src/index.ts" },
  catalog: { paths: ["src/items/"], entrance: "src/items/api.ts" },
  other: { paths: ["src/misc/"] },
} };
const settings = cfg(extra), inner = "src/items/load.ts";
const source = 'import {readFile as load} from "node:fs/promises";\n';
const read = 'const items = await load(file, "utf8");\n';
const project = { [inner]: source + read };
const old = JSON.stringify({ reads: Object.keys(READERS).filter(r => r !== "inputs"), listed: {} });
const judge = (texts, baseline = old, before = project, was = baseline) => verdict({
  config: settings, at: "checks/shape.json", self: "scripts/shape.mjs", found: survey(texts, settings), baselineText: baseline,
  base: { name: "main", baseline: was, config: config(extra), standing: () => ({ texts: before, tests: new Set() }) },
});
const found = survey(project, settings), [id] = ids(found);
ok(id && fileOf(id) === inner && readerOf(id, found.readers) === "inputs" && found.entries.get(id).n.count === 1,
  "a named import by its local name in the innermost system is a read", ids(found));
const failure = judge(project, old, {}).fail.flat().join("\n");
ok(mended(failure) && [inner, "line 2", "readFile", "src/items/api.ts", "raw input"].every(s => failure.includes(s)),
  "a new read fails even on an older baseline, naming its call, location and own entrance with the mend", failure);

const direct = [
  ["ts", 'import fs from "node:fs"; fs.writeFileSync(path,data); const saved = fs.readFileSync(path);', "readFileSync"],
  ["py", 'import sys\nline = sys.stdin.readline()\n', "readline"],
  ["mjs", 'import * as disk from "node:fs"; disk.readFileSync(path);', "readFileSync"],
  ["tsx", 'import fs from "fs"; export const p = <p>{await fs.promises.readFile(path)}</p>;', "readFile"],
  ["js", 'const answer = prompt("Name?");', "prompt"],
  ["ts", 'const data = await (await fetch(url)).json();', "fetch"],
  ["ts", 'import { generateText } from "ai"; const answer = await generateText(options);', "generateText"],
  ["py", 'data = open(path).read()\n', "open"],
  ["py", 'name = input("Name?")\n', "input"],
  ["py", 'import urllib.request\ndata = urllib.request.urlopen(url).read()\n', "urlopen"],
  ["cs", 'using System.IO; var rows = File.ReadAllLines(path);', "ReadAllLines"],
  ["cs", 'var answer = System.Console.ReadLine();', "ReadLine"],
];
for (const [ext, text, name] of direct) {
  const file = "src/data." + ext, hit = ids(survey({ [file]: text }, settings));
  ok(hit.length === 1 && hit[0].startsWith("input: ") && hit[0].includes(name), `direct ${ext} call to ${name}`, hit);
}
const siblings = survey({ "src/io.mjs": `
  import fs from "node:fs";
  import {readFile as load} from "fs/promises";
  import * as model from "ai";
  fs.readFile(path, callback); fs.readFileSync(path);
  fs.read(fd, data, callback); fs.readSync(fd, data);
  fs.readv(fd, buffers, callback); fs.readvSync(fd, buffers);
  await fs.promises.readFile(path); await load(path);
  await model.generateText(options); await model.generateObject(options);
` }, settings);
const qualified = ["fs.readFile", "fs.readFileSync", "fs.read", "fs.readSync", "fs.readv", "fs.readvSync",
  "fs.promises.readFile", "fs/promises.readFile", "ai.generateText", "ai.generateObject"];
ok(same(ids(siblings), qualified.map(api => `input: src/io.mjs -> ${api} (entrance src/index.ts)`).sort()),
  "each JavaScript read retains its own qualified baseline key, including both promises paths", ids(siblings));
const good = {
  "src/index.ts": source + read, "src/items/api.ts": source + read, "src/misc/load.ts": source + read,
  "src/load.test.ts": source + read, "elsewhere.ts": source + read,
  "src/file.ts": source + 'function use(load) { return load(path); }',
  "src/own.js": 'import mock from "./fake.js"; mock.readFileSync(path); function prompt() {} prompt();',
  "src/browser.jsx": 'const ui = <p>prompt()</p>; /* prompt() */ fetch(url, {method:"POST"});',
  "src/send.ts": 'async function load(fetch) { return (await fetch(path)).text(); }',
  "src/model.ts": 'import {generateText} from "./helpers"; generateText(options);',
  "src/write.ts": 'import fs from "node:fs"; fs.writeFileSync(path, "prompt()"); const reader = fs.readFile;',
  "src/own.py": 'def use(input): return input()\nopen(path, "w").write("open(path).read()")\n',
  "src/own.cs": 'using System.IO; class File { public static string ReadAllLines(string p) => p; string Data() => File.ReadAllLines("test"); }',
};
const clear = survey(good, settings, new Set(["src/load.test.ts"]));
ok(!ids(clear).length, "entrances, tests, unnamed inputs, shadows, writes, references, strings, comments and unrelated methods stay clear", ids(clear));
const local = survey({
  "src/other.cs": "using System.IO; class Reader { string Value() => File.ReadAllText(path); }",
  "src/file.cs": "class File { public static string ReadAllText(string path) => path; }",
  "src/load.ts": 'import {generateText} from "ai"; generateText(options);',
  "src/helper.ts": 'export const generateText = options => options.message;',
}, cfg({ ...extra, aliases: { ai: "src/helper.ts" } }));
ok(!ids(local).length, "a project type or configured alias can own the same API name", ids(local));
const listed = written(new Map([...found.entries].map(([key, { n }]) => [key, { count: n.count }])), {}, null);
ok(!judge(project).fail.length && !judge(project, listed, project, old).fail.length && parseBaseline(listed, "", "").listed.get(id)?.count === 1,
  "the old read passes on upgrade and can be listed once");
const more = { [inner]: source + read + 'await load(second);\n' };
ok([old, listed].every(b => judge(more, b).fail.some(f => f.kind === "input")) && !judge({}, listed).fail.length,
  "a second call in the same file fails before and after listing, removing both passes");
const step = (shape, baseline) => shapeWritten({ manifest: "", read: f => f === "checks/shape.json" ? config(shape) : baseline });
ok(step(extra, old)?.includes("--write") && !step({}, old) && !step(extra, lostBaseline) && same(ids(survey(project, cfg({}))), []),
  "only systems naming an entrance need the baseline update");
const dropped = judge(project, old, project, lostBaseline).fail.flat().join("\n");
ok(mended(dropped) && dropped.includes("no longer names 1 reader that main's names: inputs"), "dropping the input reader fails", dropped);
done("raw input calls outside named entrances");
