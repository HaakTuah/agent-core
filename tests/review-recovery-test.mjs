// Recovery after losing a reviewer (#2697). Generated identities exist for this run only.
// The authenticated request, the independent opinion and the verdict on the actual PR are different things.
//   node tests/review-recovery-test.mjs
import { generateKeyPairSync, sign } from "node:crypto";
import { tally } from "../scripts/scratch-core.mjs";
import { impactOf } from "../scripts/review-every.mjs";
import { requestText, opinionText, initiated, assessed } from "../scripts/review-recovery.mjs";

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
done("the request to recover review");
