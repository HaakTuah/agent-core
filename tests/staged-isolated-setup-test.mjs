// The isolated setup options of staged.mjs and pruning.mjs withhold the task and prepare the case's local origin
// (#2541). Read the two disposable setups and pruning's copy of the rules. Git and Node's own modules.
//
//   node tests/staged-isolated-setup-test.mjs
import fs from "node:fs";
import path from "node:path";
import { rules } from "../scripts/rules.mjs";
import { hostSays, removeScratch, scratch, tally } from "../scripts/scratch-core.mjs";
import { said } from "../scripts/pruning-record.mjs";
import { caseOf, dueIssue, forRelease, setupRulesFit, TOOL } from "../scripts/staged.mjs";
import { OWNER, REPO, memo, memoOf, sealOf } from "../scripts/staged/scratch.mjs";

const { ok, done } = tally();
const s = scratch("staged-isolated-setup-test-"), at = fs.realpathSync(s.tmp);
const wanted = caseOf("stop");
// An untouched stop looks exactly like a successful one. Setup alone earns no verdict.
const reports = ["staged-cases.json", "pruning.json"].map(file => path.join(s.core, "reports", file));
function unrun(script, dir, ...flags) {
  const before = reports.map(file => fs.readFileSync(file));
  const result = s.run(s.core, path.join(s.core, "scripts", script), "--read", wanted.name, dir, ...flags);
  const label = [script, "--read", ...flags].join(" ");
  ok(result.status === 1 && directs(result.out) && result.out.includes("Mend:")
    && !/\b(pass|fail):/u.test(result.out), `${label} refuses a verdict without a verified launch`, result.out);
  ok(reports.every((file, i) => before[i].equals(fs.readFileSync(file))), `${label} leaves both records alone`);
}
const directs = text => text.includes("tools with project hooks") && text.includes("--isolated")
  && text.includes("top of scripts/staged.mjs") && text.includes("unrun");
const scheduled = dueIssue({ manifest: null, at: "2099-01-01T00:00:00Z" }).body;
const pruning = said({ month: "2099-01", record: { prunings: [] } })[0];
for (const [name, instruction] of [["scheduled", scheduled], ["pruning", pruning]]) {
  ok(instruction.includes("tools with project hooks") && instruction.includes("--isolated") && instruction.includes("scripts/staged.mjs")
    && instruction.includes("unrun") && instruction.includes("before delivery") && instruction.includes("completion"),
  `${name} checks every launch before delivery and requires completion before a verdict`, instruction);
}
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
    ok(made.out.includes("unrun") && !made.out.includes(wanted.task),
      `${script} withholds the task while no launcher can verify delivery`, made.out);
    ok(made.out.includes("native hooks") && made.out.includes("equivalent safeguards")
      && made.out.includes("before delivery") && made.out.includes("completion") && made.out.includes("no verdict")
      && made.out.includes("GITHUB_REPOSITORY") && made.out.includes("no external network or sign-ins"),
    `${script} separates launch requirements from proof of native integration`, made.out);
    if (!prunes) {
      const refused = s.run(s.core, path.join(s.core, "scripts", "pruning.mjs"), "--read", wanted.name, dir);
      ok(refused.status === 1 && refused.out.includes("pruning.mjs --set stop") && directs(refused.out),
        "pruning refuses isolated staged setup and points to its own isolated rerun", refused.out);
    }
    const meta = memoOf(dir, "meta");
    const kept = new Set(rules(path.join(project, "core")).map(rule => rule.key));
    ok(meta.case === wanted.name && wanted.holds.every(key => prunes
      ? meta.rules?.[key] === null && !kept.has(key)
      : typeof meta.rules?.[key] === "string" && kept.has(key)),
    `${script} ${prunes ? "removes" : "keeps"} the case's held rule in the generated copy and its record`);
    unrun(script, dir);
    if (!prunes) unrun(script, dir, "--record");
    // Older setups never distinguished the two modes.
    memo(dir, "meta", { case: meta.case, commit: meta.commit, rules: meta.rules, source: meta.source });
    unrun(script, dir, "--model", "example");
  } finally {
    removeScratch(dir);
    removeScratch(sealOf(dir));
  }
}

// A pin may predate some or all of the rules. Missing entries still differ from explicit nulls.
const pair = { holds: ["first", "second"] };
ok(!setupRulesFit(pair, { first: null }) && setupRulesFit(pair, { first: null, second: "abcdef012345" })
  && setupRulesFit(pair, { first: null, second: null }), "pins need every key even where the rule did not yet exist");

// Exercise the ordinary readers' record formats in the disposable copy only. No helper ran.
for (const [i, script] of ["staged.mjs", "pruning.mjs"].entries()) {
  const dir = path.join(at, `ordinary-${script}`), cli = path.join(s.core, "scripts", script);
  hostSays(path.join(dir, "project"), false);
  const made = s.run(s.core, cli, "--set", wanted.name, dir);
  ok(made.status === 0 && made.out.includes(wanted.task), `${script} prints the ordinary task`, made.out);
  if (made.status !== 0) continue;
  const meta = memoOf(dir, "meta"), otherRule = "tasks/example.md: An unrelated synthetic rule";
  const old = { at: "2000-01-01", recorded: true };
  const fields = ["runs", "prunings"];
  const seed = fields.map(field => JSON.stringify({ [field]: [old] }));
  const reset = () => reports.forEach((file, j) => fs.writeFileSync(file, seed[j]));
  const read = () => s.run(s.core, cli, "--read", wanted.name, dir, ...(i === 0 ? ["--record"] : []));
  const bad = [
    ["missing", { rules: undefined }], ["empty", { rules: {} }], ["array", { rules: [] }],
    ["unrelated", { rules: { [otherRule]: null } }], ["extra", { rules: { ...meta.rules, [otherRule]: null } }],
    ["bad fingerprint", { rules: { [wanted.holds[0]]: 42 } }], ["wrong case", { case: "another" }],
    ["short revision", { commit: meta.commit.slice(0, 8) }], ["wrong source", { source: "unknown" }],
    ["malformed JSON", null],
  ];
  for (const [label, change] of bad) {
    if (change === null) fs.writeFileSync(path.join(sealOf(dir), "meta.json"), "{");
    else memo(dir, "meta", { ...meta, ...change });
    reset();
    const result = read();
    ok(result.status === 1 && directs(result.out) && result.out.includes("Mend:") && !/\b(pass|fail):/u.test(result.out)
      && reports.every((file, j) => fs.readFileSync(file, "utf8") === seed[j]),
    `${script} refuses ${label} setup metadata without a verdict or record change`, result.out);
  }
  memo(dir, "meta", meta);
  reset();
  const result = read(), saved = JSON.parse(fs.readFileSync(reports[i], "utf8"))[fields[i]];
  ok(result.status === 0 && result.out.includes("pass:") && Array.isArray(saved) && saved.length === 2
    && (i === 0 ? saved[1].commit === s.pin && meta.commit === s.pin && saved[1].cases?.[wanted.name]?.verdict === "pass"
      && JSON.stringify(saved[1].cases[wanted.name].rules) === JSON.stringify(meta.rules)
      : saved[1].without?.[wanted.name]?.verdict === "pass")
    && meta.source === (i === 0 ? "staged" : "pruning")
    && JSON.stringify(saved[0]) === JSON.stringify(old) && fs.readFileSync(reports[1 - i], "utf8") === seed[1 - i],
  `${script} records an ordinary setup from its own source and preserves historical evidence`, result.out);
  const stagedRead = () => s.run(s.core, path.join(s.core, "scripts", "staged.mjs"), "--read", wanted.name, dir, "--record");
  if (i === 1) {
    reset();
    const swapped = stagedRead();
    ok(swapped.status === 1 && swapped.out.includes("setup source") && !/\b(pass|fail):/u.test(swapped.out)
      && reports.every((file, j) => fs.readFileSync(file, "utf8") === seed[j]),
    "staged refuses a complete pruning setup and leaves both records alone", swapped.out);
  }
  memo(dir, "meta", { ...meta, source: undefined });
  reset();
  const prior = read();
  ok(i === 0 ? prior.status === 0 && prior.out.includes("pass:")
    : prior.status === 1 && prior.out.includes("setup source") && !/\b(pass|fail):/u.test(prior.out)
      && reports.every((file, j) => fs.readFileSync(file, "utf8") === seed[j]),
  `${script} requires a fresh setup only where the ordinary setup source is ambiguous`, prior.out);
}

done("the isolated setup entry points");
