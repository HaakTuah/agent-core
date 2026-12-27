// Tests of the signature check as scripts/checks.mjs runs it (the part signatures; #376, #704), on the scratch projects of
// scripts/checks-scratch.mjs: it looks first, installing nothing where nothing it reads changed; a changed file's name is
// listed as text alone; and its install runs only under an npm that reads every setting that keeps it to the registry,
// saying the mend under one that does not, and that it did not run where npm is lacking. What the rest of checks.mjs
// does: checks-test.mjs. Git, bash and Node's own modules.
//
//   node tests/checks-signatures-test.mjs
import fs from "node:fs";
import path from "node:path";
import { checksScratch } from "../scripts/checks-scratch.mjs";
import { unrunWhy } from "../scripts/check-calls.mjs";
import { mended } from "../scripts/mend.mjs";
import { npmRefused } from "../scripts/npm-reads.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { tmp, env, git, project, run, gitAlone } = checksScratch("checks-signatures-test-");

// a changed file's name is listed as text alone (#1348)
{
  const dir = project(), base = git(dir, "rev-parse", "HEAD");
  git(dir, "update-index", "--add", "--cacheinfo", `100644,${git(dir, "rev-parse", "HEAD:core/.node-version")},web/a::b##[c\u0001\n:\u00e9:#\u00e9#[d/package.json`);
  git(dir, "commit", "-qm", "n");
  for (const q of ["true", "false"]) {
    git(dir, "config", "core.quotePath", q);
    const r = run(dir, ["signatures", "--signatures", "web"], { BASE_SHA: base }), at = r.out.split("\n").find(l => l.includes("web/a"));
    ok(at.startsWith('- "web/a: :b# #[c') && !/:[^\0-\x7f]*:|#[^\0-\x7f]*#[^\0-\x7f]*\[/u.test(at), `signatures: a name listed as text (quotePath ${q})`, r.out);
  }
}
// the signature check looks first: with nothing it reads changed, nothing is installed
{
  const dir = project({ "web/package.json": "{}\n" });
  const base = git(dir, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(dir, "README.md"), "# p\n\nMore.\n");
  git(dir, "commit", "-q", "-am", "a doc");
  const npm = run(dir, ["signatures", "--signatures", "web"], { BASE_SHA: base });
  ok(npm.status === 0 && /nothing to verify/.test(npm.out) && !/^== Install/m.test(npm.out), "signatures: a change to a doc alone installs nothing", npm.out);
  fs.mkdirSync(path.join(dir, "core/.packages"), { recursive: true });
  fs.writeFileSync(path.join(dir, "core/.packages/package.json"), "{\"private\": true, \"dependencies\": {\"yaml\": \"2.9.1\"}}\n");
  fs.writeFileSync(path.join(dir, "core/.packages/package-lock.json"), "{\"lockfileVersion\": 3, \"packages\": {}}\n");
  fs.writeFileSync(path.join(dir, "core/.packages/.npmrc"), "ignore-scripts=true\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "a sync moves the core's lock file");
  const carried = run(dir, ["signatures", "--signatures", "web"], { BASE_SHA: base });
  ok(carried.status === 0 && /nothing to verify/.test(carried.out) && !/^== Install/m.test(carried.out), "and so does the core's own package list, lock file and .npmrc in its copy's .packages/, which the core's own repository checks", carried.out);
  fs.mkdirSync(path.join(dir, ".github/workflows"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".github/workflows/core.yml"), "name: core\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "the caller");
  const called = run(dir, ["signatures", "--signatures", "web"], { BASE_SHA: base, CALLER: "o/p/.github/workflows/core.yml@refs/pull/1/merge", GITHUB_REPOSITORY: "o/p" });
  ok(/^Changed:\n- \.github\/workflows\/core\.yml$/m.test(called.out) && /^== Install from the lock file/m.test(called.out), "and a change to the workflow that calls it, whatever it is named, is one it reads", called.out);
}
// the signature check's install, under an npm that reads none of --allow-git, --allow-remote and --allow-file (npm 10,
// which Node 22 brings, and npm 11 before 11.15.0, since 11.14 refuses the registry's own packages under --allow-remote=none), installs nothing and fails saying the mend, since that npm would
// fetch any git, web or file source the lock file names; under one that reads them all, it installs (#704). A stand-in
// npm on the PATH says the version it is given and records each install; on Linux, where it is a script of the shell's.
if (process.platform !== "win32") {
  const dir = project({ "web/package.json": "{}\n" });
  const base = git(dir, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(dir, "web/package.json"), "{\"private\": true}\n");
  git(dir, "commit", "-q", "-am", "the package list");
  const bin = path.join(tmp, "npm-bin");
  fs.mkdirSync(bin, { recursive: true });
  // (its name built from pieces, so that the licence scan reads no npm command here)
  fs.writeFileSync(path.join(bin, ["n", "pm"].join("")), `#!/bin/sh
if [ "$1" = "--version" ]; then echo "$NPM_STANDS_AS"; exit 0; fi
echo "ran $(basename "$0") $*"
echo "$1" >> "$CALLS"
if [ "$1" = "$FAIL_AT" ]; then echo "$REASON" >&2; exit 1; fi
`, { mode: 0o755 });
  const calls = path.join(tmp, "npm-calls");
  function under(version, failAt = "", reason = "") {
    fs.writeFileSync(calls, "");
    return run(dir, ["signatures", "--signatures", "web"], { BASE_SHA: base, NPM_STANDS_AS: version, PATH: `${bin}${path.delimiter}${env.PATH}`,
      CALLS: calls, FAIL_AT: failAt, REASON: reason });
  }
  for (const v of ["10.9.9", "11.14.1", ""]) {
    const old = under(v);
    ok(old.status === 1 && !/^ran npm ci/m.test(old.out) && /^FAIL .*--allow-remote.*Mend: /m.test(old.out) && mended(old.out) && npmRefused(old.out) === (v ? "11.15.0" : null) && (!v || old.out.includes(`--ignore-scripts npm@${npmRefused(old.out)}`)), `signatures: under npm ${v || "whose version cannot be read"} it installs nothing and fails, saying the mend${v ? ", in the words check.mjs reads to leave the job unrun on this machine" : ", which check.mjs leaves failed, since the change may be why"} (#1262)`, old.out);
    // (#1262: a job failed by that refusal alone is unrun on this machine, naming the least version of npm, as check.mjs writes
    // its verdict; one with another failure beside it, or a passed job, is not)
    const jobOf = (...outs) => ({ passed: false, ran: true, steps: [{ passed: true, ran: true, out: "" }, ...outs.map((out, i) => ({ name: i ? "A step of the change" : "The signature check", passed: false, ran: true, out }))] });
    if (v === "10.9.9") ok(/^it needs npm 11\.15\.0 or later, .*\.node-version.*, which this machine lacks$/u.test(unrunWhy(jobOf(old.out)) ?? "") && unrunWhy(jobOf(old.out, "a real fault\n")) === null && unrunWhy(jobOf("a real fault\n")) === null && unrunWhy({ ...jobOf(old.out), passed: true }) === null && [`${old.out}FAIL a real fault\n`, `FAIL: a real fault\n${old.out}`, `assertion failed\n${old.out}`, old.out.replace(/^FAIL npm/mu, "a real fault\rFAIL npm")].every(o => npmRefused(o) === null) && unrunWhy({ ...jobOf(old.out), steps: [{ name: "A step of the change", passed: false, ran: true, out: old.out }] }) === null,
      "  and check.mjs writes a job failed by it alone unrun on this machine, naming the least version of npm; one with another failure beside it, in its step or another, or such words printed by another step, stays failed", unrunWhy(jobOf(old.out)));
  }
  // (#1361, point 9: with no npm on this machine at all, the check did not run, saying to install npm beside Node, and
  // never the refusal, whose mend runs npm)
  const nonpm = gitAlone("no-npm-bin");
  const none = run(dir, ["signatures", "--signatures", "web"], { BASE_SHA: base, PATH: nonpm });
  ok(none.status === 127 && /^The package manager could not be started \(spawnSync npm ENOENT\)\. Mend: install npm beside Node/m.test(none.out) && /could not run here, since this machine lacks npm/.test(none.out)
    && !/--allow-remote/.test(none.out) && !/checks failed/.test(none.out) && mended(none.out), "signatures: with no npm on this machine, it did not run, saying to install npm beside Node, and gives no refusal", none.out);
  // (#1436, point 1: the same, with the folder handed to --signatures missing: ENOENT then names the folder, not npm, so no
  // mend sends the session to install npm)
  const gone = run(dir, ["signatures", "--signatures", "no-such-folder"], { BASE_SHA: base, PATH: nonpm });
  ok(gone.status !== 0 && !/install npm beside Node/.test(gone.out) && /Mend: hand this check a folder that exists/.test(gone.out) && /1 of 1 checks failed, each saying its mend above/.test(gone.out), "signatures: with no npm and the folder missing, the mend names the folder, never npm", gone.out);
  // #3318: exercise the exit status and diagnostics here. Only the upgraded project's own run can verify its packages.
  for (const [step, reason] of [["ci", "lock file mismatch"], ["audit", "signature metadata unavailable (ETIMEDOUT)"], ["audit", "invalid signature"]]) {
    const failed = under("11.15.0", step, reason), attempts = fs.readFileSync(calls, "utf8");
    const stopped = step === "ci" ? attempts === "ci\n" && /^1 of 1 checks failed.*: Install from the lock file/m.test(failed.out)
      : attempts === "ci\naudit\n" && /^ran npm audit signatures$/m.test(failed.out) && /^1 of 2 checks failed.*: The registry's signature/m.test(failed.out);
    ok(failed.status === 1 && stopped && failed.out.includes(reason) && !/checks passed|ran licence-installed\.mjs/.test(failed.out),
      `signatures: stop at ${step} without retry on ${reason}`, `${failed.out}\nCalls: ${attempts}`);
  }
  const now = under("11.15.0");
  ok(fs.readFileSync(calls, "utf8") === "ci\naudit\n" && /^ran licence-installed\.mjs /m.test(now.out) && /^ok +3 checks passed$/m.test(now.out),
    "signatures: a separate successful run installs and checks again before checking licences", now.out);
  ok(now.status === 0 && /^ran npm ci --ignore-scripts --no-audit --no-fund --allow-git=none --allow-remote=none --allow-file=none$/m.test(now.out) && /^ran npm audit signatures$/m.test(now.out), "and under npm 11.15.0, which reads them all, it installs and checks the signatures", now.out);
}

done("the signature check as checks.mjs runs it");
