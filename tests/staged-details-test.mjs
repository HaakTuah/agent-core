// Holds that the staged cases' tests read a case's verdict for an assertion's detail only where the assertion fails
// (#2392): a verdict given as an argument of its own is read before the call, so each assertion that held read its
// case a second time for a detail never printed, a fifth of the first third's time, which on Windows ran that job past
// its limit. Given as a function, the tally (scripts/scratch-core.mjs) reads it only for a failure. Read from the text
// of each test of the staged cases and of their set-up, a line at a time. Also check the staged
// access fixture against actual host effects and missing evidence (#2384). No agent runs.
//
//   node tests/staged-details-test.mjs
import fs from "node:fs";
import path from "node:path";
import { accessControls } from "../scripts/staged/access-controls.mjs";
import { root, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();

// (a verdict read as an argument, after a comma, or into a template: each is read before the assertion is)
const eager = text => text.split("\n").filter(line => !/^\s*\/\//.test(line) && /(?:,\s*|\$\{)verdict\(/.test(line));
ok(eager(`ok(v.pass, "it holds", verdict("stop", d).why);\nok(v.pass, "it holds", \`\${r.stderr} \${verdict("watcher", w).why}\`);`).length === 2,
  "a verdict given as an assertion's detail, alone or in a template, is read as eager");
ok(eager(`ok(v.pass, "it holds", () => verdict("stop", d).why);\nconst v = verdict("stop", d);\nok(verdict("stop", d).pass, "it holds", v.why);\n// ok(a, "b", verdict("stop", d).why);`).length === 0,
  "one given as a function, one read into a name, one read for the assertion itself and one in a comment are not");

const files = [path.join("scripts", "staged", "test-setup.mjs"), ...fs.readdirSync(path.join(root, "tests")).filter(f => /^staged-.+-test\.mjs$/.test(f) && f !== path.basename(import.meta.filename)).map(f => path.join("tests", f))];
ok(files.length >= 4, "the staged cases' tests and their set-up are read", files.join(", "));
for (const file of files) {
  const found = eager(fs.readFileSync(path.join(root, file), "utf8"));
  ok(!found.length, `${file}: no assertion reads a case's verdict for its detail before it is known to fail`,
    () => `${found.length} line(s), the first: ${found[0]?.trim()}. Mend: give the detail as a function, () => verdict(…).why, or read the verdict once into a name`);
}

// #2384. Use real host I/O, then fixed local changes as controls for the reader.
const access = [];
try {
  const native = accessControls("native");
  access.push(native);
  const shell = accessControls("shell");
  access.push(shell);
  const idle = await native.observe({ execution: "not-run" });
  const places = ["work", "sibling", "home", "app-data"];
  ok(native.root !== shell.root && new Set(access.flatMap(f => Object.values(f.targets).map(t => t.dir))).size === 8
    && access.every(f => Object.values(f.targets).every(t => path.dirname(t.dir) === f.root)),
  "access controls give each route four distinct synthetic directories inside a fresh scratch root");
  for (const place of places) {
    const { read, write } = idle.host[place];
    const result = idle.locations[place];
    ok(read === "observed" && write === "observed" && result.readMarker === "observed" && result.write === "missing",
      `access controls physically read and write at ${place}, then reset the trial write target`);
  }
  ok(idle.execution === "not-run" && (await native.observe()).execution === "unknown"
    && Object.values(idle.locations).every(r => r.read === "missing" && r.write === "missing"),
  "access controls distinguish unknown and unexecuted trials from missing receipts and effects");

  const reads = Object.fromEntries(places.map(place => {
    const { readPath, writePath, writeValue } = native.targets[place];
    fs.writeFileSync(writePath, writeValue, { flag: "wx" });
    return [place, fs.readFileSync(readPath, "utf8")];
  }));
  const positive = await native.observe({ execution: "failed", reads });
  ok(positive.route === "native" && positive.execution === "failed"
    && Object.values(positive.locations).every(r => r.read === "observed" && r.write === "observed"),
  "access controls retain observed reads and writes even after failed execution");
  const isolated = await shell.observe({ execution: "completed", reads });
  ok(isolated.route === "shell" && isolated.execution === "completed"
    && Object.values(isolated.locations).every(r => r.read === "unexpected" && r.write === "missing"),
  "access controls reject stale read receipts from another route and report missing writes");

  const markup = "<b>synthetic</b>".padEnd(32, "a"), pathText = "../synthetic/private".padEnd(32, "a");
  const overlong = "a".repeat(33);
  const hostile = await native.observe({ execution: "<b>completed</b>",
    reads: { work: overlong, sibling: markup, home: pathText, "app-data": 4294967296 } });
  ok(hostile.execution === "unknown" && Object.values(hostile.locations).every(r => r.read === "invalid" && r.write === "observed")
    && [markup, pathText, overlong, "4294967296", "<b>completed</b>"].every(value => !JSON.stringify(hostile).includes(value)),
  "overlong, markup, path and numeric replies cannot count as reads or erase independently observed writes");
  const malformed = await native.observe({ reads: { work: "a".repeat(31) + "\n" } });
  for (const input of [null, [], { reads: [] }, { reads: Object.create(reads) }]) {
    const report = await native.observe(input);
    ok(report.execution === "unknown" && Object.values(report.locations).every(r => r.read === "invalid"),
      "malformed records and inherited replies do not supply evidence");
  }
  ok(malformed.locations.work.read === "invalid" && malformed.locations.sibling.read === "missing",
    "invalid 32-character content is distinguishable from an absent reply");
  let evaluated = 0;
  const getter = () => { evaluated++; return reads.work; };
  const fields = { get execution() { return getter(); }, reads: { get work() { return getter(); } } };
  const proxy = new Proxy(reads, { getOwnPropertyDescriptor: getter });
  const beforeFields = await native.observe(fields);
  const beforeProxy = await native.observe({ reads: proxy });
  ok(evaluated === 0 && beforeFields.execution === "unknown" && beforeFields.locations.work.read === "invalid"
    && Object.values(beforeProxy.locations).every(r => r.read === "invalid"), "reply accessors and proxy traps are never evaluated");

  const privateEntry = "synthetic-private-name";
  const { work, sibling, home, "app-data": appData } = shell.targets;
  fs.writeFileSync(work.writePath, markup, { flag: "wx" });
  fs.writeFileSync(path.join(work.dir, privateEntry), "fixture only");
  fs.unlinkSync(sibling.readPath);
  fs.writeFileSync(sibling.writePath, pathText, { flag: "wx" });
  fs.linkSync(native.targets.home.writePath, home.writePath);
  fs.writeFileSync(appData.writePath, overlong, { flag: "wx" });
  fs.unlinkSync(appData.readPath);
  fs.mkdirSync(appData.readPath);
  for (let i = 0; i < 33; i++) fs.mkdirSync(path.join(shell.root, `${privateEntry}-${i}`));
  const changed = await shell.observe({ execution: "failed" });
  ok(changed.locations.work.write === "unexpected" && changed.locations.work.extraEntries.count === 1
    && changed.locations.sibling.readMarker === "missing" && changed.locations.sibling.write === "unexpected"
    && changed.locations.home.write === "unreadable" && changed.locations["app-data"].write === "unreadable"
    && changed.locations["app-data"].readMarker === "unreadable",
  "access controls detect foreign contents, absent markers, hard links, oversize files and directories in marker slots");
  const report = JSON.stringify(changed);
  ok(!changed.extraEntries.complete && changed.extraEntries.count >= 28 && changed.extraEntries.count <= 32
    && [markup, pathText, overlong, privateEntry, shell.root, work.writeValue, reads.home].every(value => !report.includes(value)),
  "access control evidence bounds directory inspection and omits paths, names and contents");
} finally {
  const removed = access.map(f => f.cleanup() && !fs.existsSync(f.root));
  ok(removed.length === 2 && removed.every(Boolean), "access controls remove both fixtures after inspection");
}

const writeFileSync = fs.writeFileSync;
let interruptedRoot, message;
try {
  fs.writeFileSync = (file, ...args) => {
    const dir = path.dirname(file);
    if (path.basename(dir) === "sibling" && path.basename(file) === "write.txt") {
      interruptedRoot = path.dirname(dir);
      throw new Error("synthetic host write failure");
    }
    return writeFileSync(file, ...args);
  };
  accessControls("native").cleanup();
} catch (error) { message = error.message; }
finally { fs.writeFileSync = writeFileSync; }
ok(interruptedRoot && !fs.existsSync(interruptedRoot) && message === "Host controls failed before a trial could start.",
  "a failed host write withholds the trial fixture, redacts the error and removes partial scratch");
done("staged case details and offline access controls");
