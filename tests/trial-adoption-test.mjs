// Tests of the record of taking the core in a release's trial (#1113; core-changes/releases.md, "Taking the core is
// measured at each release"): the line adoption.mjs prints for a trial's record, read for the commit tried; what
// release.mjs --trial takes of it; the record's numbers, their form from ADOPTION_SINCE on and what they say. The run
// itself: tests/upgrade-test.mjs. No call reaches the network, and no process is started. Node's own modules.
//
//   node tests/trial-adoption-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ANSWER, answerOf, said as measureSaid } from "../scripts/adoption.mjs";
import { RECORD, RECORD_ALONE, trial, trialAt, trialOptions, trialRecord } from "../scripts/release-trial.mjs";
import { ADOPTION_SINCE, adoptionAnswerOf, adoptionFormed, adoptionIn, adoptionOf, adoptionSaid } from "../scripts/trial-adoption.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const tmp = scratchDir("trial-adoption-test-");
const SHA = n => String(n).repeat(40);
const TRIED = SHA("a");
const now = { sha: TRIED, seconds: 9, verdict: "attached: yes", bytes: 40000 }, before = { sha: SHA("b"), seconds: 7, verdict: "attached: yes", bytes: 39000 };
const numbers = line => JSON.parse(line.slice(ANSWER.length));

// (the line adoption.mjs prints last, as a trial's record reads it)
const grown = numbers(answerOf(now, before, "release-9")), alone = numbers(answerOf({ ...now, verdict: null, bytes: null }, null, undefined));
ok(JSON.stringify(grown) === JSON.stringify({ commit: TRIED, verdict: "attached: yes", seconds: 9, bytes: 40000, beside: "release-9", grew: ["the seconds", "the bytes"], uncompared: [] })
  && JSON.stringify(alone) === JSON.stringify({ commit: TRIED, verdict: null, seconds: 9, bytes: null, beside: null, grew: null })
  && JSON.stringify(numbers(answerOf({ ...now, seconds: 8.4, bytes: 39000 }, before, "release-9")).grew) === "[]",
  "adoption.mjs's last line gives the commit measured, its verdict, seconds and bytes, and what it stood beside with what grew past it, null where it stood beside nothing",
  JSON.stringify([grown, alone]));

const threshold = [3.5, 3.6, 3.7].map(seconds => numbers(answerOf({ ...now, seconds, bytes: before.bytes }, { ...before, seconds: 3 }, "release-9")).grew);
ok(JSON.stringify(threshold) === JSON.stringify([[], [], ["the seconds"]]),
  "timing growth starts one recorded tenth past the 20% threshold", JSON.stringify(threshold));

const printed = `taking the core at ${TRIED.slice(0, 7)}: attached: yes in 9 s\nneither grew\n${answerOf(now, before, "release-9")}\n`;
const read = adoptionAnswerOf(printed, TRIED);
ok(JSON.stringify(read) === JSON.stringify({ adoption: { verdict: "attached: yes", seconds: 9, bytes: 40000, beside: "release-9", grew: ["the seconds", "the bytes"], uncompared: [] } })
  && JSON.stringify(adoptionAnswerOf(answerOf({ ...now, verdict: null, bytes: null }, null), TRIED).adoption) === JSON.stringify({ verdict: null, seconds: 9, bytes: null, beside: null, grew: null })
  // (a verdict other than attached: yes fails the script but is recorded all the same: a release waits on no number)
  && adoptionAnswerOf(answerOf({ ...now, verdict: "attached: no, the copy's checks fail" }, before, "release-9"), TRIED).adoption?.verdict === "attached: no, the copy's checks fail",
  "what adoption.mjs printed is read from its last answer line, for the commit tried, as the record's numbers", JSON.stringify(read));

const line = o => `${ANSWER}${JSON.stringify({ ...grown, ...o })}`;
const refused = [
  "taking the core at aaaaaaa: attached: yes in 9 s\n", "", `${ANSWER}not json`, `${ANSWER}[]`, `${ANSWER}null`,
  line({ commit: undefined }), line({ commit: 7 }), line({ verdict: "yes" }), line({ verdict: 1 }), line({ seconds: -1 }), line({ seconds: "9" }),
  line({ bytes: 0 }), line({ bytes: 1.5 }), line({ beside: null }), line({ beside: "" }), line({ grew: null }), line({ grew: ["the time"] }),
  line({ grew: ["the bytes", "the bytes"] }), line({ beside: null, grew: [] }), `${line({})}\n${line({ grew: ["the time"] })}`,
  line({ uncompared: ["the bytes"] }), line({ uncompared: "the time" }), line({ grew: [], uncompared: ["the bytes", "the bytes"] }),
  line({ grew: [], bytes: null }), line({ grew: [], verdict: null }), line({ grew: [], verdict: "attached: not read, no answer" }),
];
ok(refused.every(t => /holds no line `adoption answer: `/.test(adoptionAnswerOf(t, TRIED).why ?? "")) && /measures bbbbbbb, not the commit tried, aaaaaaa/.test(adoptionAnswerOf(line({ commit: SHA("b") }), TRIED).why ?? ""),
  "an answer of no form, none at all, a last one of no form after one in form, and one for another commit are refused", refused.filter(t => !adoptionAnswerOf(t, TRIED).why).join("\n"));

// (what release.mjs --trial takes after the commit)
ok(JSON.stringify(adoptionIn(["b", "a", "--adoption", "f", "--sync", "s"])) === JSON.stringify({ rest: ["b", "a", "--sync", "s"], file: "f" })
  && JSON.stringify(adoptionIn(["b", "a"])) === JSON.stringify({ rest: ["b", "a"], file: undefined })
  && [["--adoption", "f", "--adoption", "g"], ["--adoption"]].every(a => /takes one `--adoption/.test(adoptionIn(a).why ?? "")),
  "--trial takes one --adoption with its file, anywhere after the commit, and refuses two or one with no file");
const file = (name, text) => { const f = path.join(tmp, name); fs.writeFileSync(f, text); return f; };
const given = adoptionOf(file("adoption.txt", printed), TRIED);
ok(JSON.stringify(given) === JSON.stringify(read) && /given no --adoption[\s\S]*Mend: run `node scripts\/adoption\.mjs --at a{40} > /.test(adoptionOf(undefined, TRIED).why ?? "")
  && /gone\.txt, given with --adoption, cannot be read/.test(adoptionOf(path.join(tmp, "gone.txt"), TRIED).why ?? "")
  && /given with --adoption, measures aaaaaaa, not the commit tried/.test(adoptionOf(file("other.txt", printed), SHA("c")).why ?? ""),
  "the file given with --adoption is read for the commit tried, and none given, one not read and one for another commit are refused, each with its mend", JSON.stringify(given));
const fail = why => { throw new Error(why); };
const refusal = args => { try { trial(args, fail); return ""; } catch (e) { return e.message; } };
ok(/takes one `--adoption/.test(refusal([TRIED, "--adoption", "f", "--adoption", "g"])) && /lies in the core's own repository/.test(refusal([TRIED, "--adoption", fileURLToPath(import.meta.url)])),
  "release.mjs --trial refuses --adoption twice, and a file of it kept in the core's own repository");
// (each command the mend of a cut held for its trial prints, its commit and files filled in, is taken by the options
// --trial reads, the measure among them)
let made = 0;
const printedMend = String(trialAt(TRIED, () => "").held ?? "");
const commands = [...printedMend.matchAll(/`(node scripts\/release\.mjs --trial [^`]+)`/g)].map(m => m[1]);
const options = c => trialOptions(TRIED, c.replace("<the commit tried>", TRIED).replace("<run id>", "23").replace(/<[^>]+>/g, () => file(`given-${++made}.txt`, "")).split(" ").slice(4));
const [withProjects, noProject] = commands.map(options);
ok(JSON.stringify(commands) === JSON.stringify([RECORD, RECORD_ALONE])
  && [withProjects, noProject].every(o => o.refused === null && typeof o.measured === "string")
  && withProjects.run === 23 && withProjects.syncs.length === 1 && withProjects.drafts.length === 1 && noProject.run === undefined,
  "the mend of a cut held for its trial prints the commands that record one, with the projects tried and with none, and --trial takes each with its --adoption",
  printedMend);

// (the record: its numbers, their form from ADOPTION_SINCE on, and what it says)
const day = ADOPTION_SINCE, earlier = "2026-12-11";
const measured = trialRecord(TRIED, day, [], [], [], 0, read.adoption), unmeasured = trialRecord(TRIED, day, []), old = trialRecord(TRIED, earlier, []);
ok(JSON.stringify(measured.adoption) === JSON.stringify(read.adoption) && !Object.hasOwn(unmeasured, "adoption")
  && adoptionFormed(measured) && adoptionFormed(old) && !adoptionFormed(unmeasured) && !adoptionFormed({ ...measured, adoption: { ...read.adoption, grew: null } }) && !adoptionFormed({ ...old, adoption: null }),
  "the record holds the numbers, in their form, from ADOPTION_SINCE on; one written before then holds none and stands, and one of no form does not");
const at = r => trialAt(TRIED, args => (args[0] === "show" ? JSON.stringify(r) : ""));
const [said, heldUnmeasured, saidOld] = [at(measured), at(unmeasured), at(old)];
ok(said.held === null && said.said.endsWith(`Taking the core at ${TRIED.slice(0, 7)}: attached: yes in 9 s from an empty repository, a builder reading 40000 bytes at its start, beside release-9, the seconds and the bytes grew, to be named to the owner with this release.`)
  && /has not run for aaaaaaa: reports\/release-trial\.json is in no form this script writes/.test(heldUnmeasured.said) && heldUnmeasured.held !== null
  && saidOld.held === null && !saidOld.said.includes("Taking the core"),
  "the cut says the numbers and what grew, to be named to the owner; a record from ADOPTION_SINCE on without them holds the cut, and an older one says none", [said.said.slice(-300), heldUnmeasured.said, saidOld.said.slice(-200)].join("\n"));
ok(adoptionSaid({ commit: TRIED, adoption: { verdict: null, seconds: 1, bytes: null, beside: null, grew: null } }) === `Taking the core at ${TRIED.slice(0, 7)}: no verdict in 1 s from an empty repository, a builder reading an uncounted number of bytes at its start, with no release before it to stand beside.`
  && adoptionSaid({ commit: TRIED, adoption: { ...read.adoption, grew: [] } }).endsWith("beside release-9, neither grew.") && adoptionSaid(old) === "",
  "what it says where nothing was printed, nothing stood beside it, or nothing grew");

// #2775: a missing number neither grew nor stayed steady. The other number can still be compared.
const growthCases = [
  [now, { ...before, verdict: "attached: no, 1 thing in the way" }, ["the seconds", "the bytes"], /the seconds and the bytes grew|grew: the seconds and the bytes/],
  [now, { ...before, seconds: 8, bytes: null }, [], /the seconds did not grow.*the bytes could not be compared/],
  [now, { ...before, bytes: null }, ["the seconds"], /the seconds.*the bytes could not be compared/],
  [{ ...now, bytes: null }, before, ["the seconds"], /the seconds.*the bytes could not be compared/],
  [now, { ...before, wrong: "failed", seconds: 0, verdict: null }, ["the bytes"], /the bytes.*the seconds could not be compared/],
  [now, { ...before, wrong: "failed", seconds: 0, verdict: "attached: no" }, ["the bytes"], /the bytes.*the seconds could not be compared/],
  [now, { ...before, verdict: "attached: not read, no answer", seconds: 0 }, ["the bytes"], /the bytes.*the seconds could not be compared/],
  [{ ...now, verdict: null }, { ...before, bytes: now.bytes }, [], /the bytes did not grow.*the seconds could not be compared/],
  [now, { ...before, wrong: "failed", seconds: 0, verdict: null, bytes: null }, [], /the seconds and the bytes could not be compared/],
];
for (const [current, prior, grew, expected] of growthCases) {
  const summary = measureSaid(current, prior, "release-9").lines[2];
  const { adoption } = adoptionAnswerOf(answerOf(current, prior, "release-9"), TRIED);
  const release = at(trialRecord(TRIED, day, [], [], [], 0, adoption));
  ok(JSON.stringify(adoption?.grew) === JSON.stringify(grew) && expected.test(summary)
    && expected.test(release.said.split("beside release-9,").at(-1)) && release.held === null,
    `both summaries report supported growth and any missing comparisons (${expected.source})`, `${summary}\n${release.said}`);
}
const legacy = adoptionAnswerOf(line({ grew: [], bytes: null, uncompared: undefined }), TRIED).adoption;
const legacyGrowth = adoptionAnswerOf(line({ uncompared: undefined }), TRIED).adoption;
ok(adoptionFormed({ day, adoption: legacy }) && adoptionSaid({ commit: TRIED, adoption: legacy }).includes("no growth was recorded")
  && adoptionSaid({ commit: TRIED, adoption: legacyGrowth }).includes("growth was recorded in the seconds and the bytes"),
  "old records with an empty growth list remain readable without asserting that both numbers were compared");

done("the record of taking the core in a release's trial");
