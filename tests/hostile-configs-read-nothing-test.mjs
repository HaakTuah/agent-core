// Hostile tests of read-nothing.mjs's readNothing (#459) (SECURITY.md, rule 5; the cases each file tries stand in
// scripts/hostile.mjs, "what the tests of the readers of a project's configs share"). Run by the core's tests workflow
// (.github/workflows/tests.yml). Git and Node's own modules.
//
//   node tests/hostile-configs-read-nothing-test.mjs
import fs from "node:fs";
import path from "node:path";
import { gitSync } from "../scripts/git-entry.mjs";
import { SAFE } from "../scripts/revision.mjs";
import { Refused } from "../scripts/shape-config.mjs";
import { listArgs } from "../scripts/shape-files.mjs";
import { mended } from "../scripts/mend.mjs";
import { ownFiles } from "../scripts/own-files.mjs";
import { readNothing } from "../scripts/read-nothing.mjs";
import { BIG, SHAPE, configProject, timed } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { p, outside, write, gitP, confined } = configProject("read-nothing");
let said, ms;

// ---- read-nothing.mjs: the shape config and the manifest, read for the checks that read nothing (#459) ----
// (a config whose pathspecs leave the project, reach its whole tree or run long, one of the wrong type, and a manifest
// that names a config with markup or a path out: each is read in time as the shape check reads it, a config the check
// cannot read naming no check, a config not there naming it with that why, and no file outside the project listed)
{
  // (read as the steps read the project: its own files alone, through own-files.mjs, listed afresh at each call)
  const shapeAt = "checks/shape.json", readP = f => ownFiles(p).read(f);
  const named = (config, manifest = "") => { if (config === null) fs.rmSync(path.join(p, shapeAt), { force: true }); else { write(shapeAt, typeof config === "string" ? config : JSON.stringify(config)); gitP("add", "-A"); } return readNothing(p, manifest, readP); };
  const shapeSaid = l => l.find(n => n.script === "scripts/shape.mjs");
  for (const [c, what] of [[{ ...SHAPE, code: ["../outside/"] }, "a path that leaves the project"], [{ ...SHAPE, code: [outside] }, "an absolute path outside"], [{ ...SHAPE, code: [":(top)../"] }, "a magic pathspec"],
    [{ ...SHAPE, code: "src/" }, "code that is no list"], ["<b>", "markup"], ["", "nothing at all"]]) {
    let thrownBy = null, said = null;
    try { said = named(c); } catch (e) { thrownBy = e; }
    ok(thrownBy === null && !(shapeSaid(said)?.why ?? "").includes("outside"), `read-nothing.mjs: a shape config with ${what} is read as the check reads it, no file outside the project listed and nothing thrown`);
  }
  // #3237: probe the same Git command independently. Require a usable answer wherever
  // the command fits, and a specific refusal only when the system cannot launch it.
  const tooLong = result => result instanceof Refused && mended(`FAIL: ${result.message}`) &&
    /git ls-files.*command line.*Mend: .*shorten.*pathspecs/u.test(result.message) && !/private-|src\/d/u.test(result.message);
  const noCode = result => Array.isArray(result) && /no file the check's readers know/u.test(shapeSaid(result)?.why ?? "");
  let paths;
  [said, ms] = timed(() => {
    paths = Array.from({ length: BIG }, (_, i) => `src/d${i}/`);
    try { return named({ ...SHAPE, code: paths }); }
    catch (e) { if (e instanceof Refused) return e; throw e; }
  });
  const probe = gitSync([...SAFE, ...listArgs(paths)], { cwd: p, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const limit = probe.error?.code === "E2BIG" || probe.error?.code === "ENAMETOOLONG";
  ok(ms < 5000 && (limit ? tooLong(said) : !probe.error && probe.status === 0 && probe.stderr === "" && probe.stdout === "" && noCode(said)),
    `read-nothing.mjs: ${BIG} pathspecs give ${limit ? "a command length mend" : "a verified empty list"} in ${ms} ms`);
  write("src/demo/index.js", "export const x = 1;\n");
  ok(noCode(named({ ...SHAPE, code: ["src/demo/*.py"] })) && !shapeSaid(named(SHAPE)), "a short listing distinguishes absent and present code");
  ok(/holds no `checks\/shape\.json`/u.test(shapeSaid(named(null))?.why ?? ""), "read-nothing.mjs: a project with no shape config is said to have none, never to name nothing");
  // (a config outside the project, which would change the verdict were it read: the manifest that names it gets the
  // verdict of no config at all)
  fs.writeFileSync(path.join(outside, "x.json"), JSON.stringify({ ...SHAPE, code: ["."] }));
  // (markup is no path, so the kit's config is read in its place; a path out is read as no config)
  // (and a link in the project to that config, at the file or at a folder on its way, is read as no config too)
  const links = process.platform === "win32" ? [] : [["checks/linked.json", path.join(outside, "x.json")], ["away", outside]];
  for (const [at, to] of links) { fs.symlinkSync(to, path.join(p, at)); gitP("add", "-A"); }
  for (const [m, none] of [["| *shape check* | `<img src=x>.json` |", false], ["| *shape check* | `../outside/x.json` |", true], ...(links.length ? [["| *shape check* | `checks/linked.json` |", true], ["| *shape check* | `away/x.json` |", true]] : [])]) {
    let thrownBy = null, said = null;
    try { said = named(SHAPE, m); } catch (e) { thrownBy = e; }
    ok(thrownBy === null && /holds no `/u.test(shapeSaid(said)?.why ?? "") === none, `read-nothing.mjs: a manifest that names the shape config as ${m.split("`")[1]} is read with nothing thrown and nothing outside read`);
  }
  for (const [at] of links) fs.rmSync(path.join(p, at));
  if (links.length) gitP("add", "-A");
  fs.rmSync(path.join(outside, "x.json"));
  fs.rmSync(path.join(p, shapeAt), { force: true });
  gitP("add", "-A");
}
ok(confined(), "read-nothing.mjs: nothing was written outside the project");
done("read-nothing.mjs's hostile configs");
