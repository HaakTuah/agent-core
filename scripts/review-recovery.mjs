// Owner-initiated review recovery (#2697, tasks/reviews.md, point 1). Optional offline verifier.
// The project supplies the scope from the actual revision and the current assignment from a source independent
// of the proposal. Never take trust, time, the expected revision or the verifier from a proposed change.
// The owner alone controls the first signing identity. Never give it to a session. The second belongs to
// the assigned, qualified reader, independent of the writers. Different keys alone cannot establish that.
// Neither function grants rights, posts a status, substitutes for a review or changes what the project enforces.
// Node's own modules. No clock, host, file or process access. Times are Unix seconds.
import { createHash, verify } from "node:crypto";

const positive = n => Number.isSafeInteger(n) && n > 0;
const commit = s => typeof s === "string" && /^[a-f0-9]{40}$/u.test(s);
const words = s => typeof s === "string" && s.trim() !== "";
const exact = (row, fields) => row && typeof row === "object" && !Array.isArray(row)
  && Object.keys(row).length === fields.length && fields.every(k => Object.hasOwn(row, k));
const fields = ["repository", "number", "base", "head", "generation", "expires", "lost", "change", "restore"];
const digest = (message, signature) => createHash("sha256").update(message).update(signature).digest("hex");
const signatureOf = (key, text, signature) => key?.type === "public" && key.asymmetricKeyType === "ed25519"
  && typeof signature === "string" && /^[a-f0-9]{128}$/u.test(signature)
  && verify(null, Buffer.from(text), key, Buffer.from(signature, "hex"));

// Each signer reads and signs the exact UTF-8 text, without a trailing newline. The second signs the first
// decision as well as the opinion. An exported record contains both detached signatures and the public facts.
export function requestText(scope) {
  if (!exact(scope, fields) || ![scope.repository, scope.number, scope.generation, scope.expires].every(positive)
      || !commit(scope.base) || !commit(scope.head) || scope.head === scope.base
      || ![scope.lost, scope.change, scope.restore].every(words)) return null;
  return JSON.stringify(["request review recovery v1", Object.fromEntries(fields.map(k => [k, scope[k]]))]);
}

export function opinionText(scope, request, opinion) {
  const text = requestText(scope);
  if (!text || !words(opinion?.reason) || !["support", "oppose"].includes(opinion.verdict)) return null;
  return JSON.stringify(["assess review recovery v1", text, request, opinion.verdict, opinion.reason]);
}

// Advance the trusted generation on withdrawal, conflict or replacement, including a return to an earlier policy.
// "current" requires an independent check of that generation, the decision's standing and the exact scope.
export function initiated(scope, trust, request, now) {
  try {
    const text = requestText(scope);
    if (trust.current !== true || !text || requestText(trust.expected) !== text || !positive(now) || now >= scope.expires) return null;
    return signatureOf(trust.owner, text, request) ? digest(text, request) : null;
  } catch { return null; }
}

// The two fingerprints identify what a successor checked. Preserve the signed text too, including any dissent.
export function assessed(scope, trust, evidence, now) {
  try {
    if (!exact(evidence, ["request", "opinion"]) || !exact(evidence.opinion, ["verdict", "reason", "signature"])) return null;
    const { request, opinion } = evidence;
    const id = initiated(scope, trust, request, now);
    if (!id || trust.independent !== true || trust.owner.equals(trust.assessor)) return null;
    const text = opinionText(scope, request, opinion);
    if (!text || !signatureOf(trust.assessor, text, opinion.signature)) return null;
    return { request: id, opinion: digest(text, opinion.signature), verdict: opinion.verdict };
  } catch { return null; }
}
