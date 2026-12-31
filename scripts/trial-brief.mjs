#!/usr/bin/env node
// The release builder's brief. Only core evidence can qualify a release (#534, #1528).
// Last line: yes
// Done: refuse other repositories and evidence that does not stand for this commit.
import { aCommit, parseBounded } from "./guards.mjs";
import { fixtures, AGAIN } from "./trial-fixtures.mjs";
import { CORE } from "./core-address.mjs";
import { started } from "./started.mjs";
import { ghApi } from "./labels.mjs";
import { held } from "./release.mjs";
import { fullRun, inFull } from "./full-tests.mjs";
import { RECORD_HOLD, TRIAL_BRANCH } from "./release-trial.mjs";
import { own as ownMend } from "./own-mend.mjs";

export function brief(sha, source) {
  return [
    `# The core fixture trial at ${sha.slice(0, 7)}`,
    "",
    `Read core-changes/releases.md and the release issue. Check \`git ls-remote https://github.com/${CORE} refs/heads/agents-stop\`. Stop where the branch stands. Keep all release and trial holds.`,
    `${RECORD_HOLD} Never mark a trial to test the transition.`,
    `1. In a fresh full clone of the core, mark the trial with \`git push origin ${sha}:refs/heads/${TRIAL_BRANCH}\`. Never force it. Stop and tell the orchestrator if the mark cannot be confirmed.`,
    `2. Review the core's tests.yml push run ${source.run}, attempt ${source.attempt}, for ${sha}. Check every upgrade part and the install. Use no incorporating repositories, sync drafts or project jobs. Keep all additional release requirements and independent evaluation. Report any gap and hold the record.`,
    `3. In that clone run \`node scripts/adoption.mjs --at ${sha} > <scratch>/adoption.txt\` outside all project work, with the output in a fresh folder outside every repository. Require success. Report growth with the release.`,
    `4. From up-to-date main in the core on a branch of its own, run \`node scripts/release.mjs --trial ${sha} --adoption <scratch>/adoption.txt\`. Verify the attempt still matches the evidence reviewed. Repeat the review on change. A fix needs a fresh trial at its own commit.`,
    `5. Only after activation and once all applicable steps pass, submit reports/release-trial.json alone in its own core pull request. Give aggregate synthetic results and limitations. Hosted checks in incorporating projects remain unverified. Only the release workflow may cut after merge and all checks. Clean up the scratch folder.`,
  ].join("\n");
}

// Why the commit `sha` cannot carry the cut, or null (core-changes/releases.md, "A trial's brief is written by a tested
// script"; #1673): its push's checks have not all passed, or no run of the tests in full stands on it that passed or was
// started by hand and is still going (the cut then waits for it). It reads what the cut reads (releases.mjs's `held`,
// release.mjs's `fullRun`), through the routes release.yml builds, the tests' runs paged. A read that fails refuses too.
export function carryWhy(sha, gh = ghApi) {
  const start = "start the tests workflow by hand on main's newest commit (its page under Actions), naming no part";
  try {
    const route = `repos/${CORE}/actions`;
    const tip = gh(`repos/${CORE}/commits/main`, "--jq", ".sha").trim();
    const list = parseBounded(gh(`${route}/runs?head_sha=${sha}&branch=main&event=push&per_page=100`));
    const rows = gh("--paginate", "-X", "GET", `${route}/workflows/tests.yml/runs`, "-f", `head_sha=${sha}`, "-f", "branch=main", "-F", "per_page=100", "--jq", ".workflow_runs[]");
    const full = { workflow_runs: rows.split("\n").filter(l => l.trim()).map(l => parseBounded(l)) };
    const pushed = held(list).map(r => `a check of its push: ${r}`);
    const handGoing = inFull(full).some(r => r?.event === "workflow_dispatch" && r?.status !== "completed");
    const why = handGoing ? null : fullRun(full, sha !== tip);
    const stated = why?.startsWith("the tests in full (");
    const reasons = [...pushed, ...why ? [stated ? why : "no run of the tests in full stands on it"] : []];
    if (!reasons.length) return null;
    const going = r => /: (in_progress|queued|waiting|pending|requested)$/.test(r);
    const mend = reasons.every(going) ? "wait for them to finish, then try this commit"
      : sha !== tip ? "main has moved on from it, so try main's newest commit once its push's checks have passed and a run of the tests in full has passed or been started by hand on it"
      : pushed.some(r => /: (failure|cancelled|timed_out|action_required|startup_failure|stale)$/.test(r)) ? "fix what failed on main, then try main's newest commit once its push's checks have passed and a run of the tests in full has passed or been started by hand on it"
      : `${start}; the trial may start once that run is going, the cut waiting for it to pass`;
    return ownMend`the commit cannot carry the cut, so a trial on it is spent for nothing: ${reasons.join("; ")}. Mend: ${mend}`;
  } catch { return ownMend`the checks on the commit could not be read, and a trial on a commit that cannot carry the cut is spent for nothing. Mend: run it again where gh answers for the core's runs`; }
}

export function run(args, gh = ghApi) {
  const [sha] = args;
  if (args.length !== 1 || !aCommit(sha)) return { why: ownMend`a trial takes only the full commit of the core. Mend: run \`node scripts/trial-brief.mjs <the full SHA>\`` };
  const blocked = carryWhy(sha, gh);
  if (blocked) return { why: blocked };
  const source = fixtures(sha, gh);
  return source ? { text: brief(sha, source) } : { why: AGAIN };
}

if (started(import.meta.url)) {
  const got = run(process.argv.slice(2));
  if (got.why) { console.error(`FAIL: ${got.why}`); process.exitCode = 1; } else console.log(got.text);
}
