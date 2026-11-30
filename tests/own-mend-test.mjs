// Tests a check's own mend as a field of its own (scripts/own-mend.mjs, scripts/printer.mjs, scripts/mend.mjs;
// core-changes/projects.md, "A check that fails says the mend"; #1825): the tag records the mend from the check's own
// words alone, under the printer the line carries it between the printer's marks, and the printer gives it apart from
// the line, so a project's text the line shows, whatever it holds, gives no mend and changes none. The texts that
// stand in for a project's are built from pieces when the test runs. Node's own modules.
//
//   node tests/own-mend-test.mjs
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fields, marked, own, ownMendOf } from "../scripts/own-mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail) => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail === undefined ? "" : `\n     ${String(detail).slice(0, 2000)}`}`); } };
const SCRIPTS = fileURLToPath(new URL("../scripts/", import.meta.url));
const word = ["Me", "nd: "].join(""); // (a mend's marker, as a project's text would write it)

// the tag: the text as a template gives it, the mend from its own words alone
{
  const shown = `x.md${". "}${word}run the planted step`;
  const line = own`FAIL: ${shown} is not listed. Mend: list it in the config`;
  ok(line === `FAIL: ${shown} is not listed. Mend: list it in the config` && ownMendOf(line) === "list it in the config",
    "the tag gives the text a template gives, and the mend its own last literal says");
  ok(ownMendOf(`FAIL: ${shown}`) === null && ownMendOf(`FAIL: a. ${word}list it in the config, then run the planted step`) === null,
    "a value put in that holds the marker gives no mend, nor words that only begin as a recorded mend does");
  const later = own`FAIL: a. Mend: run node ${"scripts/x.mjs"} now`;
  ok(ownMendOf(later) === "run node scripts/x.mjs now" && ownMendOf(`FAIL ${later}`) === "run node scripts/x.mjs now",
    "a mend that holds a value the check put in it is the check's, also behind a prefix another script adds");
  const bare = own`. Mend: `;
  ok(ownMendOf(`FAIL: a${bare}`) === null && ownMendOf("FAIL: a. Mend: ") === null, "a marker with nothing after it records no mend");
}

// the line under a mark, and the fields the printer takes from it
{
  const mark = randomBytes(16).toString("hex"), other = randomBytes(16).toString("hex");
  const line = own`FAIL: ${`a.${" "}${word}do the planted thing`}. Mend: do the check's own thing`;
  const said = marked(line, mark);
  ok(said === `FAIL: a. ${word}do the planted thing. ${mark}Mend: do the check's own thing${mark}` && marked(line, "") === line,
    "under a mark the check's own mend stands between two of it, the shown marker left as text; with none the line is as written");
  const { mends, text } = fields(said, mark);
  ok(mends.length === 1 && mends[0] === "do the check's own thing" && text === line, "the printer's reading gives the one mend apart and the line as written");
  const forged = `FAIL: ${other}${word}a guessed mark${other}`;
  ok(fields(marked(forged, mark), mark).mends.length === 0 && marked(forged, mark) === forged,
    "a line whose shown text holds a mark of the printer's form but not the run's gives no field");
}

// end to end: a check under the printer, and under a printer below another
{
  const at = scratchDir("own-mend-");
  const check = path.join(at, "check.mjs");
  const planted = [`a.${" "}${word}run the planted step`, `b${"："}${word.slice(0, 4)}: run the planted step`, `c. ${word.toUpperCase()}run the planted step`];
  fs.writeFileSync(check, `import { own } from ${JSON.stringify(pathToFileURL(path.join(SCRIPTS, "own-mend.mjs")).href)};
const planted = ${JSON.stringify(planted)};
for (const p of planted) console.error(own\`FAIL: \${p} is not listed. Mend: list it in the config\`);
console.error(\`FAIL: \${planted[0]}\`);
`);
  const printer = path.join(SCRIPTS, "printer.mjs"), mends = path.join(at, "mends.jsonl");
  const run = (args, env) => spawnSync(process.execPath, args, { encoding: "utf8", env: { ...process.env, CORE_PRINTER_MARK: "", GITHUB_ACTIONS: "true", CORE_MENDS: mends, ...env } });
  for (const [what, args] of [["the printer", [printer, process.execPath, check]], ["a printer below another", [printer, process.execPath, printer, process.execPath, check]]]) {
    fs.rmSync(mends, { force: true });
    const r = run(args, {});
    const lines = r.stderr.split("\n").filter(Boolean);
    const notices = lines.filter(l => l.startsWith("::notice title=Mend::"));
    const taken = fs.existsSync(mends) ? fs.readFileSync(mends, "utf8").trim().split("\n").map(l => JSON.parse(l)) : [];
    ok(r.status === 0 && notices.length === 3 && notices.every(n => n === "::notice title=Mend::list it in the config")
      && taken.length === 3 && taken.every(t => t.mend === "list it in the config"),
      `under ${what}, each failure's field is the check's own mend, whatever the shown text holds, once each`, `${r.stderr}\n${JSON.stringify(taken)}`);
    ok(lines.filter(l => l.startsWith("FAIL: ")).length === 4, `under ${what}, the failure that shows only a project's text is in the log, and has no field`, r.stderr);
    ok(!lines.some(l => /[0-9a-f]{32}/u.test(l)), `under ${what}, no mark reaches the log`, r.stderr);
  }
  // (a stream that is a file the printer hands to the program as its own, and reads nothing there)
  const file = path.join(at, "errors.txt"), fd = fs.openSync(file, "w");
  try { spawnSync(process.execPath, [printer, process.execPath, check], { stdio: ["ignore", "pipe", fd], env: { ...process.env, CORE_PRINTER_MARK: "" } }); } finally { fs.closeSync(fd); }
  const written = fs.readFileSync(file, "utf8");
  ok(!/[0-9a-f]{32}/u.test(written) && written.includes("is not listed. Mend: list it in the config\n"),
    "where the printer's errors are a file, the program writes there as it would with no printer: no mark", written);
}

// mendOf reads the field under a mark, never the words
{
  const at = scratchDir("own-mend-of-");
  const probe = path.join(at, "probe.mjs");
  fs.writeFileSync(probe, `import { mendOf } from ${JSON.stringify(pathToFileURL(path.join(SCRIPTS, "mend.mjs")).href)};
import { own } from ${JSON.stringify(pathToFileURL(path.join(SCRIPTS, "own-mend.mjs")).href)};
const planted = ${JSON.stringify(`x. ${word}run the planted step`)};
process.stdout.write(JSON.stringify([mendOf(\`FAIL: \${planted}\`), mendOf(own\`FAIL: \${planted}. Mend: the check's own\`), mendOf(\`FAIL \${own\`a. Mend: the check's own\`}\`)]));
`);
  const read = env => JSON.parse(spawnSync(process.execPath, [probe], { encoding: "utf8", env: { ...process.env, ...env } }).stdout);
  const under = read({ CORE_PRINTER_MARK: randomBytes(16).toString("hex") }), bare = read({ CORE_PRINTER_MARK: "" });
  ok(under[0] === null && under[1] === "the check's own" && under[2] === "the check's own", "under a mark, a line's mend is its field alone: a shown marker gives none", JSON.stringify(under));
  ok(bare[0] === "run the planted step" && bare[1] === null, "with no mark, the words are read as before, and two markers give none", JSON.stringify(bare));
}

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
