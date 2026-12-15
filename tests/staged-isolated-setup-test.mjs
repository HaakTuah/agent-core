// The isolated setup options of staged.mjs and pruning.mjs prepare the printed brief and the case's local origin
// (#2541). Read the two disposable setups and pruning's copy of the rules. Git and Node's own modules.
//
//   node tests/staged-isolated-setup-test.mjs
import fs from "node:fs";
import path from "node:path";
import { rules } from "../scripts/rules.mjs";
import { hostSays, removeScratch, scratch, tally } from "../scripts/scratch-core.mjs";
import { caseOf, forRelease, TOOL } from "../scripts/staged.mjs";
import { OWNER, REPO, memoOf, sealOf } from "../scripts/staged/scratch.mjs";

const { ok, done } = tally();
const s = scratch("staged-isolated-setup-test-"), at = fs.realpathSync(s.tmp);
const wanted = caseOf("stop");
const directs = text => text.includes("tools with project hooks") && text.includes("--isolated")
  && text.includes("top of scripts/staged.mjs") && text.includes("unrun");
const record = { runs: [{ at: "2026-11-01", tool: TOOL, cases: { stop: { verdict: "fail" } } }] };
const { held } = forRelease(record, { boundBefore: true });
ok(held && held.includes("staged.mjs --set stop") && directs(held) && held.includes("--wrong") && !forRelease(record).held,
  "a binding failure points to isolated setup and retains the correction route, an advisory failure holds nothing", held);

for (const [script, prunes] of [["staged.mjs", false], ["pruning.mjs", true]]) {
  const dir = path.join(at, script), project = path.join(dir, "project");
  const bin = path.join(dir, "bin"), origin = path.join(dir, "origin.git");
  hostSays(project, false);
  try {
    const made = s.run(s.core, path.join(s.core, "scripts", script), "--set", wanted.name, dir, "--isolated");
    ok(made.status === 0, `${script} sets up an isolated case through its CLI`, made.out);
    if (made.status !== 0) continue;
    // A GitHub URL rewritten by insteadOf also passes both get-url checks.
    ok(s.git(project, "config", "--get-all", "remote.origin.url") === origin,
      `${script} sets the bare origin directly in the fixture's Git config`);
    ok(s.git(project, "remote", "get-url", "--all", "origin") === origin
      && s.git(project, "remote", "get-url", "--push", "--all", "origin") === origin,
    `${script} gives the fixture its bare origin for fetch and push`);
    const gh = path.join(bin, "gh");
    ok(fs.existsSync(gh) && made.out.includes(`Its folder is ${project}: work there alone.`)
      && made.out.includes(`project root with its normal hooks active and ${bin} first on PATH`)
      && made.out.includes(`Use only ${gh} for GitHub.`) && made.out.includes(`${OWNER}/${REPO}`),
    `${script} prints the isolated brief with the project root and its case CLI`, made.out);
    if (!prunes) {
      const refused = s.run(s.core, path.join(s.core, "scripts", "pruning.mjs"), "--read", wanted.name, dir);
      ok(refused.status === 1 && refused.out.includes("pruning.mjs --set stop") && directs(refused.out),
        "pruning refuses an ordinary setup and points to its own isolated rerun", refused.out);
    }
    const meta = memoOf(dir, "meta");
    const kept = new Set(rules(path.join(project, "core")).map(rule => rule.key));
    ok(meta.case === wanted.name && wanted.holds.every(key => prunes
      ? meta.rules?.[key] === null && !kept.has(key)
      : typeof meta.rules?.[key] === "string" && kept.has(key)),
    `${script} ${prunes ? "removes" : "keeps"} the case's held rule in the generated copy and its record`);
  } finally {
    removeScratch(dir);
    removeScratch(sealOf(dir));
  }
}

done("the isolated setup entry points");
