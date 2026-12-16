// Tests the order of a pull request's checks and reviews (scripts/stage-order.mjs; tasks/reviews.md, point 10, "The
// order follows cost"; #397): each input read from a set-up made for it (the host's answer, the workflows, the merged
// pull requests, the session's word on its usage warning), the order that follows from each, and nothing read said so
// and failing nothing. Through a stand-in for gh, which never reaches the network. Its tests workflow runs this on every
// pull request here. Node's own modules and the core's yaml package.
//
//   node tests/stage-order-test.mjs
import fs from "node:fs";
import path from "node:path";
import { billedOf, isTool, known, main, order, rateOf, read, said } from "../scripts/stage-order.mjs";
import { NONE } from "../scripts/tools-read.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally({ cut: 1500 });

// ---- each input ----
ok(rateOf(["ubuntu-latest", "macos-14"]) === 10 && rateOf(["windows-2022", "ubuntu-24.04"]) === 2 && rateOf(["ubuntu-latest"]) === 1 && rateOf(["self-hosted", "linux"]) === null && rateOf([]) === null,
  "the rate is the costliest of the host's runners a suite takes, a Linux minute 1, Windows 2, macOS 10; none where no runner is the host's");
const w = runners => ({ testRunners: runners });
ok(billedOf(false, w(["hosted"])) === false && billedOf(null, w(["hosted"])) === null && billedOf(true, w(["hosted", "own"])) === true && billedOf(true, w(["own"])) === false && billedOf(true, w([])) === false && billedOf(true, w([null])) === null,
  "the proof is billed where the repository is private and a suite runs on the host's runners; not where it is public, or runs on the owner's runner or nowhere on the host; not read where the host did not say or a runner could not be read");
ok(billedOf(true, { testRunners: [], unknown: true, unread: [] }) === null && billedOf(true, { testRunners: ["own"], unknown: false, unread: ["ci.yml"] }) === null && billedOf(true, { testRunners: ["hosted"], unknown: true, unread: ["ci.yml"] }) === true && billedOf(false, { testRunners: [], unknown: true, unread: [] }) === false,
  "with no suite read on the host's runners, a workflow a job calls that is not read, or a file not read, leaves a private repository's proof not read, never not billed (Codex's finding on #898)");
ok(isTool("chatgpt-codex-connector[bot]", "Codex") && isTool("Claude Code", "claude code") && !isTool("chatgpt-codex-connector[bot]", "Claude Code") && !isTool("code-helper[bot]", "Claude Code") && !isTool("Codex", "Codex Cloud") && !isTool("a-codex-fan", "Codex"),
  "a reviewer is a tool by the same name, or a bot whose login holds the tool's first word as a word of its own; a person's login, or another word of the name, matches nothing");
ok(isTool("copilot-pull-request-reviewer[bot]", "GitHub Copilot") && !isTool("github-actions[bot]", "GitHub Copilot") && !isTool("github-advanced-security[bot]", "GitHub Copilot"),
  "the host's own name is no tool's word: a bot of the host is not grouped with GitHub Copilot (the security review's finding on #898)");
// ---- the order that follows ----
const stages = o => o.stages.join("\n");
// One provider can supply all independent readings. A status may need those very readings.
const direct = { builders: [["Codex", 1]], reviewers: ["Codex"], themselves: [] };
const deferred = order({ ...direct, billed: false }), early = order({ ...direct, billed: true });
ok([deferred, early, order({})].every(plan => /own run.*on the draft.*required for readiness.*remaining reviews/i.test(plan.stages[0])),
  "finish readiness prerequisites after the local run, before cost can defer them or assign them again", stages(deferred));
ok(/checks passed.*without the outstanding reviews.*session of Codex/.test(deferred.stages.at(-1)),
  "reviews on a building tool wait only for checks independent of the outstanding reviews", stages(deferred));
ok(early.stages.some(s => /on the draft.*session of Codex/.test(s))
  && /marked ready.*Post.*after readiness.*same head and base.*primary first.*point 12/.test(early.stages.at(-1)),
  "a direct draft reading can supply the required later post only on the same head under point 12", stages(early));
let o = order({});
ok(o.stages.length === 2 && /own run.*select\.mjs/.test(o.stages[0]) && /every review together, as before, nothing being read/.test(o.stages[1]) && !o.short.length, "nothing read: the session's own run, then every stage together when the pull request is ready, as before", stages(o));
o = order({ billed: false, builders: [[NONE, 2]], reviewers: ["r[bot]"] });
ok(o.stages.length === 2 && /nothing read being short/.test(o.stages[1]), "read, and nothing short: every stage together after the session's own run", stages(o));
o = order({ billed: true, rate: 2, builders: [["Claude Code", 3]] });
ok(o.short.map(s => s.kind).join() === "proof,review" && /2× a Linux minute/.test(o.short[0].said) && o.stages.length === 4
  && /^on the draft:/.test(o.stages[1]) && /^on the draft, once .*session of Claude Code/.test(o.stages[2])
  && /^last, once: the pull request marked ready, and the host's checks/.test(o.stages[3]),
  "billed proof last, once, after assignments that spend no scarce allowance, then those on a building tool", stages(o));
o = order({ billed: true, builders: [["Claude Code", 3]], warning: "Codex" });
ok(o.short.map(s => s.kind).join() === "review,proof,review" && o.short[0].said.includes("Codex, which shows its usage warning")
  && o.stages.length === 5 && /on the draft:/.test(o.stages[1]) && /a session of Claude Code/.test(o.stages[2])
  && /^once: the pull request marked ready/.test(o.stages[3]) && /^last, once the checks passed .*a session of Codex/.test(o.stages[4]),
  "a usage warning outranks billed proof, which outranks an allowance shared with builds", stages(o));
o = order({ billed: false, builders: [["Claude Code", 3], ["Codex", 2]] });
ok(/a session of Claude Code or Codex/.test(stages(o)), "tools sharing a stage are alternatives", stages(o));
o = order({ billed: false, builders: [["Claude Code", 3]], warning: "claude code" });
ok(o.short.length === 1 && o.stages.length === 3, "a tool under its warning that also builds is short once, at its higher rank", JSON.stringify(o.short));
for (const builders of [[["Claude Code", 1]], [[NONE, 1]], null]) {
  for (const billed of [false, true, null]) {
    const plan = order({ builders, billed, reviewers: ["past[bot]"], themselves: ["past[bot]"] });
    const text = stages(plan);
    ok(/one independent.*combined.*design.*protection/i.test(text) && /focused.*material/.test(text) && !/past\[bot\]|fallback reviewer/.test(text)
      && plan.stages.filter(s => /marked ready.*read every review that starts/.test(s)).length === 1,
      "apply the order to current assignments alone and check actual starts at readiness even with no history", text);
  }
}

// ---- names from the record, whoever wrote them ----
ok(known("Claude Code") && known("codex") && known("chatgpt-codex-connector[bot]") && !known("Some Tool") && !known("x\n::error::y[bot]") && !known("a b[bot]") && !known("[bot]") && !known(""),
  "a name from the record stands in the order only where it is a tool the core knows or a bot's login of the plain form");
// ---- read from a set-up made for each, through a stand-in for gh ----
const scratch = scratchDir("stage-order-test-");
try {
  const flows = path.join(scratch, "workflows");
  fs.mkdirSync(flows);
  fs.writeFileSync(path.join(flows, "ci.yml"), "on: [pull_request]\njobs:\n  test:\n    runs-on: macos-14\n    steps:\n      - run: node core/scripts/shape.mjs checks/shape.json --suite unit -- node --test\n");
  const sig = tool => `\n\n🤖 Generated with [${tool}](https://example.invalid/x)`;
  const extra = [];
  const gh = (priv, author = { login: "o", type: "User" }) => args => {
    const r = args.find(a => /^repos\//.test(a)) ?? "";
    if (args.includes("--jq")) return JSON.stringify({ login: "o", type: "User" });
    if (/contents\/core-manifest\.md$/.test(r)) throw new Error("404");
    if (/^repos\/o\/r$/.test(r)) { if (priv === null) throw new Error("HTTP 403"); return JSON.stringify({ private: priv, owner: { login: "o", type: "User" } }); }
    if (/pulls\?state=closed/.test(r)) return JSON.stringify(/page=1\b/.test(r) ? [{ user: author, number: 4, merged_at: "2026-11-01T00:00:00Z", body: `x${sig("Claude Code")}` }] : []);
    extra.push(r);
    throw new Error(`no answer for ${r}`);
  };
  const readAt = (dir, ask = gh(true), warning = null) => read({ repo: "o/r", dir, ask, local: false, warning });
  let r = readAt(flows);
  ok(r.priv === true && r.billed === true && r.rate === 10 && r.builders[0][0] === "Claude Code" && extra.length === 0,
    "it reads the host's word that the repository is private, the macOS runner a suite takes, and who built the last merged pull request, without requesting its reviews or comments", JSON.stringify(r));
  const copilot = readAt(flows, gh(false, { login: "Copilot", type: "Bot" }));
  ok(JSON.stringify(copilot.builders) === JSON.stringify([["GitHub Copilot", 1]]) && order(copilot).short.some(s => s.kind === "review" && s.tools.join() === "GitHub Copilot"),
    "a pull request a tool's own bot opened is built by that tool, whose allowance is then short (#901)", JSON.stringify(copilot));
  let out = said("o/r", r);
  ok(/the proof: billed, .*10× a Linux minute/.test(out) && /built by Claude Code 1/.test(out) && /usage warning: not said/.test(out) && /short, most first: the billed proof, at 10× a Linux minute; the allowance of Claude Code, which builds/.test(out) && /4\. last, once: the pull request marked ready/.test(out) && /overrides it/.test(out),
    "it prints what it read, what is short and the order, and that the owner's word overrides it", out);
  out = said("o/r", readAt(path.join(scratch, "none"), () => { throw new Error("no gh"); }));
  ok(/the proof: not read: the host did not say/.test(out) && /the merged pull requests: not read/.test(out) && /every review together, as before/.test(out), "where the host answers nothing, it says so, and every stage starts together", out);
  out = said("o/r", readAt(flows, gh(false), "Claude\n::error::x"));
  ok(/not billed, the repository being public/.test(out) && /shown, for Claude/.test(out) && !out.includes("\n::"), "a public repository's proof is not billed, and the session's word on its warning is printed, never starting a line of the log", out);
  r = readAt(null);
  out = said("o/r", r);
  ok(r.billed === null && r.elsewhere && /the proof: not read: the workflows are read only from the repository's own checkout/.test(out) && !/not billed/.test(out),
    "another repository's proof is not read from the checkout's workflows, and says so (Codex's finding on #898)", out);
  fs.writeFileSync(path.join(flows, "call.yml"), "on: [pull_request]\njobs:\n  call:\n    uses: someone/else/.github/workflows/t.yml@v1\n");
  fs.writeFileSync(path.join(flows, "ci.yml"), "on: [pull_request]\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo lint\n");
  out = said("o/r", readAt(flows));
  ok(/the proof: not read: a job's runner, a workflow a job calls/.test(out), "a private repository whose suite runs through a workflow of another repository is not read as unbilled", out);
  const hostile = args => {
    const r = args.find(a => /^repos\//.test(a)) ?? "";
    if (/pulls\?state=closed/.test(r)) return JSON.stringify(/page=1\b/.test(r) ? [
      { user: { login: "dep[bot]", type: "Bot" }, number: 6, merged_at: "2026-11-02T00:00:00Z", body: `notes${sig("Claude Code")}` },
      { user: { login: "o", type: "User" }, number: 5, merged_at: "2026-11-01T00:00:00Z", body: `x${sig("Some Tool")}` }] : []);
    return gh(true)(args);
  };
  r = readAt(flows, hostile);
  out = said("o/r", r);
  ok(r.builders.map(([n, k]) => `${n} ${k}`).join() === `${NONE} 2` && !order(r).short.some(s => s.kind === "review") && !/Some Tool|::error/.test(out),
    "a builder a bot's pull request names, a tool the core does not know and a login of no plain form are passed over, and none reaches what is short or the order", out);
  out = said("o/r", readAt(path.join(scratch, "a", "b", "workflows")));
  ok(/the proof: not read: no workflows folder was found here/.test(out), "a workflows folder missing outside a checkout's root leaves a private repository's proof not read (the security review's finding on #898)", out);
  fs.mkdirSync(path.join(scratch, "root", ".git"), { recursive: true });
  ok(readAt(path.join(scratch, "root", ".github", "workflows")).billed === false, "and a checkout's root with none is not billed");
  fs.mkdirSync(path.join(scratch, "root", ".github"));
  fs.symlinkSync(path.join(scratch, "gone"), path.join(scratch, "root", ".github", "workflows"));
  ok(readAt(path.join(scratch, "root", ".github", "workflows")).billed === null, "a dangling link for the folder leaves the proof not read, never not billed");
  if (process.platform !== "win32" && process.getuid?.() !== 0) {
    const shut = path.join(scratch, "shut", ".github", "workflows");
    fs.mkdirSync(shut, { recursive: true }); fs.mkdirSync(path.join(scratch, "shut", ".git")); fs.chmodSync(shut, 0);
    try { ok(readAt(shut).billed === null, "a folder that is there but cannot be listed leaves the proof not read, never not billed (the fallback security review's finding 1 on 5e6e651c)"); } finally { fs.chmodSync(shut, 0o755); }
  } else console.log("not run: a folder that cannot be listed: run as root or on Windows, where a folder's rights do not stop its listing");
  fs.mkdirSync(path.join(scratch, "file", ".github"), { recursive: true }); fs.mkdirSync(path.join(scratch, "file", ".git"));
  fs.writeFileSync(path.join(scratch, "file", ".github", "workflows"), "x");
  fs.mkdirSync(path.join(scratch, "link", ".git"), { recursive: true }); fs.symlinkSync(path.join(scratch, "gone"), path.join(scratch, "link", ".github"));
  ok(["file", "link"].every(d => readAt(path.join(scratch, d, ".github", "workflows")).billed === null),
    "a file where the folder stands, or a .github that leads nowhere, leaves the proof not read (the security review's finding on #898)");
  const printed = [];
  main(["--repo", "X/Y"], { say: l => printed.push(l), here: "o/r", ask: a => { if (a.join(" ") === "api repos/X/Y") return JSON.stringify({ private: true }); throw new Error("no gh"); } });
  main(["--repo", "O/R"], { say: l => printed.push(l), here: "o/r", ask: a => { if (a.join(" ") === "api repos/O/R") return JSON.stringify({ private: true }); throw new Error("no gh"); } });
  ok(/read only from the repository's own checkout/.test(printed[0]) && !/own checkout/.test(printed[1]), "main takes the checkout's workflows for its own repository alone, in any case of its name, never for another's", printed.join("\n"));
  const lines = [];
  ok(main(["--repo", "../x"], { say: l => lines.push(l), here: "o/r" }) === 0 && /nothing was read/.test(lines[0]) && main(["--repo", "o/r", "--last", "0"], { say: l => lines.push(l) }) === 0 && /nothing was read/.test(lines[1])
    && lines.every(l => l.includes("one independent qualified reader") && l.includes("after readiness")),
    "a repository or a count of no form is said, and fails nothing");
} finally { fs.rmSync(scratch, { recursive: true, force: true }); }

// An optional rehearsal of a proposed assignment. It never contacts the host or supplies a verdict.
{
  const effects = { authority: false, protection: false, verification: false, irreversible: false };
  const change = { rule: false, step: false, projectDesign: false, consequence: "routine", effects };
  let calls = 0;
  const preview = (...args) => {
    const out = [];
    main(["--plan", ...args], { here: "o/r", ask: () => { calls++; }, say: line => out.push(line) });
    return out.join("\n");
  };
  const show = flags => preview(JSON.stringify({ ...change, ...flags }));
  const routine = show({});
  ok(routine.includes("regular") && routine.includes("one independent") && routine.includes("code and ordinary protection")
    && !/design|focused|second/.test(routine) && routine.includes("no approval") && routine.includes("Exclude anyone who wrote"),
    "one qualified reader covers ordinary duties", routine);
  for (const flag of ["rule", "step", "projectDesign"]) {
    const design = show({ [flag]: true });
    ok(design.includes("including design") && design.includes("one independent") && !/focused|second/.test(design)
      && design.includes(flag === "rule" ? "adversarial" : "regular"), "design stays in the combined assignment", design);
  }
  const hard = show({ consequence: "significant" });
  ok(hard.includes("adversarial") && !/focused|second/.test(hard), "consequence alone changes stance", hard);
  for (const key of Object.keys(effects)) {
    const focused = show({ effects: { ...effects, [key]: true } });
    ok(focused.includes("adversarial") && focused.includes("one additional independent") && focused.includes("focused on " + key + " only"),
      "one extra reader for the material effect alone", focused);
  }
  const mixed = show({ rule: true, effects: { ...effects, authority: true, verification: true } });
  ok(mixed.includes("including design") && mixed.includes("focused on authority, verification only")
    && mixed.match(/additional independent/g)?.length === 1 && mixed.includes("stronger"),
    "one focused judgment covers all material effects without overruling stronger policy", mixed);
  ok([preview(), preview("unread"), preview("{}"), show({ step: null }), show({ effects: {} }), show({ security: "integrated" }),
    preview("{}", "--repo", "o/r"), show({ teamDesign: true }), show({ project: { code: 2 } }), preview(" ".repeat(4097)),
    show({ effects: { ...effects, extra: true } })].every(s => s.includes("no plan") && !s.includes("one independent")),
    "unread, mixed and unknown duties give no assignment");
  ok(calls === 0, "the planning mode makes no host calls even on incomplete input");
}

done("the order of checks and reviews");
