// #1840. Speed budgets measure the same work, preserve earlier limits and separate noise from regressions.
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import tty from "node:tty";
import { quick } from "../scripts/hostile.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchRepositories } from "../scripts/scratch-core.mjs";
import { compareSpeed, speedBudget } from "../scripts/speed-budget.mjs";

const count = { work: "load catalog v2", machine: "small ARM", conditions: "cold", unit: "bytes", kind: "count", samples: [3000] };
const time = { ...count, unit: "ms", kind: "measure", samples: [10, 11, 12] };
const base = { load: { ...time, noise: 2 }, download: { ...count, mode: "binds" } };
const report = { load: time, download: count };
const compare = (now, budget = base, old = base) => compareSpeed(JSON.stringify(old), JSON.stringify(budget), JSON.stringify(now));
const refused = fn => assert.throws(fn, e => mended(e.message));
const load = samples => ({ ...report, load: { ...time, samples } });

test("first measurements only report, even when a project asks to bind immediately", () => {
  const now = { load: { ...time, samples: [15, 16, 17] }, download: { ...count, samples: [3010] } };
  const first = compareSpeed(null, JSON.stringify(base), JSON.stringify(now));
  assert.equal(first.notes.filter(line => line.includes("regression (reports)")).length, 2);
  assert.deepEqual(first.failures, []);
  const again = compare(now);
  assert.equal(again.failures.length, 1);
  assert.match(again.failures[0], /download rose by at least 10 bytes/);
  assert.ok(mended(again.failures.join("\n")));
  assert.match(again.notes[0], /regression \(reports\)/);
});

test("range, noise boundary, an outlier, insufficient repeats and counts that vary", () => {
  const budget = { ...base, load: { ...base.load, mode: "binds", target: 9 } };
  for (const samples of [[14, 15, 16], [10, 15, 16], [12, 10, 12]]) {
    const { notes, failures } = compare(load(samples), budget);
    assert.match(notes[0], /noise 2, target 9. uncertain/);
    assert.deepEqual(failures, []);
  }
  assert.match(compare(load([15, 16, 17]), budget).failures[0], /load rose by at least 3 ms/);
  assert.match(compare(load([7, 6, 5]), budget).notes[0], /lower/);
  assert.match(compare(report).notes[1], /unchanged/);
  const unstable = compare({ ...report, download: { ...count, samples: [3100, 3200] } });
  assert.match(unstable.notes[1], /uncertain \(unstable count\)/);
  assert.deepEqual(unstable.failures, []);
  refused(() => compare(load([16, 16])));
});

const bound = (samples, fresh, noise = 0.1) => {
  const budget = { load: { ...time, samples, noise, mode: "binds" } };
  return compare({ load: { ...time, samples: fresh } }, budget, budget);
};

test("touching decimal ranges are uncertain in either direction, with no binding failure", () => {
  const a = [10.19, 10.2], b = [10.3, 10.4];
  for (const result of [bound(a, b), bound(b, a)]) {
    assert.deepEqual(result.failures, []);
    assert.match(result.notes[0], /uncertain/u);
  }
});

test("real separations close to a decimal boundary and at small scales remain visible", () => {
  const a = [10.19, 10.2], b = [10.300000000001, 10.4];
  assert.match(bound(a, b).failures[0], /from at most 10.2 to at least 10.300000000001 ms/u);
  assert.match(bound(b, a).notes[0], /lower/u);
  assert.match(bound([0, 0], [1e-20, 1e-20], 0).notes[0], /regression/u);
});

test("adjacent safe integer counts stay exact at the largest supported size", () => {
  const high = Number.MAX_SAFE_INTEGER;
  const sample = n => ({ ...count, samples: [n] });
  const run = (old, n) => {
    const budget = { download: { ...sample(old), mode: "binds" } };
    return compare({ download: sample(n) }, budget, budget);
  };
  assert.match(run(high - 1, high).failures[0], /rose by at least 1 bytes/u);
  assert.match(run(high, high - 1).notes[0], /lower/u);
  assert.match(run(high, high).notes[0], /unchanged/u);
});

test("same work, class, conditions, units, kind and complete set or no comparison", () => {
  for (const changed of [{ machine: "other" }, { conditions: "warm" }, { work: "empty" }, { unit: "s" }, { kind: "count" }]) {
    refused(() => compare({ ...report, load: { ...time, ...changed } }));
    refused(() => compare(report, { ...base, load: { ...base.load, ...changed } }));
  }
  refused(() => compare({ load: time }));
  refused(() => compare({ ...report, extra: count }));
  refused(() => compare({ load: time }, { load: base.load }));
  refused(() => compare(report, { ...base, download: count }));
});

test("a tighter baseline stands, a looser one needs its own fresh reason", () => {
  const edit = fields => ({ ...base, load: { ...base.load, ...fields } });
  for (const change of [{ noise: 3 }, { target: 99 }, { samples: [11, 12, 13] }, { samples: [10, 12] }]) {
    refused(() => compare(report, edit(change)));
  }
  assert.deepEqual(compare(load([6, 7, 8]), edit({ samples: [6, 7, 8] })).failures, []);
  const grown = "Added required rows";
  assert.match(compare(report, edit({ samples: [12, 13, 14], grown })).notes[0], /review load grew/);
  refused(() => compare(report, edit({ noise: 3, grown }), edit({ grown })));
});

test("hostile data in either source is refused before reporting", () => {
  const valid = JSON.stringify({ download: count });
  const cases = ["", "{}", "[]", "null", '{"x":1,"x":2}', "[".repeat(201) + "]".repeat(201),
    valid.replace("3000", "1e400"), valid.replace('"bytes"', '"bytes","unit":"bytes"'),
    JSON.stringify(Object.fromEntries(Array.from({ length: 101 }, (_, i) => ["m" + i, count]))),
    ...[{ machine: "<b>" }, { conditions: "../x" }, { work: "w".repeat(121) }, { samples: [] }, { samples: [-1] },
      { samples: [0.5] }, { samples: ["4"] }, { samples: Array(10001).fill(1) }, { command: "echo" },
    ].map(change => JSON.stringify({ download: { ...count, ...change } }))];
  for (const text of cases) {
    assert.ok(quick(() => {
      refused(() => compareSpeed(null, valid, text));
      refused(() => compareSpeed(null, text, valid));
      return true;
    }));
  }
  for (const change of [{ mode: "skip" }, { noise: -1 }, { noise: null }, { samples: [2] }]) {
    refused(() => compare(report, { ...base, load: { ...base.load, ...change } }));
  }
});

test("Git base and bounded report as used in a project, including absent, deleted and linked budgets", () => {
  const { fresh, git } = scratchRepositories("speed-");
  const dir = fresh("app"), cwd = process.cwd(), file = "checks/speed.json";
  process.chdir(dir);
  try {
    git(dir, "commit", "-q", "--allow-empty", "-m", "start");
    assert.match(speedBudget(undefined, -1).notes[0], /off/);
    fs.mkdirSync("checks");
    const write = text => fs.writeFileSync(file, text);
    write(JSON.stringify(base));
    const run = data => {
      fs.writeFileSync("report.json", data);
      const fd = fs.openSync("report.json", "r");
      try { return speedBudget("main", fd); } finally { fs.closeSync(fd); }
    };
    const actual = JSON.stringify({ ...report, download: { ...count, samples: [Buffer.byteLength("abc".repeat(1001))] } });
    assert.deepEqual(run(actual).failures, []);
    git(dir, "add", file);
    git(dir, "commit", "-qm", "budget");
    assert.match(run(actual).failures[0], /3 bytes/);
    for (const ref of ["", "--help", "main:other", "absent", "m".repeat(257)]) refused(() => speedBudget(ref, -1));
    const long = " ".repeat(1048577);
    refused(() => run(long));
    write(long);
    refused(() => run(actual));
    write(JSON.stringify({ ...base, download: { ...count, samples: [3004], mode: "binds" } }));
    refused(() => run(actual));
    fs.unlinkSync(file);
    refused(() => run(actual));
    if (process.platform !== "win32") {
      fs.writeFileSync("other", JSON.stringify(base));
      fs.symlinkSync("../other", file);
      refused(() => run(actual));
    }
  } finally { process.chdir(cwd); }
});

test("a terminal supplies no report and a pipe stays readable through the last byte (#3448)", t => {
  const { fresh, git } = scratchRepositories("speed-input-");
  const dir = fresh("app"), cwd = process.cwd();
  git(dir, "commit", "-q", "--allow-empty", "-m", "start");
  process.chdir(dir);
  try {
    fs.mkdirSync("checks");
    fs.writeFileSync("checks/speed.json", JSON.stringify({ download: base.download }));
    const valid = JSON.stringify({ download: count });
    let terminal = true, input = Buffer.from(valid), at = 0;
    t.mock.method(tty, "isatty", fd => fd === 0 && terminal);
    // Opening the stream can switch a real pipe to nonblocking mode between writes.
    const stream = t.mock.getter(process, "stdin", () => { throw new Error("opened stdin"); });
    const read = fs.readSync;
    t.mock.method(fs, "readSync", (fd, ...args) => {
      if (fd !== 0) return read(fd, ...args);
      const [buffer, offset, length] = args;
      const n = input.copy(buffer, offset, at, at + Math.min(8192, length));
      at += n;
      return n;
    });

    const run = () => speedBudget("main");
    const unreadable = { message: /^FAIL: invalid speed report \(up to 1 MiB\)\. Mend:/u };
    assert.throws(run, unreadable);
    assert.equal(at, 0);
    terminal = false;
    const limit = 1 << 20;
    for (const size of [512, 233156, limit - 1, limit, limit + 1]) {
      input = Buffer.from(valid.padEnd(size));
      at = 0;
      if (size > limit) assert.throws(run, unreadable);
      else {
        const { notes, failures } = run();
        assert.match(notes[0], /download bytes: 3000\.\.3000 .* unchanged \(reports\)$/u);
        assert.deepEqual(failures, []);
      }
      assert.equal(at, size);
    }
    input = Buffer.from(valid + "!");
    at = 0;
    assert.throws(run, { message: /^FAIL: invalid speed report\. Mend:/u });
    assert.equal(stream.mock.callCount(), 0);
  } finally { process.chdir(cwd); }
});
