// One Vitest run for Stryker (#2480). CLI filters match substrings even for absolute paths.
// Ask the project's own Vitest for the named module in every configured project and pool.
// Last line: yes
// Done: Refuse ambiguous paths and report only a completed run of the requested module.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { leadsOut } from "./guards.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

export const VITEST_FAILED = 42;

// An alias can redirect the entry without changing the reported module ID.
// Vitest resolves the file and can then load it by its Vite URL. Ask Vite about
// both names before running any project. Aliases on imports remain in effect.
async function checkEntry(id, { config, environments }) {
  const url = id.startsWith(config.root + "/") ? id.slice(config.root.length) : path.posix.join("/@fs/", id);
  const targets = Object.values(environments);
  if (!targets.length) throw new Error("no Vite environment");
  for (const { pluginContainer } of targets) {
    for (const name of [id, url]) {
      const resolved = await pluginContainer.resolveId(name);
      if (resolved?.id !== id || resolved.external) throw new Error("no exact Vitest entry");
    }
  }
}

// A suite can pass without running a case (all skipped, or passWithNoTests).
function executed(module) {
  for (const test of module.children.allTests()) {
    const { state } = test.result();
    if (state === "passed" || state === "failed") return true;
  }
  return false;
}

// A project can finish before another. Match by specification, regardless of order.
function outcome(id, tasks, { testModules, unhandledErrors }) {
  if (unhandledErrors?.length || testModules.length !== tasks.length) throw new Error("incomplete Vitest run");
  const expected = new Set(tasks);
  let failed = false;
  for (const module of testModules) {
    if (module.moduleId !== id || !expected.delete(module.id) || !executed(module)) throw new Error("no exact Vitest result");
    const state = module.state();
    if (state === "failed") failed = true;
    else if (state !== "passed") throw new Error("incomplete Vitest result");
  }
  return failed;
}

async function run(bin, file) {
  // Vite strips a URL query or fragment when loading code, even in a directory name.
  // The resulting module can still report the original ID.
  const id = path.resolve(file).split(path.sep).join("/");
  if (/[?#]/u.test(id)) throw new Error("ambiguous Vitest module path");
  const api = fs.realpathSync.native(createRequire(path.resolve(bin)).resolve("vitest/node"));
  if (leadsOut("node_modules/vitest", api) || !fs.statSync(api).isFile()) throw new Error("no local vitest/node");
  process.env.TEST = process.env.VITEST = "true";
  process.env.NODE_ENV ??= "test";
  const { createVitest } = await import(pathToFileURL(api).href);
  const ctx = await createVitest("test", { watch: false, run: true });
  try {
    // Both initialise reporters and discover tests without running them. Vitest 3 calls it init.
    if (ctx.standalone) await ctx.standalone();
    else await ctx.init();
    const specs = ctx.getModuleSpecifications(id);
    if (!specs.length || specs.some(s => s.moduleId !== id || !s.taskId)) throw new Error("no exact Vitest specification");
    for (const spec of specs) await checkEntry(id, spec.project.vite);
    const tasks = specs.map(s => s.taskId);
    return outcome(id, tasks, await ctx.runTestSpecifications(specs));
  } finally { await ctx.close(); }
}

// A config can exit with either code before the tests run. Confirm the outcome on the
// dispatcher's dedicated pipe only after close. This is not isolation from project code.
if (started(import.meta.url)) {
  const code = await run(process.argv[2], process.argv[3]) ? VITEST_FAILED : 0;
  if (code) process.exitCode = code;
  fs.writeSync(3, Buffer.from([code]));
}
