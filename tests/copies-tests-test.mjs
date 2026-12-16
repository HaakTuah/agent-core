// Checks the copies check's part for a test that holds a copy of product code (scripts/copies-tests.mjs, run by
// scripts/copies.mjs; #460, point 3): which files are tests, which copies are of the kind, and, in a small project made
// for it, that a new copy of product code in a test fails saying its mend, a copy between two product files or two
// tests keeps the check's ordinary failure, the old ones the baseline lists are noted at every run, and a project whose
// config names no "tests" sees no kind. On Linux and on Windows. Git and Node's own modules only.
//
//   node tests/copies-tests-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { parserLeftOut } from "../scripts/packages.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { ofTest, standing, testFiles } from "../scripts/copies-tests.mjs";

let failed = 0;
const ok = (cond, what, detail = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) { failed++; if (detail) console.log(`     ${detail.replaceAll("\n", "\n     ")}`); } };

// ---- which files are tests, and which copies are of the kind ----
const code = new Set(["src/a.mjs", "test/a.test.mjs", "test/b.test.mjs"]);
const listed = [];
const ls = specs => { listed.push(specs); return ["src/a.mjs", "test/a.test.mjs", "test/b.test.mjs", "docs/x.md"].filter(f => specs.some(s => f.startsWith(s))); };
const tests = testFiles(["test/"], code, ls);
ok([...tests].join() === "test/a.test.mjs,test/b.test.mjs", "the tests are the files of the config's \"tests\" that the check reads as code", [...tests].join());
ok(testFiles([":!test/skip.mjs"], code, ls).size === 0 && listed.length === 1, "a list of exclusions alone names no test, and git is not asked for every file");
ok(testFiles([], code, ls).size === 0, "no \"tests\" names none");
ok(ofTest(["src/a.mjs", "test/a.test.mjs"], tests) && ofTest(["test/a.test.mjs", "src/a.mjs", "test/b.test.mjs"], tests), "a copy in a test and in a file that is none is of the kind");
ok(!ofTest(["src/a.mjs", "src/b.mjs"], tests) && !ofTest(["test/a.test.mjs", "test/b.test.mjs"], tests) && !ofTest(["src/a.mjs"], new Set()), "a copy between two product files, or two tests, or with no tests named, is not");
const two = [{ places: ["a:1-9", "b:2-10"] }];
ok(standing([], String).length === 0 && standing(two, String).join("|").startsWith("note 1 old copy of product code stands in tests") && standing(two, String)[1] === "  a:1-9 and b:2-10",
  "the old ones are noted at every run, by their places, and none is no note");
ok(standing(Array(12).fill(two[0]), String).length === 12 && standing(Array(12).fill(two[0]), String).at(-1) === "  and 2 more", "the note lists ten places and counts the rest");

// ---- the check, in a project ----
const here = fileURLToPath(new URL("../scripts/", import.meta.url));
const dir = scratchDir("copies-tests-test-");
// (made-up code: a function of ten statements, each its own line, more than 240 characters, so it is a run the check reads)
const body = (name, rate) => [`export function ${name}(items, discount) {`, "  let subtotal = 0, delivered = 0;", "  for (const item of items) {",
  "    if (item.price > 0 && item.available) { subtotal += item.price * item.count; }", "    if (item.delivery) { delivered += item.delivery * item.count; }", "  }",
  `  const reduced = Math.round(subtotal * (1 - discount) * ${rate});`, "  const shipping = delivered > 100 ? 0 : Math.round(delivered * 1.1);", "  const label = `invoice for ${items.length} items with shipping`;",
  "  return { reduced, shipping, label, whole: reduced + shipping };", "}", ""].join("\n");
const LINES = body("invoice", 1);
try {
  const put = (f, text) => { fs.mkdirSync(path.join(dir, path.dirname(f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
  const drop = f => fs.rmSync(path.join(dir, f), { force: true });
  const g = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const commit = what => { g("add", "-A"); g("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "-m", what); return g("rev-parse", "HEAD").trim(); };
  fs.mkdirSync(path.join(dir, "core/scripts"), { recursive: true });
  for (const f of ["copies.mjs", "removal-retries.mjs", "copies-values.mjs", "copies-tests.mjs", "code-shape-lexer.mjs", "whole-output.mjs", "blobs.mjs", "guards.mjs", "own-mend.mjs", "rule-files.mjs", "runs-by-itself.mjs", "core-path.mjs", "own-read.mjs", "revision.mjs", "tool-hooks.mjs", "git-entry.mjs", "core-address.mjs", "started.mjs", "mend.mjs", "yaml-keys.mjs", "packages.mjs", "schemas.mjs", "core-owned.mjs"]) fs.copyFileSync(path.join(here, f), path.join(dir, "core/scripts", f));
  fs.cpSync(path.join(here, "schemas"), path.join(dir, "core/scripts/schemas"), { recursive: true });
  fs.cpSync(path.join(here, "..", ".packages"), path.join(dir, "core/.packages"), { recursive: true, filter: parserLeftOut });
  fs.copyFileSync(path.join(here, "..", ".gitignore"), path.join(dir, "core/.gitignore"));
  const config = more => put("checks/copies.json", `${JSON.stringify({ baseline: "checks/copies-baseline.json", code: ["src/*.mjs", "test/*.mjs"], prose: [], tests: ["test/"], ...more })}\n`);
  config({});
  put("checks/copies-baseline.json", '{ "windows": {} }\n');
  put("src/shop.mjs", LINES);
  put("test/shop.test.mjs", "import { invoice } from \"../src/shop.mjs\";\nconsole.log(invoice([], 0));\n");
  g("init", "-q");
  const base = commit("base");
  // (what a pull request holds is committed, so each run reads its files as git tracks them: staged here)
  const check = (env = {}, ...args) => {
    g("add", "-A");
    const r = spawnSync(process.execPath, ["core/scripts/copies.mjs", "checks/copies.json", ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, COPIES_BASE: "", ...env } });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };
  let r = check({ COPIES_BASE: base });
  ok(r.status === 0 && /^ok {3}no new copies \(0 old ones/m.test(r.out) && !/product code stand/.test(r.out), "a test that imports the product's code fails nothing and notes nothing", r.out);

  // (a test that writes the product's code out again fails as a kind of its own, with its mend)
  put("test/shop.test.mjs", `${LINES.replace("export function invoice", "function invoice")}console.log(invoice([], 0));\n`);
  r = check({ COPIES_BASE: base });
  ok(r.status === 1 && mended(r.out) && /^FAIL: a new copy of product code in a test: (src\/shop\.mjs:\d+-\d+ and test\/shop\.test\.mjs:\d+-\d+|test\/shop\.test\.mjs:\d+-\d+ and src\/shop\.mjs:\d+-\d+) \(it starts ".*"\)\. Mend: export the code from its product file and import it in the test, so that the test runs the code and not a copy of it$/m.test(r.out),
    "a copy of product code written into a test fails as a kind of its own, with its mend", r.out);
  r = check();
  ok(r.status === 1 && /^FAIL: a new copy of product code in a test: /m.test(r.out), "with no base it fails the same: the baseline lists what stands", r.out);

  // (the baseline lists it: the old copy is noted at every run, a debt, and fails nothing)
  fs.rmSync(path.join(dir, "checks/copies-baseline.json"));
  g("add", "-A");
  r = check({}, "--first");
  ok(r.status === 0, "the first baseline lists the copy that stands", r.out);
  const old = commit("a copy of product code in a test, listed");
  r = check({ COPIES_BASE: old });
  ok(r.status === 0 && /^ok {3}no new copies \(1 old ones/m.test(r.out) && /^note 1 old copy of product code stands in tests, listed in the baseline: export the code from its product file[^\n]*\n {2}(src\/shop\.mjs:\d+-\d+ and test\/shop\.test\.mjs|test\/shop\.test\.mjs:\d+-\d+ and src\/shop\.mjs)/m.test(r.out),
    "an old copy of the kind is noted at every run, by its places, and fails nothing", r.out);
  put("test/shop.test.mjs", "import { invoice } from \"../src/shop.mjs\";\nconsole.log(invoice([], 0));\n");
  r = check({ COPIES_BASE: old });
  ok(r.status === 1 && /^FAIL: .*is gone or in fewer places|^FAIL: .*lists 1 windows that are gone/m.test(r.out) && !/product code stand/.test(r.out), "once the test imports the code, the baseline's window is to be lowered, as for any copy", r.out);
  r = check({ COPIES_BASE: old }, "--write");
  ok(r.status === 0 && check({ COPIES_BASE: old }).status === 0, "--write lowers it", r.out);
  const clean = commit("the test imports the code");

  // (a copy between two product files, or two tests, is no copy of the kind: the check's ordinary failure and mend)
  put("src/other.mjs", LINES.replace("invoice", "bill"));
  r = check({ COPIES_BASE: clean });
  ok(r.status === 1 && /^FAIL: a new copy: src\/other\.mjs:\d+-\d+ and src\/shop\.mjs:\d+-\d+ .*Mend: keep it in the one place it belongs and point there from the others$/m.test(r.out) && !/product code in a test/.test(r.out),
    "a copy between two product files fails as any copy does", r.out);
  drop("src/other.mjs");
  const OTHER = LINES.split("\n").map(l => l.replace("subtotal", "partial").replace("delivered", "carried").replace("invoice", "bill").replace("reduced", "lowered")).join("\n").replace(/\d+/g, n => String(Number(n) + 7)).replace("items", "goods").replace("label", "title");
  put("test/one.test.mjs", `${OTHER.replaceAll("const", "var")}// one\n`); put("test/two.test.mjs", `${OTHER.replaceAll("const", "var")}// two\n`);
  r = check({ COPIES_BASE: clean });
  ok(r.status === 1 && /^FAIL: a new copy: test\/one\.test\.mjs:\d+-\d+ and test\/two\.test\.mjs/m.test(r.out) && !/product code in a test/.test(r.out), "a copy between two tests fails as any copy does", r.out);
  // (a copy that also stands in a product file, whatever else holds it, is of the kind)
  put("test/one.test.mjs", `${LINES.replace("export function invoice", "function invoice")}// one\n`); put("test/two.test.mjs", `${LINES.replace("export function invoice", "function invoice")}// two\n`);
  r = check({ COPIES_BASE: clean });
  ok(r.status === 1 && /^FAIL: a new copy of product code in a test: /m.test(r.out), "a copy that stands in two tests and a product file is of the kind", r.out);
  drop("test/one.test.mjs"); drop("test/two.test.mjs");

  // (a run of code that matches a product's once names and numbers are set aside is reported as the kind, never failed)
  put("test/near.test.mjs", body("billing", 2).replace(/subtotal/g, "partial").replace(/delivered/g, "carried").replace(/reduced/g, "lowered").replace(/shipping/g, "freight").replace(/label/g, "title").replace(/whole/g, "sum"));
  r = check({ COPIES_BASE: clean });
  ok(r.status === 0 && /^note 1 run of code matches another once names and numbers are set aside, 1 of them a copy of product code in a test /m.test(r.out) && /^ {2}src\/shop\.mjs:\d+-\d+ and test\/near\.test\.mjs:\d+-\d+ \(a test and a product file\)$/m.test(r.out),
    "a run of code in a test that matches a product's but for names and numbers is reported as the kind, and fails nothing", r.out);
  drop("test/near.test.mjs");

  // (no "tests" in the config: no kind, and the same files fail as any copy does)
  config({ tests: undefined });
  put("test/shop.test.mjs", `${LINES.replace("export function invoice", "function invoice")}console.log(invoice([], 0));\n`);
  r = check({ COPIES_BASE: clean });
  ok(r.status === 1 && /^FAIL: a new copy: /m.test(r.out) && !/product code in a test/.test(r.out), "a config that names no tests reports no kind: the copy fails as any copy does", r.out);
} finally {
  removeScratch(dir);
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
