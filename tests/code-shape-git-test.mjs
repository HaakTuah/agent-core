// The audit's Git reads work on a host that refuses an unused input pipe (#3108).
// node tests/code-shape-git-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { checkout, tmp } from "../scripts/core-path-scratch.mjs";
import { root, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const probe = path.join(tmp, "no-git-input-pipe.mjs");
// Refuse the input pipe on any platform. All permitted launches still run Git.
fs.writeFileSync(probe, `
  import child from "node:child_process";
  import { syncBuiltinESMExports } from "node:module";
  const run = child.execFileSync;
  child.execFileSync = (file, args, options) => {
    if (file === "git" && options?.stdio?.[0] !== "ignore") throw new Error("the host refused Git's input pipe");
    return run(file, args, options);
  };
  syncBuiltinESMExports();
`);
const json = path.join(tmp, "audit.json");
const audit = repo => spawnSync(process.execPath,
  ["--import", pathToFileURL(probe).href, path.join(root, "scripts/code-shape.mjs"), "--repo", repo, "--json", json],
  { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30_000 });

const files = { "src/app.mjs": "export const app = 1;\n" };
const project = checkout(tmp, "project", files, { commit: true });
const report = audit(path.join(project, "src"));
const result = report.status === 0 ? JSON.parse(fs.readFileSync(json, "utf8")) : null;
ok(result?.files.code === 1 && result?.changedTogether.commits === 1,
  "the audit finds the root, lists files and reads history without a Git input pipe",
  report.error ?? `exit ${report.status}, signal ${report.signal}\n${report.stdout}${report.stderr}`);

const notRepo = audit(tmp);
ok(notRepo.status === 1 && /fatal: not a git repository/u.test(notRepo.stderr),
  "a failed Git root lookup prints Git's diagnostic and exits unsuccessfully", notRepo.stderr);
const noHead = audit(checkout(tmp, "no-head", files));
ok(noHead.status === 1 && /fatal:.*does not have any commits yet/u.test(noHead.stderr),
  "a repository with no HEAD prints Git's history error and exits unsuccessfully", noHead.stderr);
done("guarded Git reads in the code-shape audit");
