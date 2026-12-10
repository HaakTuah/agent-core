// Tests what the copies check and the step of 10 December 2026 do once the one process takes a tool's entry file out
// of a project that uses no such tool (#2370; copies.mjs, copies-kit.mjs, steps/860-*.mjs), on a project the starter
// kit of this commit writes in a scratch folder with both tools' parts, as an earlier kit wrote every project, its
// baseline listing the sentence the two entry files share: with the parts taken out the check notes each such window
// and fails nothing, while the step reads not done and names the check's --write; a window of the project's own that is
// gone fails as before, beside them; so does each such window where the kit's templates cannot be read, and where both
// entry files stand and the project took the sentence out of one; one entry file taken out alone is noted too, a
// window the project holds a third copy of passes with no note, its number still counting the place that went, and a
// copy that fills that place later fails as new, while one the base already held there is listed by --tools and passes; `steps.mjs --write` lowers the baseline, after which the check notes nothing and the step is done; and where
// the config reads neither entry file, or leaves both out of the rule files it reads, the project's own copies pass once
// both are taken out. Node's own modules and git.
//
//   node tests/copies-parts-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { NOTED } from "../scripts/copies-kit.mjs";
import { PARTS_BY_USE } from "../scripts/converge.mjs";
import { EVERY_TOOL, TOOL_PARTS } from "../scripts/kit-tool-parts.mjs";
import { kitIn, only } from "../scripts/steps-kit.mjs";
import { STEPS, notDone } from "../scripts/steps.mjs";
import { root, scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const dir = kitIn(scratchDir("copies-parts-"))("an-npm-project", { packages: ".", tools: EVERY_TOOL });
const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
const commit = what => { git("add", "-A"); git("commit", "-q", "--allow-empty", "-m", what); };
const nodeAt = base => (...args) => { const r = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8", env: { ...process.env, COPIES_BASE: base } }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; };
const node = nodeAt("");
const check = () => node("core/scripts/copies.mjs", "checks/copies.json");
const BASELINE = "checks/copies-baseline.json";
const baseline = () => JSON.parse(fs.readFileSync(path.join(dir, BASELINE), "utf8"));
const lead = STEPS.find(s => s.lead.startsWith("10 December 2026, a tool's own parts")).lead;
const missed = () => notDone(dir, only(lead));
const entries = TOOL_PARTS.filter(part => part.to.endsWith(".md"));
const GONE = /lists (\d+) windows? that (?:is|are) gone or in fewer places now/u;

commit("the starter kit, with the parts of both tools");
const kitCommit = git("rev-parse", "HEAD").trim();
const listed = Object.keys(baseline().windows);
let r = check();
ok(entries.length === 2 && listed.length > 0 && r.status === 0 && !NOTED.test(r.out), "the kit's two entry files for one tool each share a sentence, which the first baseline lists, and the check passes with no note", `${listed.length}\n${r.out}`);
ok(fs.existsSync(path.join(root, PARTS_BY_USE)), `the file whose absence in a pin's tree says that pin's kit wrote every tool's parts, ${PARTS_BY_USE}, stands`);

// ---- a third copy of the sentence, in a file of the project's own: its number still counts the entry file taken out ----
const [kiro, other] = [".kiro/steering/core.md", ".agents/rules/core.md"].map(f => path.join(dir, f));
const firstBase = fs.readFileSync(path.join(dir, BASELINE), "utf8"), otherText = fs.readFileSync(other, "utf8");
fs.writeFileSync(path.join(dir, ".kiro/steering/own.md"), fs.readFileSync(kiro, "utf8"));
git("add", ".kiro/steering/own.md");
const listedThree = node("core/scripts/copies.mjs", "checks/copies.json", "--tools").status === 0 && listed.every(h => baseline().windows[h] === 3);
r = node("core/scripts/converge.mjs", "--write");
const three = check();
ok(listedThree && r.status === 0 && !fs.existsSync(other) && three.status === 0 && !NOTED.test(three.out) && !GONE.test(three.out),
  "where the project holds the sentence a third time, the windows the baseline lists in three places stand in two once one entry file is taken out, counted with the one that went, and the check passes with no note", `${listedThree}\n${r.out}\n${three.out}`);
fs.writeFileSync(other, otherText);
fs.writeFileSync(path.join(dir, BASELINE), firstBase);
git("rm", "-q", "--cached", ".kiro/steering/own.md");
fs.rmSync(path.join(dir, ".kiro/steering/own.md"));

// ---- one entry file taken out alone, the project using the other's tool by a file of its own ----
fs.writeFileSync(path.join(dir, ".kiro/steering/own.md"), "# The project's own steering\n");
r = node("core/scripts/converge.mjs", "--write");
const one = entries.filter(part => fs.existsSync(path.join(dir, part.to))).map(part => part.tool);
const alone = check();
ok(r.status === 0 && one.join() === "kiro.md" && alone.status === 0 && NOTED.test(alone.out), "with one entry file taken out, of the tool the project does not use, the check notes the windows that went with it and passes", `${r.out}\n${alone.out}`);
commit("Antigravity's entry file taken out");
const outBase = git("rev-parse", "HEAD").trim();
fs.writeFileSync(path.join(dir, ".kiro/steering/more.md"), otherText);
git("add", ".kiro/steering/more.md");
const filled = nodeAt(outBase)("core/scripts/copies.mjs", "checks/copies.json");
ok(filled.status === 1 && /FAIL: a new copy: .*\.kiro\/steering\/more\.md/u.test(filled.out), "and a copy of the sentence that fills the place it held, before the baseline is written again, fails as new", filled.out);
commit("a copy of the sentence in a file of Kiro's");
const atFilled = nodeAt(git("rev-parse", "HEAD").trim());
const listedFilled = atFilled("core/scripts/copies.mjs", "checks/copies.json", "--tools"), afterFilled = atFilled("core/scripts/copies.mjs", "checks/copies.json");
ok(listedFilled.status === 0 && afterFilled.status === 0 && listed.every(h => baseline().windows[h] === 3),
  "where the base already held that copy, the entry file gone there too, --tools lists it, counting the place that went, and the check against that base passes", `${listedFilled.out}\n${afterFilled.out}`);
git("reset", "-q", "--hard", outBase);
fs.rmSync(path.join(dir, ".kiro/steering/own.md"));

// ---- both taken out: noted, failing nothing; the step not done, naming the check's --write ----
r = node("core/scripts/converge.mjs", "--write");
ok(r.status === 0 && !TOOL_PARTS.some(part => fs.existsSync(path.join(dir, part.to))), "the one process takes each tool's parts out of a project that uses neither tool", r.out);
commit("the parts taken out");
r = check();
ok(r.status === 0 && NOTED.test(r.out) && r.out.includes(`note ${listed.length} windows`) && !GONE.test(r.out) && /^ok\s+no new copies/mu.test(r.out) && r.out.includes("checks/copies.json --write"),
  "the check then notes each listed window that went with them, names its --write and fails nothing", r.out);
let asks = missed();
ok(asks.length === 1 && asks[0].mend.includes("node core/scripts/copies.mjs checks/copies.json --write") && !asks[0].mend.includes("converge.mjs"),
  "and the step reads not done, its mend the check's own --write alone", JSON.stringify(asks));

// ---- what is not the kit's entry files' text fails as before ----
const was = fs.readFileSync(path.join(dir, BASELINE), "utf8"), own = listed[0].replace(/./gu, c => (c === "0" ? "1" : "0"));
fs.writeFileSync(path.join(dir, BASELINE), `${JSON.stringify({ ...baseline(), windows: { ...baseline().windows, [own]: 2 } }, null, 2)}\n`);
r = check();
ok(r.status === 1 && GONE.exec(r.out)?.[1] === "1" && r.out.includes(`note ${listed.length} windows`), "a listed window gone that no entry file of the kit's holds fails, beside the noted ones", r.out);
fs.writeFileSync(path.join(dir, BASELINE), was);
const templates = path.join(dir, "core/setup/template");
fs.renameSync(templates, `${templates}.away`);
r = check();
fs.renameSync(`${templates}.away`, templates);
ok(r.status === 1 && GONE.exec(r.out)?.[1] === String(listed.length) && !NOTED.test(r.out), "where the kit's templates cannot be read, each such window fails as any gone", r.out);
for (const part of entries) { fs.mkdirSync(path.dirname(path.join(dir, part.to)), { recursive: true }); fs.writeFileSync(path.join(dir, part.to), "# The project's own\n\nNothing the other holds.\n"); }
r = check();
for (const part of entries) fs.rmSync(path.join(dir, part.to));
ok(r.status === 1 && GONE.exec(r.out)?.[1] === String(listed.length) && !NOTED.test(r.out), "and where both entry files stand, a listed window gone from them fails: nothing was taken out", r.out);

// ---- the step's writer lowers the baseline by the check's own --write ----
r = node("core/scripts/steps.mjs", "--write");
const after = check();
asks = missed();
ok(r.status === 0 && r.out.includes(`- ${lead}: wrote \`${BASELINE}\`; the step is done`) && !Object.keys(baseline().windows).length && after.status === 0 && !NOTED.test(after.out) && !asks.length,
  "steps.mjs --write drops them from the baseline; the check then notes nothing and the step is done", `${r.out}\n${after.out}\n${JSON.stringify(asks)}`);
r = node("core/scripts/steps.mjs", "--write");
ok(r.status === 0 && !r.out.includes(BASELINE), "and a second run writes nothing", r.out);

// ---- a config that reads neither entry file: the sync that takes them out counts none of their places ----
git("checkout", "-q", kitCommit, "--", ...entries.map(part => part.to));
fs.mkdirSync(path.join(dir, "docs"), { recursive: true });
for (const f of ["docs/own-a.md", "docs/own-b.md"]) fs.writeFileSync(path.join(dir, f), otherText);
const config = path.join(dir, "checks/copies.json"), kitConfig = JSON.parse(fs.readFileSync(config, "utf8"));
fs.writeFileSync(config, `${JSON.stringify({ ...JSON.parse(fs.readFileSync(config, "utf8")), prose: ["docs/own-*.md"], proseFromSecurity: false }, null, 2)}\n`);
fs.rmSync(path.join(dir, BASELINE));
git("add", "docs");
const firstOwn = node("core/scripts/copies.mjs", "checks/copies.json", "--first");
commit("the project's own copies, read alone");
r = node("core/scripts/converge.mjs", "--write");
const unread = check(), unreadWrite = node("core/scripts/copies.mjs", "checks/copies.json", "--write");
ok(firstOwn.status === 0 && Object.keys(baseline().windows).length > 0 && r.status === 0 && !TOOL_PARTS.some(part => fs.existsSync(path.join(dir, part.to))) && unread.status === 0 && !NOTED.test(unread.out) && unreadWrite.status === 0,
  "where the config reads neither entry file, the project's own two copies of the sentence pass once the sync takes both out, and --write passes", `${firstOwn.out}\n${r.out}\n${unread.out}\n${unreadWrite.out}`);

// ---- a config that reads the rule files and takes both entry files out of what it reads: none of their places count ----
git("checkout", "-q", kitCommit, "--", ...entries.map(part => part.to));
fs.writeFileSync(config, `${JSON.stringify({ ...kitConfig, prose: [...(kitConfig.prose ?? []), "docs/own-*.md", ...entries.map(part => `:!${part.to}`)], proseFromSecurity: true }, null, 2)}\n`);
fs.rmSync(path.join(dir, BASELINE));
const firstLeft = node("core/scripts/copies.mjs", "checks/copies.json", "--first");
commit("the project's own copies, the entry files left out by the config");
r = node("core/scripts/converge.mjs", "--write");
const left = check(), leftWrite = node("core/scripts/copies.mjs", "checks/copies.json", "--write");
ok(firstLeft.status === 0 && Object.keys(baseline().windows).length > 0 && r.status === 0 && !TOOL_PARTS.some(part => fs.existsSync(path.join(dir, part.to))) && left.status === 0 && !NOTED.test(left.out) && leftWrite.status === 0,
  "where the config reads the rule files and leaves both entry files out, the project's own two copies pass once the sync takes both out, and --write passes", `${firstLeft.out}\n${r.out}\n${left.out}\n${leftWrite.out}`);

// ---- the same, the entry files left out on SECURITY.md's "the rule files:" line instead ----
git("checkout", "-q", kitCommit, "--", ...entries.map(part => part.to));
fs.writeFileSync(config, `${JSON.stringify({ ...kitConfig, prose: [...(kitConfig.prose ?? []), "docs/own-*.md"], proseFromSecurity: true }, null, 2)}\n`);
const security = path.join(dir, "SECURITY.md"), plainSecurity = fs.readFileSync(security, "utf8");
fs.writeFileSync(security, plainSecurity.replace("**the rule files:** `docs/threat-model.md`", `**the rule files:** \`docs/threat-model.md\`, ${entries.map(part => `\`:!${part.to}\``).join(", ")}`));
fs.rmSync(path.join(dir, BASELINE));
const firstRules = node("core/scripts/copies.mjs", "checks/copies.json", "--first");
commit("the project's own copies, the entry files left out on the rule files' line");
r = node("core/scripts/converge.mjs", "--write");
const ruled = check(), ruledWrite = node("core/scripts/copies.mjs", "checks/copies.json", "--write");
ok(fs.readFileSync(security, "utf8") !== plainSecurity && firstRules.status === 0 && Object.keys(baseline().windows).length > 0 && r.status === 0 && !TOOL_PARTS.some(part => fs.existsSync(path.join(dir, part.to))) && ruled.status === 0 && !NOTED.test(ruled.out) && ruledWrite.status === 0,
  "and where SECURITY.md's \"the rule files:\" line leaves both entry files out, they pass so too", `${firstRules.out}\n${r.out}\n${ruled.out}\n${ruledWrite.out}`);

done("the copies check and the step of 10 December 2026, once a tool's entry file is taken out");
