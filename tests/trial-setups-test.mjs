// Guards step 9 of #692's point 13 plan (reports/2026-12-05-the-reading-trial-plan.md): each setup of the trial made
// from its start commit S by what reports/2026-12-05-the-reading-trial-setups/ holds, the readers' patch all four take,
// then the setup's list (scripts/replay-ops.mjs, committed by replay-start.mjs's applySetup as on a replay's copy) and
// its own patch, gives the tree of its branch trial/692-A to -D byte for byte (the tree's hash); the readers' patch
// changes the two readers alone, and B's patch the mends alone, none of the reading; and each setup's recorded commit,
// where this clone holds it, holds that tree. It reads S from this clone: where the clone holds it not (a shallow
// checkout, as the suites' jobs are), it says `not run:` and asserts the patches' paths alone, and `git fetch --unshallow
// origin main` lets it run. On scratch repositories that borrow this clone's objects and write none of their own into it.
//
//   node tests/trial-setups-test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { root, scratchDir, tally, withoutGitVars } from "../scripts/scratch-core.mjs";
import { applySetup } from "../scripts/replay-start.mjs";
import { gitExec, gitSync } from "../scripts/git-entry.mjs";

const { ok, done } = tally();
const HERE = path.join(root, "reports", "2026-12-05-the-reading-trial-setups");
const record = JSON.parse(fs.readFileSync(path.join(HERE, "setups.json"), "utf8"));
const env = { ...withoutGitVars(), GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_AUTHOR_DATE: "2026-12-05T00:00:00Z", GIT_COMMITTER_DATE: "2026-12-05T00:00:00Z" };
const git = (dir, ...args) => gitExec(["-c", "commit.gpgsign=false", ...args], { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).trim();
// (the paths a patch changes, each once, read from its diff headers)
const pathsOf = file => [...new Set([...fs.readFileSync(path.join(HERE, file), "utf8").matchAll(/^diff --git a\/(\S+) b\/(\S+)$/gmu)].flatMap(m => [m[1], m[2]]))].sort();

ok(JSON.stringify(pathsOf(record.patch)) === JSON.stringify(["scripts/staged/adviser-starts.mjs", "scripts/ways.mjs"]), "the readers' patch all four setups take changes step 4's two readers alone", pathsOf(record.patch).join(" "));
ok(pathsOf(record.setups.B.patch).every(p => p === ".github/sizes.json" || p === "scripts/steps-kit.mjs" || p.startsWith("tests/")),
  "B's own patch changes the mends alone (the size marks' past list, the test kit and tests), so B's hiding is its list's whole", pathsOf(record.setups.B.patch).join(" "));

if (gitSync(["cat-file", "-e", `${record.start}^{commit}`], { cwd: root, env }).status !== 0) {
  console.log(`not run: S, ${record.start}, is not in this clone (a shallow checkout). Mend: git fetch --unshallow origin main, then run this again`);
} else {
  const dir = scratchDir("trial-setups-");
  git(dir, "init", "-q");
  fs.writeFileSync(path.join(dir, git(dir, "rev-parse", "--git-path", "objects/info/alternates")), `${path.resolve(root, git(root, "rev-parse", "--git-path", "objects"))}\n`);
  git(dir, "checkout", "-q", "-b", "start", record.start);
  git(dir, "apply", "--index", path.join(HERE, record.patch));
  git(dir, "-c", `core.hooksPath=${os.devNull}`, "commit", "-q", "--no-verify", "-m", "S with the readers' patch");
  const shared = git(dir, "rev-parse", "HEAD");
  for (const [name, setup] of Object.entries(record.setups)) {
    git(dir, "checkout", "-q", "-f", "-B", `setup-${name}`, shared);
    git(dir, "clean", "-q", "-f", "-d");
    let why = "";
    try {
      if (setup.ops) applySetup(dir, fs.readFileSync(path.join(HERE, setup.ops), "utf8"));
      if (setup.patch) git(dir, "apply", "--index", path.join(HERE, setup.patch));
    } catch (e) { why = e.message; }
    const tree = why ? "" : git(dir, "write-tree");
    ok(!why && tree === setup.tree, `setup ${name}: S, the readers' patch${setup.ops ? `, ${setup.ops} applied whole and ${setup.patch}` : " alone"} give its tree byte for byte (${setup.tree})`, why || tree);
    const held = gitSync(["rev-parse", "--verify", "-q", `${setup.commit}^{tree}`], { cwd: root, env, encoding: "utf8" });
    if (held.status === 0) ok(held.stdout.trim() === setup.tree, `setup ${name}: its recorded commit, ${setup.commit}, holds that tree`, held.stdout.trim());
    else console.log(`not run: setup ${name}'s commit, ${setup.commit}, is not in this clone. Mend: git fetch origin trial/692-${name}, then run this again`);
  }
}
done("the trial's setups made from S");
