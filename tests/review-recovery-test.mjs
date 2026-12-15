// Recovery after losing a reviewer (#2697). Generated identities exist for this run only.
// The authenticated request, the independent opinion and the verdict on the actual PR are different things.
//   node tests/review-recovery-test.mjs
import { generateKeyPairSync, sign } from "node:crypto";
import path from "node:path";
import { quick, scratch } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { impactOf } from "../scripts/review-every.mjs";
import { requestText, opinionText, initiated, assessed, recoveryCommand } from "../scripts/review-recovery.mjs";

const { ok, done } = tally();
const pair = () => generateKeyPairSync("ed25519");
const owner = pair(), reader = pair(), other = pair();
const now = 2000;
const scope = { repository: 8, number: 23, base: "b".repeat(40), head: "c".repeat(40), generation: 2,
  expires: 4000, lost: "The only hosted reader is unavailable", change: "Route the same duty to an independent session",
  restore: "Readopt the previous route by reviewed change if it returns" };
const trust = { expected: { ...scope }, owner: owner.publicKey, assessor: reader.publicKey, independent: true, current: true };
const signed = (text, by) => sign(null, Buffer.from(text), by.privateKey).toString("hex");
const request = signed(requestText(scope), owner);
const view = { verdict: "support", reason: "The required readers and their independence remain" };
const review = (opinion, by = reader) => ({ ...opinion, signature: signed(opinionText(scope, request, opinion), by) });
const evidence = { request, opinion: review(view) };
const result = assessed(scope, trust, evidence, now);
ok(result?.request === initiated(scope, trust, request, now) && result?.verdict === "support"
  && /^[a-f0-9]{64}$/u.test(result?.opinion) && result.request !== result.opinion,
"a successor can verify the decision and the independent opinion offline");
ok(initiated(scope, { expected: { ...scope }, owner: trust.owner, current: true }, request, now) === result?.request
  && !assessed(scope, trust, { request }, now), "losing a provider does not prevent initiation or supply an opinion");
ok(!initiated(scope, trust, "owner agreed", now) && !initiated(scope, trust, signed(requestText(scope), other), now),
"a quote, a shared login or a different signer cannot initiate");
for (const expected of [null, { ...scope, generation: 3 }, { ...scope, number: 51 }, { ...scope, head: "d".repeat(40) }]) {
  ok(!initiated(scope, { ...trust, expected }, request, now), "an old signed record must match the independent current scope");
}
for (const [key, value] of Object.entries({ repository: 9, number: 1, base: "a".repeat(40), head: "d".repeat(40),
  generation: 3, expires: 5000, lost: "something else", change: "more", restore: "different", extra: true })) {
  const changed = { ...scope, [key]: value };
  const current = { ...trust, expected: changed };
  ok(!initiated(changed, current, request, now) && !assessed(changed, current, evidence, now), `a different ${key} needs fresh evidence`);
}
const revised = { ...scope, head: "f".repeat(40) };
const next = { ...trust, expected: revised };
const renewed = signed(requestText(revised), owner);
ok(initiated(revised, next, renewed, now) && !assessed(revised, next, { request: renewed, opinion: evidence.opinion }, now),
"a fresh request signed by the same owner cannot carry an earlier assessment");
for (const key of Object.keys(scope)) {
  const less = { ...scope };
  delete less[key];
  ok(!initiated(less, trust, request, now), `the scope needs ${key}`);
}
for (const broken of [null, {}, { ...trust, current: false }, { ...trust, independent: false },
  { ...trust, owner: other.publicKey }, { ...trust, assessor: null }, { ...trust, assessor: other.publicKey }]) {
  ok(!assessed(scope, broken, evidence, now), "a current independent assignment is required");
}
for (const time of [null, -1, NaN, scope.expires, scope.expires + 1]) {
  ok(!initiated(scope, trust, request, time) && !assessed(scope, trust, evidence, time), "missing time or expired evidence holds");
}
for (const altered of [null, { request }, { ...evidence, request: "00" }, { ...evidence, opinion: review(view, other) },
  { ...evidence, opinion: { ...evidence.opinion, reason: "changed" } }, { ...evidence, opinion: { ...evidence.opinion, verdict: "oppose" } },
  { ...evidence, opinion: { ...evidence.opinion, signature: request } }, { ...evidence, owner: other.publicKey }]) {
  ok(!assessed(scope, trust, altered, now), "missing, altered or self-supplied evidence holds");
}
ok(!assessed(scope, { ...trust, assessor: owner.publicKey }, { request, opinion: review(view, owner) }, now),
"the initiating signer cannot certify its own request");
const opposed = assessed(scope, trust, { request, opinion: review({ ...view, verdict: "oppose" }) }, now);
ok(opposed?.verdict === "oppose" && opposed.request === result?.request && opposed.opinion !== result?.opinion,
"a signed objection stays an objection");
ok(!result?.done && !result?.approval && impactOf({ number: scope.number }) === undefined,
"even support supplies no review verdict or adoption");

// The command gets only the public records. Make and check the actual bytes each signer sees.
const { fresh } = scratch("recovery");
const publicHex = key => key.export({ format: "der", type: "spki" }).toString("hex");
const current = { ...scope, expires: now + 3600 };
const assignment = { ...trust, expected: current, owner: publicHex(trust.owner), assessor: publicHex(trust.assessor) };
const cli = (mode, from, body, time = now) => {
  const input = value => typeof value === "string" ? value : JSON.stringify(value);
  const files = { "from.json": input(from), ...(body === undefined ? {} : { "body.json": input(body) }) };
  const dir = fresh(files);
  return recoveryCommand([mode, ...Object.keys(files).map(file => path.join(dir, file))], time, dir);
};
const prepared = cli("request", current);
ok(prepared.status === 0 && prepared.stdout === requestText(current), "the owner can initiate alone with the exact signing bytes");
const authorization = signed(prepared.stdout, owner);
function assessedRecord(opinion) {
  const draft = { request: authorization, opinion };
  const response = cli("opinion", assignment, draft);
  ok(response.status === 0 && response.stdout === opinionText(current, authorization, opinion),
    "the reader signs the stated opinion and authenticated request together");
  return { ...draft, opinion: { ...opinion, signature: signed(response.stdout, reader) } };
}
const record = assessedRecord(view);
const answer = cli("verify", assignment, record);
const receipt = assessed(current, { ...trust, expected: current }, record, now);
ok(answer.status === 0 && answer.stdout.trim() === JSON.stringify(receipt) && receipt?.verdict === "support",
  "the successor receives only fingerprints and the signed verdict");
const dissent = cli("verify", assignment, assessedRecord({ verdict: "oppose", reason: "No independent evidence" }));
ok(dissent.status === 2 && dissent.stdout.includes('"verdict":"oppose"') && dissent.stderr.includes("Mend:"),
  "an objection is verifiable and stops the amendment");
const refuses = (...args) => quick(() => {
  const run = cli(...args);
  return run.status === 1 && run.stdout === "" && run.stderr.startsWith("FAIL:") && run.stderr.includes("Mend:");
});
ok(refuses("opinion", assignment, { request: "owner agreed", opinion: view }), "no opinion prepared on an unsupported claim");
ok(refuses("request", scope, undefined, scope.expires), "no expired scope sent for signing");
for (const source of [null, {}, { ...assignment, independent: false }, { ...assignment, current: false },
  { ...assignment, assessor: assignment.owner }, { ...assignment, owner: "../elsewhere" },
  { ...assignment, expected: { ...current, generation: current.generation + 1 } },
  { ...assignment, expected: { ...current, number: Number.MAX_SAFE_INTEGER + 1 } },
  { ...assignment, expected: { ...current, base: "e".repeat(40) } }]) {
  ok(refuses("verify", source, record), "the command checks current scope, keys and assignment");
}
const limit = 16384;
const within = JSON.stringify(record).padEnd(limit, " ");
ok(cli("verify", assignment, within).status === 0 && refuses("verify", assignment, within + " "),
  "the command reads exactly the byte limit and refuses one byte more");
const unsupported = signed(requestText(current).replace("recovery v1", "recovery v2"), owner);
ok(refuses("opinion", assignment, { request: unsupported, opinion: view }), "a signature for a newer format does not apply");
for (const bad of ["", null, [], "<tag>", "../outside", { ...record, version: 2 },
  { ...record, owner: assignment.owner }, { ...record, opinion: { ...record.opinion, verdict: "oppose" } },
  '{"request":"other",' + JSON.stringify(record).slice(1)]) {
  ok(refuses("verify", assignment, bad), "an invalid or ambiguous record fails without signing output");
}
done("the request to recover review");
