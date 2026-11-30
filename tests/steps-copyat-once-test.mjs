// Tests that the step checks read the project's manifest for the copy's folder once for a project and not once for each
// tracked file (#1750, rule 5 of SECURITY.md): the readers of the moved paths and the agent tools' files answer within 5 s
// at 20,000 tracked files beside a manifest of 300 KB. On the project the starter kit writes in a scratch folder. Node's
// own modules and git.
//
//   node tests/steps-copyat-once-test.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { project } from "../scripts/steps.mjs";
import { namers } from "../scripts/step-checks-moved.mjs";
import { toolFilesState } from "../scripts/step-checks-tool-files.mjs";
import { timed } from "../scripts/hostile.mjs";
import { kitIn } from "../scripts/steps-kit.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const dir = kitIn(scratchDir("steps-copyat-once-"))("an-npm-project", { packages: "." });
const MANY = 20000;
fs.appendFileSync(path.join(dir, "core-manifest.md"), `\n${"A line of notes that only makes the manifest large.\n".repeat(6000)}`);
const blob = execFileSync("git", ["hash-object", "-w", "--stdin"], { cwd: dir, input: "x\n", encoding: "utf8" }).trim();
execFileSync("git", ["update-index", "--add", "--index-info"], { cwd: dir, input: Array.from({ length: MANY }, (_, i) => `100644 ${blob}\tdocs/many/file-${i}.md\n`).join("") });
const size = fs.statSync(path.join(dir, "core-manifest.md")).size;

const [named, namedMs] = timed(() => namers(project(dir)));
ok(Array.isArray(named) && namedMs < 5000, `the files that can name a moved path, ${MANY} tracked beside a manifest of ${Math.round(size / 1e3)} KB: answered in ${namedMs} ms`, named);
const [state, stateMs] = timed(() => toolFilesState(project(dir)));
ok(typeof state?.key === "string" && stateMs < 5000, `the agent tools' files state, the same project: answered in ${stateMs} ms`, state);
done("the copy's folder read once for a project");
