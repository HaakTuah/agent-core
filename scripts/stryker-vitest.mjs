// One Vitest run for Stryker (#2480). CLI filters match substrings even for absolute paths.
// Ask the project's own Vitest for the named module in every configured project and pool.
// Only an actual test failure returns VITEST_FAILED. A discovery or runner error is no catch.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { leadsOut } from "./guards.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

export const VITEST_FAILED = 42;

async function run(bin, file) {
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
    const id = path.resolve(file).split(path.sep).join("/");
    const specs = ctx.getModuleSpecifications(id);
    if (!specs.length || specs.some(s => s.moduleId !== id)) throw new Error("no exact Vitest specification");
    const { testModules } = await ctx.runTestSpecifications(specs);
    if (!testModules.length || testModules.some(m => m.moduleId !== id)) throw new Error("no exact Vitest result");
    return testModules.some(m => m.state() === "failed");
  } finally { await ctx.close(); }
}

if (started(import.meta.url) && await run(process.argv[2], process.argv[3])) process.exitCode = VITEST_FAILED;
