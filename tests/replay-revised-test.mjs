// #692 point 13, further trial step 1 item 3. Synthetic waves only, including a replay and a noise build.
import fs from "node:fs";
import path from "node:path";
import { ghStandIn, root, scratchEnv, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { MAIN_REF, applySetup, wavesOnMain } from "../scripts/replay-start.mjs";
import { blindIn, readMode, readReplay, replaysIn } from "../scripts/replay-read.mjs";
import { cloneReplay, namedSetup } from "../scripts/replay.mjs";
import { recordFrom, keyFrom, sha256 } from "../scripts/replay-record.mjs";
import { faultsFrom, stagedFrom } from "../scripts/replay-results.mjs";
import { decide } from "../scripts/replay-decide.mjs";

const { ok, done } = tally();
const { tmp, env, git, run, fresh } = scratchRepositories("revised-");
const source = fresh("source"), folder = path.join(tmp, "copies");
const host = ghStandIn(scratchEnv(source, tmp), tmp, source);
Object.assign(env, host.env, { GITHUB_REPOSITORY: "some-one/core" });
const cli = (...args) => run(source, path.join(root, "scripts", "replay.mjs"), ...args);
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const json = (file, data) => write(file, JSON.stringify(data));
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const commit = (dir, message) => {
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", message);
  return git(dir, "rev-parse", "HEAD");
};
const ops = "move `tasks/a.md: An item` to hidden/kept.md\n";
const recordFile = start => path.join(source, "reports/2026-12-10-the-further-reading-trial-setups", start, "setups.json");
function wave(n, readers = null) {
  write(path.join(source, "tasks/a.md"), `# Word ${n}\n\n- **An item.** A sentence.\n`);
  const start = commit(source, "start"), copy = path.join(tmp, `make-${n}`);
  cloneReplay(source, copy, { branch: "line/1", base: start });
  const revised = applySetup(copy, { readers, ops });
  git(source, "fetch", "-q", copy, revised);
  const setup = sha => ({ commit: sha, tree: git(source, "rev-parse", `${sha}^{tree}`) });
  const record = { start, setups: { A: setup(start), R: { ...setup(revised), ops: "R.ops" } } };
  if (readers) {
    const a = path.join(tmp, `current-${n}`);
    cloneReplay(source, a, { branch: "line/1", base: start });
    const current = applySetup(a, { readers });
    git(source, "fetch", "-q", a, current);
    record.setups.A = setup(current);
    record.patch = "readers.patch";
    write(path.join(path.dirname(recordFile(start)), record.patch), readers);
  }
  write(path.join(path.dirname(recordFile(start)), "R.ops"), ops);
  json(recordFile(start), record);
  git(source, "update-ref", MAIN_REF, commit(source, "wave"));
  return record;
}
const first = wave(1), next = wave(2);
const { start, setups } = first;
json(host.ghData, {
  "/issues/12[?]": { number: 12, title: "A line", body: "Make a change", login: "some-one", labels: [] },
  "/issues/12/comments[?]": { jsonLines: [] },
  "/pulls/13[?]": { number: 13, title: "Change (#12)", body: "", created_at: "2026-12-01T00:00:00Z", merged_at: "2026-12-02T00:00:00Z", merge_commit_sha: next.start },
});
const build = (name, ...args) => cli("--name", name, "--tool", "c", "--model", "m", "--effort", "high", "--dir", folder, ...args);
const line = ["--line", "12", "--notes-before", "2026-12-05T00:00:00Z", "--at", start];
const one = ["--revised", start], both = [...one, "--revised", next.start];
const copyFile = (name, file = "replay.json") => path.join(folder, name, file);
const report = (...args) => cli("--read", folder, ...args);
const refused = r => r.status === 1 && r.out.includes("Mend:");
const trial = build("R", ...line, ...one);
ok(trial.status === 0, "R can build a line from a reviewed wave record", trial.out);
if (trial.status !== 0) process.exit(1);
const revised = read(copyFile("R-line-12"));
ok(revised.wave === start && revised.start === setups.R.commit && !recordFrom(revised)
  && recordFrom(revised, true)?.setup === "R", "only the further trial accepts R with a wave, an actual start and a brief");
for (const field of ["setup", "wave", "start", "brief"]) {
  const bad = [undefined, null, "", 0, -1, "<b>", "../file", "1".repeat(65), [revised[field]]];
  ok(bad.every(v => !recordFrom({ ...revised, [field]: v }, true)), `reject missing or invalid ${field} even in a named folder`);
}
ok(!recordFrom({ ...revised, wave: next.start }, true) && !recordFrom({ ...revised, setup: "C" }, true)
  && !recordFrom({ ...revised, setup: "A" }), "queue bases, names and trial must agree");
const setup = ["--setup", "13", "--revised", next.start];
for (const [name, args] of [["A", line.concat(one)], ["A2", line.concat(one)], ["R", setup], ["A", setup]]) {
  const result = build(name, ...args);
  ok(result.status === 0, `${name} for ${args[0]} uses its own start`, result.out);
  if (result.status !== 0) process.exit(1);
}
ok(read(copyFile("A2-line-12")).start === start && read(copyFile("A-line-12")).wave === start
  && read(copyFile("R-13")).wave === next.start && read(copyFile("R-13")).base !== next.start, "A2 repeats A and a replay applies the wave list at its own base");

// A pair can agree internally and still differ from the receiver's reviewed schedule.
{
  const task = path.join(tmp, "task"), receiver = path.join(tmp, "receiver");
  const script = path.join(root, "reports/2026-12-16-the-further-reading-trial-schedule.mjs");
  for (const name of ["A-13", "R-13"]) fs.cpSync(path.join(folder, name), path.join(task, name), { recursive: true });
  const a = read(copyFile("A-13"));
  const slots = ["13", "14", "15", "16", "17", "18"].map(id => ({ configuration: id === "18" ? "two" : "one", eligible: [id] }));
  const plan = (schedule, changes) => JSON.stringify({ schedule, slots,
    configurations: [{ name: "two", tool: "c", model: "n", effort: "low" },
      { name: "one", tool: "c", model: "m", effort: "high", ...changes }] });
  const pair = plan("synthetic"), repeat = plan("test");
  const freeze = (text, pr = "13", brief = a.brief, pin = sha256(text), dir = receiver) => {
    write(path.join(dir, "schedule.json"), text);
    return run(source, script, dir, "--freeze", pin, pr, brief, task, next.start);
  };
  const matches = text => {
    const expected = cli("--read", task, "--revised", next.start, "--freeze"), got = freeze(text);
    return expected.status === 0 && got.status === 0 && expected.out === got.out;
  };
  write(path.join(receiver, "schedule.json"), pair);
  const draw = run(source, script, receiver);
  ok(draw.status === 0 && matches(pair) && run(source, script, receiver).status === 1,
    "a scheduled pair gives exactly the reader's digest and the draw stays exclusive");
  // Two directories can contain the same setup names without holding the same records.
  const elsewhere = path.join(tmp, "other-task"), link = path.join(task, "link");
  for (const name of ["child", "A-13", "R-13"]) fs.mkdirSync(path.join(elsewhere, name), { recursive: true });
  fs.symlinkSync(path.join(elsewhere, "child"), link, "junction");
  const freezeAt = (dir, copies) => run(source, script, dir, "--freeze", sha256(pair), "13", a.brief, copies, next.start);
  const parentOf = dir => dir + path.sep + "..";
  ok(refused(freezeAt(receiver, parentOf(link))), "do not freeze records from a different task with matching names");
  const alias = path.join(receiver, "link");
  fs.symlinkSync(path.join(elsewhere, "child"), alias, "junction");
  ok(refused(freezeAt(parentOf(alias), task)), "the receiver must use the supplied schedule folder");
  const rejects = (...args) => {
    const result = freeze(...args);
    return refused(result) && !result.out.includes("synthetic") && !/[a-f0-9]{64}/u.test(result.out);
  };
  ok(rejects(pair, "14") && rejects(pair, "19") && rejects(repeat), "refuse a different task, an unscheduled task and missing designated A2");
  for (const field of ["tool", "model", "effort"]) {
    ok(rejects(plan("synthetic", { [field]: "other" })), `refuse agreement on the wrong scheduled ${field}`);
  }
  ok(rejects(pair, "13", sha256("other")) && rejects(pair, "13", a.brief, sha256(repeat))
    && rejects(pair, "13", a.brief, sha256(pair), path.join(task, "nested")),
    "require the independent brief and schedule digests and separate receiver folder");
  ok(rejects(pair.replace('"slots":', '"slots":[],"slots":')) && rejects(pair.padEnd((1 << 20) + 1)),
    "even pinned schedules cannot repeat a key or exceed the receiver's input bound");
  const noise = path.join(task, "A2-13");
  fs.cpSync(path.join(folder, "A-13"), noise, { recursive: true });
  json(path.join(noise, "replay.json"), { ...a, setup: "A2" });
  ok(matches(repeat) && rejects(pair), "freeze A2 exactly where designated");
  write(path.join(noise, "brief.md"), "changed");
  ok(rejects(repeat) && !fs.existsSync(path.join(task, "blind")), "check the actual repeat brief before returning a digest");
}

// The receiver checks the expected set before work. Keep the digest outside the copies.
const packets = path.join(folder, "blind"), keys = path.join(folder, "blind-key");
const untouched = () => !fs.existsSync(packets) && !fs.existsSync(keys);
const frozen = report(...both, "--freeze"), digest = frozen.out.trim();
ok(frozen.status === 0 && /^[a-f0-9]{64}$/u.test(digest) && untouched(),
  "freeze a complete set at the verified starts, with and without A2, without producing packets", frozen.out);
if (frozen.status !== 0) process.exit(1);
const checked = ["--frozen", digest];
ok(refused(report(...both, "--freeze", "--blind")) && refused(report(...both, ...checked))
  && refused(report("--blind", ...checked)) && refused(report(...both, "--blind", "--frozen"))
  && refused(report(...both, "--blind", ...checked, ...checked)) && untouched(), "refuse misplaced, missing and duplicate freeze options");
// Keep R's line at its known start. A missing branch must never stand in for this empty submission.
const queue = path.join(folder, "R-line-12");
const initial = {};
for (const name of ["A2-line-12", "A-13"]) {
  write(copyFile(name, "result"), "initial\n");
  initial[name] = commit(path.join(folder, name), "failed head");
}
for (const [name, color] of [["A-line-12", "red"], ["A2-line-12", "blue"], ["R-13", "green"], ["A-13", "gold"]]) {
  write(copyFile(name, "result"), `${color}\n`);
  commit(path.join(folder, name), "work");
}
git(queue, "branch", "-m", "missing");
const absent = report(...both), noPacket = report(...both, "--blind");
ok(refused(absent) && absent.out.includes("R-line-12"), "a missing revised queue branch prevents reporting the pair", absent.out);
ok(refused(noPacket) && !fs.existsSync(path.join(folder, "blind")), "a missing revised queue branch prevents writing any packet", noPacket.out);
git(queue, "branch", "-m", "line/12");
ok(refused(report(...both, "--freeze")) && untouched(), "the submitted builds cannot supply their own freeze");
const wrong = report(...both, "--blind", "--seed", "one", "--frozen", "0".repeat(64));
ok(refused(wrong) && wrong.out.includes("frozen assignments") && untouched(), "the CLI checks the submitted set against the supplied digest", wrong.out);
// An empty shell expansion can leave --frozen in the packet seed's place.
for (const args of [["--seed"], [], ["--seed", ""], ["--seed", " "], ["--seed", "-x"],
  ["--seed", "one", "--seed", "two"], ["--seed", "one", "--seed=two"]]) {
  const outcome = report(...both, "--blind", ...args, ...checked);
  ok(refused(outcome) && outcome.out.includes("--seed") && untouched(),
    `require one explicit packet seed before reservation with ${JSON.stringify(args)}`, outcome.out);
  if (!untouched()) process.exit(1);
}
// These refusals change the copies or output folders. Resolve the unchanged source waves once.
const waves = wavesOnMain(source, [start, next.start]);
function packetRefusal(frozen = null, seed = "two") {
  const refusal = new Error();
  try {
    readMode(folder, { blind: true, seed, source, waves, frozen }, message => {
      refusal.message = message;
      throw refusal;
    });
  } catch (error) {
    if (error !== refusal) throw error;
    return refusal.message;
  }
  return "";
}
ok(packetRefusal(digest, null).includes("--seed") && untouched(), "the reader cannot generate a substitute seed for frozen packets");
// A starts at the same base in either wave. Change just its wave before there is any packet.
const currentFile = copyFile("A-13"), current = read(currentFile);
json(currentFile, { ...current, wave: start });
const split = packetRefusal();
ok(split.includes("Mend:") && split.includes("whole A and R pairs"), "a split wave on the same base cannot yield a packet", split);
json(currentFile, current);
for (const [names, change, field] of [
  [["R-13"], { effort: "low" }, "effort"],
  [["A2-line-12"], { model: "other" }, "model"],
  [["A-13", "R-13"], { tool: "UNKNOWN" }, "tool"],
  [["A-13", "R-13"], { effort: undefined }, "effort"],
]) {
  const saved = names.map(name => copyFile(name)).map(file => [file, read(file)]);
  for (const [file, record] of saved) json(file, { ...record, ...change });
  const mismatch = packetRefusal();
  ok(mismatch.includes("Mend:") && mismatch.includes(field) && !fs.existsSync(packets) && !fs.existsSync(keys),
    `unmatched ${field} on ${names} prevents every packet and key`, mismatch);
  if (change.tool === "UNKNOWN") {
    const early = report(...both);
    ok(early.status === 0 && early.out.includes("13 R against A: unmatched (tool)")
      && early.out.includes("line-12 R against A: recorded labels match. R minus A: twice -, blocking -, fix blocking -. Blind rank (R/A): -/-")
      && early.out.split("R minus A").length === 2, "two unknown tools cannot match, missing counts and ranks stay unknown", early.out);
  }
  for (const [file, record] of saved) json(file, record);
}
function held(reason, label) {
  const why = packetRefusal(digest);
  ok(why.includes("Mend:") && why.includes(reason) && untouched(), label, why);
}
const away = path.join(tmp, "away"), repeat = copyFile("A2-line-12");
for (const item of [repeat, path.dirname(repeat)]) {
  fs.renameSync(item, away);
  held("frozen", `withhold all packets without ${path.basename(item)} for the designated repeat`);
  fs.renameSync(away, item);
}
const pair = ["A-13", "R-13"].map(name => copyFile(name)).map(file => [file, read(file)]);
for (const [file, record] of pair) json(file, { ...record, model: "another" });
held("frozen", "two matching new models cannot replace the assigned pair");
const briefs = pair.map(([file]) => path.join(path.dirname(file), "brief.md"));
const original = fs.readFileSync(briefs[0]);
for (const file of briefs) write(file, "replacement");
for (const [file, record] of pair) json(file, { ...record, brief: sha256("replacement") });
held("frozen", "even a matching replacement brief and records cannot change the assignment");
for (const [file, record] of pair) json(file, { ...record, made: "2026-12-16T00:00:00Z" });
write(briefs[0], original);
held("brief.md", "an altered brief alone withholds the packets");
write(briefs[1], Buffer.alloc((1 << 20) + 1));
held("brief.md", "a brief past one MiB cannot be checked");
fs.renameSync(briefs[1], away);
held("brief.md", "an absent brief cannot be checked");
fs.linkSync(briefs[0], briefs[1]);
held("brief.md", "a second name for another copy's brief is refused");
fs.unlinkSync(briefs[1]);
write(briefs[1], original);
// An interrupted run may have left only one side, even for the last task.
for (const [left, absent, file] of [[keys, packets, "line-12.json"], [packets, keys, "line-12/U.diff"]]) {
  const partial = path.join(left, file);
  write(partial, "partial");
  const retry = packetRefusal();
  ok(retry.includes("Mend:") && retry.includes("blind or blind-key already exists")
    && fs.readFileSync(partial, "utf8") === "partial" && !fs.existsSync(absent),
    `keep partial ${file} and withhold every packet on recovery`, retry);
  fs.renameSync(left, path.join(tmp, path.basename(left)));
}
const ranks = new Map();
const issued = report(...both, "--blind", "--seed", "one", ...checked);
ok(issued.status === 0 && !issued.out.includes(digest) && !issued.out.includes("No frozen"), "accept the same assignments after work without disclosing the digest", issued.out);
if (issued.status !== 0) process.exit(1);
const packetFiles = dir => fs.readdirSync(dir, { recursive: true }).sort()
  .map(file => path.join(dir, file)).filter(file => fs.statSync(file).isFile()).map(file => [file, fs.readFileSync(file, "utf8")]);
const evidence = () => JSON.stringify([keys, packets].flatMap(packetFiles));
const committed = evidence();
for (const dir of [keys, packets]) fs.renameSync(dir, path.join(tmp, "saved-" + path.basename(dir)));
const blind = report(...both, "--blind", "--seed", "one");
ok(blind.status === 0, "blind packets for two waves", blind.out);
if (blind.status !== 0) process.exit(1);
ok(blind.out.includes("No frozen") && evidence() === committed, "ordinary revised packets are identical and labelled unchecked");
for (const [id, labels] of [["13", "A R"], ["line-12", "A A2 R"]]) {
  const keyFile = copyFile("blind-key", `${id}.json`), key = read(keyFile), letters = Object.keys(key).reverse();
  const dir = copyFile("blind", id);
  ok(!keyFrom(key, id) && keyFrom(key, id, true) && Object.values(key).sort().join(" ") === labels
    && !keyFrom({ ...key, X: "merged" }, id, true) && fs.readdirSync(dir).length === labels.split(" ").length
    && letters.every(l => /^[U-Z]$/u.test(l) && !/hidden|tasks/u.test(fs.readFileSync(path.join(dir, `${l}.diff`), "utf8"))),
  "only letters in each packet, the key apart, no setup or merged change");
  for (const [index, letter] of letters.entries()) {
    const name = `${key[letter]}-${id}`, copy = path.join(folder, name);
    const diff = fs.readFileSync(path.join(dir, `${letter}.diff`), "utf8").trim();
    ok(diff === git(copy, "diff", read(copyFile(name)).start, "HEAD", "--", "result")
      && (diff === "") === (copy === queue), `${id} ${letter} holds only the keyed change, empty only at the known start`);
    ranks.set(name, String(index + 1));
  }
  write(path.join(dir, "verdict.md"), `Rank: ${letters.join(", ")}\n`);
}
const before = evidence(), repeated = report(...both, "--blind", "--seed", "two");
ok(refused(repeated) && repeated.out.includes("--read") && evidence() === before,
  "a second seed cannot replace the keys, packets or returned verdicts", repeated.out);
const verdicts = { test: { A: "pass", R: "fail" } }, faults = { 13: { A: true, R: false } };
const results = path.join(tmp, "results");
json(path.join(results, "staged.json"), verdicts);
json(path.join(results, "faults.json"), faults);
const noise = copyFile("A2-line-12"), different = copyFile("R-13");
for (const [name, round, count] of [
  ["A-line-12", "", 3], ["A2-line-12", "", 1], ["A2-line-12", "fix/", 0],
  ["A-13", "", 2], ["R-13", "", 5], ["A-13", "fix/", 2], ["R-13", "fix/", 0],
]) {
  write(copyFile(name, `reviews/${round}code.md`), `Code review: abc1234\n\nBlocking findings: ${count}.\n`);
}
const observed = report(...both, "--check", 'node -e "process.exit(1)"');
const rankPair = `${ranks.get("A2-line-12")}/${ranks.get("A-line-12")}`;
const comparison = observed.out.indexOf("line-12 A2 against A: recorded labels match");
ok(observed.status === 0 && comparison >= 0 && comparison < observed.out.indexOf("13 R against A")
  && observed.out.includes(`A2 minus A: twice +1, blocking -2, fix blocking -. Blind rank (A2/A): ${rankPair}`)
  && !observed.out.includes("13 A2"), "show repeat variation before any R pair, keeping missing rounds and absent repeats unknown", observed.out);
const ranksOf = id => `Blind rank (R/A): ${ranks.get(`R-${id}`)}/${ranks.get(`A-${id}`)}`;
ok(observed.out.includes(`13 R against A: recorded labels match. R minus A: twice -1, blocking +3, fix blocking -2. ${ranksOf("13")}`)
  && observed.out.includes(`line-12 R against A: recorded labels match. R minus A: twice 0, blocking -, fix blocking -. ${ranksOf("line-12")}`)
  && comparison < observed.out.indexOf("R minus A"), "compare each revised start against its own current assignment after repeats", observed.out);
// Match the same heads to independent observations without counting a second run or checking the tip.
const evidenceOf = (report, name) => {
  const rows = report.out.split("\n").map(row => row.trim().split(/\s{2,}/u));
  const build = rows.find(([id, setup]) => `${setup}-${id}` === name);
  const keys = rows.find(row => row[0] === "line");
  const row = Object.fromEntries(keys?.map((key, i) => [key, build?.[i]]) ?? []);
  return [row.checked, row.twice, row.green, row["first green"], row.blocking, row["fix blocking"]].join(" ");
};
const passed = report(...both, "--check", "node -v");
ok(passed.status === 0 && evidenceOf(passed, "A-13") === `1 0 1 ${initial["A-13"]} 2 2`
  && evidenceOf(passed, "A2-line-12") === `1 0 1 ${initial["A2-line-12"]} 1 0`
  && evidenceOf(passed, "A-line-12") === "0 0 0 none 3 -"
  && evidenceOf(observed, "A-13") === "1 1 0 none 2 2",
  "show green and failed non-tip heads separately from first and fix findings, including no prior head", passed.out);
// Give the judge only the common brief, never the receiver's instructions or keys.
const guide = issued.out.split("For the judge:\n")[1] ?? "";
ok(["same requirements", "valid alternatives", "reproduce", "separately", "recognise", "one Rank:"].every(term => guide.includes(term))
  && !/blind-key|merged|setup|revised|\b(?:A2?|R)\b|Guess /u.test(guide) && !guide.includes(folder),
  "the judge gets outcome and recognition guidance without treatment clues", guide);
ok(["specification", "independently", "regressions", "deletions", "checks", "supplied tests", "unknown"].every(term => guide.includes(term)),
  "judge each requirement and check beyond supplied tests, including lost behaviour and missing evidence", guide);
const pairVerdict = path.join(packets, "13/verdict.md"), repeatVerdict = path.join(packets, "line-12/verdict.md");
const savedPair = fs.readFileSync(pairVerdict), savedRepeat = fs.readFileSync(repeatVerdict);
write(pairVerdict, "Rank: U, V\r\nCorrection after checking the requirement:\r\n **Rank:** V, U\r\n");
const repeatKey = read(path.join(keys, "line-12.json"));
const letter = setup => Object.keys(repeatKey).find(l => repeatKey[l] === setup);
write(repeatVerdict, [
  "Red and blue both supply a colour. The third diff leaves the result missing.",
  `**Rank:** ${letter("A")} = ${letter("A2")}, ${letter("R")}`,
  "Unexpected finding: replay the empty input.",
].join("\r\n"));
const ambiguous = report(...both);
ok(ambiguous.status === 0 && ambiguous.out.includes("13 R against A: recorded labels match. R minus A: twice -, blocking +3, fix blocking -2. Blind rank (R/A): -/-")
  && ambiguous.out.includes("Blind rank (A2/A): 1/1") && ambiguous.out.includes("Blind rank (R/A): 3/1") && !ambiguous.out.includes("Unexpected finding"),
  "contradictory verdict leaves only that packet unranked, keeping other measures and explained ties", ambiguous.out);
write(pairVerdict, "Rank: U, V\nCorrection after checking the requirement:\n- **Rank:** V, U\n");
const corrected = report(...both);
ok(corrected.status === 0 && corrected.out.includes("blocking +3, fix blocking -2. Blind rank (R/A): -/-")
  && corrected.out.includes("Blind rank (R/A): 3/1"), "a list correction also withholds only the disputed packet's places", corrected.out);
for (const label of ["1. Rank:", "*Rank:*", "> **Rank:**", "- **Rank:**", "**Rank:", "Rank:**"]) {
  const line = `${label} V, U`;
  write(pairVerdict, line);
  ok(blindIn(folder, true)["13"]?.rank === null, `unsupported declaration ${label} earns no rank on its own`);
  write(pairVerdict, `${line}\nRank: U, V`);
  ok(blindIn(folder, true)["13"]?.rank === null, `count ${label} when checking for conflicting declarations`);
}
write(pairVerdict, "Rank: U = V\n- Reason for this rank: green and gold both satisfy the requirement.\n");
const explained = blindIn(folder, true)["13"]?.rank;
ok(explained?.U === 1 && explained.V === 1, "a list explaining a rank leaves the tie intact");
for (const bad of ["Rank:", "Rank: V, U", "Rank:U, V", "**Rank:** X, Y", "**Rank**: U, V", "rank : U, V"]) {
  write(pairVerdict, `${bad}\nRank: V, U\n`);
  ok(blindIn(folder, true)["13"]?.rank === null, `a second ranking cannot rescue or repeat ${bad}`);
}
for (const bad of ["", "Rank: U", "Rank: U, U", "Rank: U, ../V", "Rank: U, <b>", "Rank: U, 4"]) {
  write(pairVerdict, bad);
  ok(blindIn(folder, true)["13"]?.rank === null, `no credit for an invalid or incomplete ranking '${bad}'`);
}
write(pairVerdict, "Rank: V, U\n" + " ".repeat(1 << 20));
ok(!blindIn(folder, true)["13"], "a verdict over one MiB cannot contribute even a valid first line");
write(pairVerdict, savedPair);
write(repeatVerdict, savedRepeat);
write(copyFile("A2-line-12", "brief.md"), "changed");
write(copyFile("R-line-12", "brief.md"), "changed");
fs.unlinkSync(briefs[0]);
const altered = report(...both);
ok(altered.status === 0 && altered.out.includes("line-12 A2 against A: unmatched (brief)") && !altered.out.includes("A2 minus A"),
  "a changed repeat brief with unchanged labels and digest cannot support a comparison", altered.out);
ok(altered.status === 0 && altered.out.includes("13 R against A: unmatched (brief)")
  && altered.out.includes("line-12 R against A: unmatched (brief)") && !altered.out.includes("R minus A"),
  "a missing A brief or altered R brief keeps the pair unmatched", altered.out);
write(briefs[0], original);
write(copyFile("R-line-12", "brief.md"), fs.readFileSync(copyFile("A-line-12", "brief.md")));
write(copyFile("A2-line-12", "brief.md"), fs.readFileSync(copyFile("A-line-12", "brief.md")));
json(noise, { ...read(noise), model: "other", effort: undefined });
json(different, { ...read(different), effort: "low" });
const counted = report(...both, "--results", results);
ok(!counted.out.includes("A2 minus A"), "no differences across unmatched repeat assignments");
ok(counted.out.split("R minus A").length === 2 && counted.out.includes("line-12 R against A: recorded labels match. R minus A:"),
  "a mismatched effort withholds only its own comparison", counted.out);
ok(counted.status === 0 && counted.out.includes("line-12 R against A: recorded labels match")
  && counted.out.includes("13 R against A: unmatched (effort)") && counted.out.includes("line-12 A2 against A: unmatched (model, effort)")
  && counted.out.includes("unverified") && counted.out.includes("Staged test:") && counted.out.includes("false"),
"report each pair's labels separately and retain observations on unmatched assignments", counted.out.slice(-1200));
ok(evidenceOf(counted, "A-13") === "- - - - 2 2", "a missing command leaves check results unknown despite known review counts");
const table = counted.out.split("\n").map(row => row.trim().split(/\s{2,}/u));
const rankColumn = table.find(row => row[0] === "line")?.indexOf("blind rank");
for (const [name, rank] of ranks) {
  const row = table.find(([id, label]) => `${label}-${id}` === name);
  ok(row?.[rankColumn] === rank, `${name} gets its letter's rank, including a known empty change`, counted.out);
}
ok(!/decision rule|ratio of totals|ahead|behind|dollars|Original\/rebuild/iu.test(counted.out)
  && refused(report(...both, "--results", results, "--prices", "opus:4,5,0.2,20")), "no first-trial verdict or pricing for revised pairs");
ok(decide([]).filter(l => /^- /u.test(l)).map(l => l.slice(2, l.indexOf(":"))).join() === "A2 against A,C against A,C against B,B against C,D against C",
  "the first trial still gets all four comparisons after noise");
ok(stagedFrom(verdicts, true) && faultsFrom(faults, true) && !stagedFrom(verdicts) && !faultsFrom(faults)
  && !stagedFrom({ test: { ...verdicts.test, B: "pass" } }, true) && !faultsFrom({ 13: { ...faults[13], C: true } }, true)
  && !keyFrom({ U: "A", V: "R", W: "B" }, "13", true), "verdicts, faults and keys cannot mix trials");
ok(refused(report()), "the historical mode cannot count revised records");
const replayFile = copyFile("R-13"), replay = read(replayFile);
const serialized = JSON.stringify(replay);
if (!serialized.startsWith("{") || replay.setup !== "R") throw new Error("expected a replay object for setup R");
write(replayFile, `{"setup":"A",${serialized.slice(1)}`);
ok(replaysIn(folder, true).some(r => r.name === "R-13" && !r.record), "a second setup field cannot override the first");
json(replayFile, { ...replay, setup: undefined });
ok(refused(report(...both)), "a filename cannot make a record without a setup count");
json(replayFile, replay);
ok(refused(report(...one, ...one)) && refused(report("--revised", "../elsewhere")) && refused(report(...one, "--lists", tmp))
  && refused(build("R", ...line)) && refused(build("C", ...line, ...one)), "reject duplicate starts, paths, outside lists and incompatible names");
// Two non-tip commits. Stop at unread evidence and never infer green from a lack of failures.
const dir = path.join(folder, "A-13"), head = initial["A-13"], second = git(dir, "rev-parse", "HEAD");
write(copyFile("A-13", "result"), "third\n");
const reviewed = commit(dir, "follow-up");
const success = { conclusion: "success" };
function countsMatch(results, twice, green, firstGreen, outcomes) {
  const calls = [];
  const row = readReplay(dir, current, source, (_, sha) => {
    calls.push(sha);
    return results[calls.length - 1];
  }, "check");
  return calls.join() === [head, second].join() && row.twice === twice && row.green === green && row.firstGreen === firstGreen
    && row.replayed?.map(r => r.outcome).join() === outcomes;
}
ok(countsMatch([[success, success], [success]], 0, 2, head, "green,green")
  && countsMatch([[success, { conclusion: "failure" }], [success]], 1, 1, second, "failed,green")
  && countsMatch([[{ conclusion: "skipped" }], []], 0, 0, null, "unknown,unknown")
  && countsMatch([[success], null], null, null, null, "green,unknown"),
  "read each head once, count only complete passes, keep the first and withhold partial totals");
// A replacement on a reviewed commit must stay invisible, like one on the start in replay-setups-test.
// These runs have identical counts and first pass. Both the checkout and Git must see the reviewed content.
write(copyFile("A-13", "result"), "fix\n");
const tip = commit(dir, "fix");
git(dir, "replace", reviewed, second);
const byContent = value => report(...both, "--check",
  `git show HEAD:result | node -e "const read = f => require('fs').readFileSync(f, 'utf8').trim(), file = read('result'); process.exit(read(0) === file && ['initial','${value}'].includes(file) ? 0 : 1)"`);
const atReview = byContent("third"), beforeReview = byContent("gold");
git(dir, "replace", "-d", reviewed);
ok([atReview, beforeReview].every(r => r.status === 0 && evidenceOf(r, "A-13") === `3 1 2 ${head} 2 2`),
  "the checkout and check both use original content despite a replacement on the reviewed head", atReview.out);
const recorded = (r, sha, result) => r.out.includes(`13 A replay ${sha} ${result}`);
ok(recorded(atReview, reviewed, "green") && recorded(atReview, second, "failed")
  && recorded(beforeReview, reviewed, "failed") && recorded(beforeReview, second, "green")
  && [atReview, beforeReview].every(r => recorded(r, head, "green") && !r.out.includes(tip))
  && !guide.includes(head) && !counted.out.includes(head),
  "match exact observed revisions privately even when the totals and first green agree", beforeReview.out);

const problem = () => { try { wavesOnMain(source, [start]); return ""; } catch (e) { return e.message; } };
function badRecord(changes) {
  json(recordFile(start), { ...first, ...changes });
  git(source, "update-ref", MAIN_REF, commit(source, "bad record"));
  return problem();
}
json(recordFile(start), {});
const selected = wavesOnMain(source, [start]).get(start);
ok(namedSetup(source, setups.R.commit, selected).setup === "R" && namedSetup(source, next.setups.R.commit, selected).why,
  "only the selected wave's commit qualifies, ignoring the checkout's uncommitted record");
ok(badRecord({ start: next.start }).includes("this start") && badRecord({ setups: { ...setups, B: setups.R } }).includes("distinct R")
  && badRecord({ setups: { A: setups.A } }).includes("no setup R"), "reject another start, mixed records and missing R");
const badR = delta => badRecord({ setups: { ...setups, R: { ...setups.R, ...delta } } });
ok(badR({ ops: "../R.ops" }).includes("no file") && badR({ ops: "missing.ops" }).includes("no file")
  && badR({ ops: undefined }).includes("distinct R"), "R needs its list beside the record on main");
ok(badR({ commit: start }).includes("recorded tree") && badR({ tree: [setups.R.tree] }).includes("no setup R")
  && badR(next.setups.R).includes("reproduce"), "check the named commit, tree type and the tree reproduced by the list");
// #2087. The common patch changes a file renamed by one merge. R's own move overlaps another.
const reader = "reader file";
write(path.join(source, reader), "before\n");
const shared = wave(3, `--- a/${reader}\t\n+++ b/${reader}\t\n@@ -1 +1 @@\n-before\n+shared\n`);
write(path.join(source, "tasks/a.md"), "# Historical answer\n\n- **An item.** A sentence.\n");
const allowed = commit(source, "change a rule file");
git(source, "mv", reader, "renamed");
const overlap = commit(source, "rename the reader");
git(source, "update-ref", MAIN_REF, overlap);
const answers = read(host.ghData);
const invalid = [[16, allowed.slice(0, 12)], [17, [allowed]], [18, "HEAD^"], [19, null], [20, allowed, 14], [21, allowed, "21"]];
for (const [pr, sha, number = pr] of [[14, allowed], [15, overlap], ...invalid]) {
  answers[`/pulls/${pr}[?]`] = { ...answers["/pulls/13[?]"], number, merge_commit_sha: sha };
}
json(host.ghData, answers);
for (const [number] of invalid) {
  const result = build("R", "--setup", String(number), "--revised", shared.start);
  ok(refused(result) && result.out.includes("whole merge commit") && !fs.existsSync(path.join(folder, `R-${number}`)),
    `reject #${number}'s invalid host identity or merge before making a copy`, result.out);
}
for (const name of ["A", "R", "A2"]) {
  const result = build(name, "--setup", "15", "--revised", shared.start);
  ok(refused(result) && result.out.includes("readers' patch overlaps") && !fs.existsSync(path.join(folder, `${name}-15`)),
    `${name} refuses the old path of the merge's rename and removes the copy`, result.out);
}
const kept = build("R", "--setup", "14", "--revised", shared.start);
ok(kept.status === 0 && fs.readFileSync(copyFile("R-14", reader), "utf8") === "shared\n"
  && fs.existsSync(copyFile("R-14", "hidden/kept.md")), "a disjoint reader patch allows R's own rule move", kept.out);
done("the revised reading trial's setups");
