// Without the parser, each strength failure in state-report-test.mjs must say how to install it (#2465).
// Node's own modules and git.
//
//   node tests/state-report-parser-test.mjs
import fs from "node:fs";
import path from "node:path";
import { run } from "../scripts/mutate.mjs";
import { root, scratchDir, tally, withoutGitVars } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const dir = scratchDir("state-report-parser-"), file = "tests/state-report-test.mjs";
for (const part of [file, "scripts", ".packages/parser/package.json", ".packages/parser/package-lock.json"]) {
  fs.cpSync(path.join(root, part), path.join(dir, part), { recursive: true });
}
const install = "node scripts/install.mjs parser";
const header = fs.readFileSync(path.join(dir, file), "utf8").split(/^import /mu, 1)[0];
ok(header.includes(install), "the test's header names the parser install command");

// A fresh checkout, with no install attempted by a job.
const env = withoutGitVars();
delete env.CORE_PACKAGES_UNREACHED;
const { result, err } = await run(file, dir, 30, env, undefined, 8192);
const failures = err.split(/^FAIL /mu).slice(1);
ok(result === "failed" && failures.length === (process.platform === "win32" ? 1 : 2)
  && failures.every(f => f.includes("strength baseline") && f.includes(install)),
  "each strength case fails with the parser install command when its packages are absent", err);
done("the state report's missing parser");
