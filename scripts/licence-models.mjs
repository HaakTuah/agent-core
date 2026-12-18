// A model's weights in the licence check's audit (floor rule 10, in floor/topics/licences.md beside this folder, and
// rule 7's "A model's weights the product fetches are pinned", in floor/topics/what-ships.md; #485). An entry of "kind":
// "model" lists one model's weights that the product ships, or is built with ("ships": true, its notice with it), or
// fetches when it runs ("fetched": true): each names its exact "version", its "publisher" and the "digest" its weights
// are checked against (SHA-256 or SHA-512, as hex, "sha256:" or "sha512:" before it or not), never "the newest"; one
// that ships or is fetched is held to the list for what ships, an agent's tools' "agentTools" being the form it follows.
// Where a file of the project writes out the address its weights are fetched from, the entry names it as "address" (one,
// or a list), which licence-scan.mjs holds: never at a branch's newest; one only a tool, a test or a benchmark fetches
// says "fetched": false, held to the tools' list. The owner's own entry (kind "own") names weights the owner made, with
// their address and digest where the product fetches them.
// licences.mjs holds each entry to it; licence-scan.mjs, that a tracked file of weights, known by its name, is covered
// by such an entry. Weights a user brings are no entry: the product ships and fetches none. Node's own modules only.
import { createHash } from "node:crypto";
import { own } from "./own-mend.mjs";

export const MODEL = "model";
// A file of weights by its name, in the forms the common runtimes load (ONNX, GGUF and GGML, safetensors, TensorFlow
// Lite, Core ML, PyTorch, Keras, Caffe); one in another form is a binary file, which the scan holds to an entry already.
const EXTENSIONS = "onnx|ort|gguf|ggml|safetensors|tflite|mlmodel|pt|pth|ckpt|keras|caffemodel";
export const WEIGHTS = new RegExp(`\\.(${EXTENSIONS})$`, "iu");
// An address written out in a file starts with http(s) in any case. Both patterns end at a blank, quote, angle or
// round bracket or semicolon. CUT also ends at braces, square brackets and bars, as in Markdown links, flow maps
// and shell pipes. WHOLE keeps those characters where CUT reads no weights from the same start, as for "${REV}".
// A bar before another address marks a boundary in bare text outside braces and embedded query addresses.
// A literal fetch argument keeps the bar in its URL. A literal split call gives separate addresses.
// For other quoted uses, keep each plausible weights address because its later use is unknown.
const CUT = /\bhttps?:\/\/[^\s"'`<>()[\]{}|;]+/giu, TOKEN_CHAR = /[^\s"'`<>();]/u;
const WHOLE = new RegExp(`\\bhttps?://${TOKEN_CHAR.source}+`, "giu");
const BOUNDARIES = /[{}]|\|(?=https?:\/\/)/giu, LIST_BOUNDARIES = /[{}|]/gu;
const TRAILING = new Set(".,:!?&]}|");
const SPACE = /\s/u, AFTER_SPACE = /\s*/uy, QUOTES = new Set("'\"`");
const SPLIT_CALL = /\s*\.\s*split\s*\(\s*(['"`])\|\1\s*\)/uy;
const FETCH_NAME = /(?:^|[^\p{ID_Continue}$])fetch$/u;
const EMBEDDED = /^[^?#]*[?#][^|]*https?:\/\//iu;
const PLACEHOLDER = /^\{[^{}\s"'`<>()[\]|;]+\}/u;

// A surrounding brace can close after a placeholder's own matched brace. Keep the latter when stripping punctuation.
function balancedBraceEnd(address) {
  let depth = 0, end = 0;
  for (let i = 0; i < address.length; i++) {
    if (address[i] === "{") depth++;
    if (address[i] === "}" && depth > 0) { depth--; end = i + 1; }
  }
  return end;
}
function trimmed(address) {
  let end = address.length;
  while (end > 0 && TRAILING.has(address[end - 1])) end--;
  if (address.indexOf("}", end) !== -1) end = Math.max(end, balancedBraceEnd(address));
  return address.slice(0, end);
}
const WEIGHTS_PATH = new RegExp(`\\.(?:${EXTENSIONS})$`, "iu");
const isWeights = (a) => WEIGHTS_PATH.test(a.split(/[?#]/u, 1)[0]);

function beforeSpace(text, start) {
  while (start > 0 && SPACE.test(text[start - 1])) start--;
  return start;
}
function afterSpace(text, end) {
  AFTER_SPACE.lastIndex = end;
  AFTER_SPACE.test(text);
  return AFTER_SPACE.lastIndex;
}
function quotedAt(text, start, end) {
  const after = afterSpace(text, end), quote = text[after];
  if (!QUOTES.has(quote)) return null;
  // WHOLE consumes the rest of this token. Its one prefix can hold relative list items.
  while (start > 0 && TOKEN_CHAR.test(text[start - 1])) start--;
  const open = beforeSpace(text, start) - 1;
  return text[open] === quote ? { start: open, end: after + 1, value: text.slice(start, end) } : null;
}
function fetchArgument(text, quote) {
  const open = beforeSpace(text, quote.start) - 1;
  if (text[open] !== "(") return false;
  const nameEnd = beforeSpace(text, open);
  return FETCH_NAME.test(text.slice(Math.max(0, nameEnd - 6), nameEnd)) && /[),]/u.test(text[afterSpace(text, quote.end)]);
}
function bareCandidates(address) {
  const first = address.match(CUT) ?? [];
  const cut = first.map(trimmed), whole = trimmed(address);
  if (!isWeights(cut[0] ?? "")) return [...cut, whole];
  // CUT can stop within the URL's query, at the opening brace of a placeholder.
  const prefix = first[0];
  if (address.startsWith(prefix) && isWeights(whole) && address[prefix.length] === "{" && PLACEHOLDER.test(address.slice(prefix.length))) {
    return [whole, ...cut.slice(1)];
  }
  return cut;
}
// A quoted value may be split later at any outer bar, even beside a relative item.
// Keep its whole spelling too. Only bare text needs punctuation trimming.
function* joinedCandidates(address, quoted) {
  if (quoted) yield address;
  let depth = 0, from = 0, nested = false;
  const parts = piece => quoted ? [piece] : nested ? [trimmed(piece)] : bareCandidates(piece);
  for (const { 0: mark, index } of address.matchAll(quoted ? LIST_BOUNDARIES : BOUNDARIES)) {
    if (mark === "{") { depth++; continue; }
    if (mark === "}") { depth = Math.max(0, depth - 1); continue; }
    if (depth > 0) { nested = true; continue; }
    const piece = address.slice(from, index);
    if (!quoted && EMBEDDED.test(piece)) { yield trimmed(address.slice(from)); return; }
    yield* parts(piece);
    from = index + 1;
    nested = false;
  }
  yield* parts(address.slice(from));
}
function candidates(text, address, at) {
  const quote = quotedAt(text, at, at + address.length);
  if (quote) {
    if (fetchArgument(text, quote)) return [quote.value];
    SPLIT_CALL.lastIndex = quote.end;
    if (SPLIT_CALL.test(text)) return quote.value.split("|");
    if (quote.value.includes("|")) return joinedCandidates(quote.value, true);
  }
  return address.includes("|") ? joinedCandidates(address, false) : bareCandidates(address);
}
/** Each address of a model's weights the text `text` writes out, whole, its query and fragment with it, so an entry
 *  names the address the product fetches: one whose path, before its query, ends in one of those forms. */
export function weightsAddresses(text) {
  const source = String(text), addresses = new Set();
  for (const { 0: address, index } of source.matchAll(WHOLE)) {
    for (const found of candidates(source, address, index)) if (/^https?:\/\//iu.test(found) && isWeights(found)) addresses.add(found);
  }
  return [...addresses];
}
// An address that takes weights at the newest of a branch or a release, never one version: Hugging Face's resolve/main
// and the like, GitHub's raw files at a branch, by its name or by refs/heads/, and its latest release.
export const NEWEST = /\/(?:resolve|raw|blob)\/(?:main|master|head)\/|^https?:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/(?:main|master|head)\/|\/refs\/heads\/|\/releases\/latest\//iu;
/** Whether the entry `e` may cover a tracked file of weights, or name an address of them: one of kind "model", or the
 *  owner's own work (kind "own"), weights the owner made, which carry the owner's terms alone and no publisher (floor
 *  rule 10). */
export const coversWeights = (e) => e?.kind === MODEL || e?.kind === "own";
/** The addresses such an entry says its weights are fetched from ("address": one, or a list). */
export const addressesOf = (e) => (coversWeights(e) ? [e.address].flat().filter((a) => typeof a === "string" && a.trim() !== "").map((a) => a.trim()) : []);
/** Whether such an entry stands for weights the product fetches when it runs: "fetched": true, or an "address" where it
 *  does not say "fetched": false, which says that only a tool, a test or a benchmark fetches them (licence-scan.mjs
 *  refuses that of an address in a file that reaches users). */
export const fetchedForUsers = (e) => coversWeights(e) && (e.fetched === true || (e.fetched !== false && addressesOf(e).length > 0));
const DIGEST = /^(?:sha256:)?[0-9a-f]{64}$|^(?:sha512:)?[0-9a-f]{128}$/iu;
const declared = e => typeof e.digest === "string" && DIGEST.test(e.digest.trim());

// The scan and sync step check each declared digest against this file alone (#2256). Read the blob once,
// hashing once per algorithm even where entries overlap. pinFaults handles missing and malformed pins.
export function digestFaults(audit, file, models, read) {
  const pinned = models.filter(declared);
  if (!pinned.length) return [];
  const bytes = read(), hashes = new Map();
  const faults = [];
  for (const entry of pinned) {
    const at = `${audit}: ${entry.name}: ${file}`;
    if (bytes === null) {
      faults.push({ entry, message: own`${at}: cannot check the digest of the tracked weights (floor rule 7). Mend: stage a readable regular file of at most 64 MiB or keep it out of git` });
      continue;
    }
    const hex = entry.digest.trim().toLowerCase().split(":").at(-1);
    const algorithm = hex.length === 64 ? "sha256" : "sha512";
    if (!hashes.has(algorithm)) hashes.set(algorithm, createHash(algorithm).update(bytes).digest("hex"));
    if (hex !== hashes.get(algorithm)) faults.push({ entry, message: own`${at}: the ${algorithm} digest does not match the tracked weights (floor rule 7). Mend: restore the verified file or verify the new weights and record their digest in the audit, using separate entries for different digests` });
  }
  return faults;
}
// (a version that is no one version: a word for the newest, a range or a wildcard)
const LOOSE = /^(?:latest|newest|main|master|head|stable|current|next|any)$|[*^~<>|]|^x$|\.x\b|\s/iu;

/** Whether the entry `e` stands for what runs on users' machines, so its licence is held to the list for what ships:
 *  it ships, or it is a model's weights the product fetches when it runs (fetchedForUsers). */
export const runsForUsers = (e) => e.ships === true || fetchedForUsers(e);

/** What is wrong with the audit entry `e` (of the audit at `audit`) as a model's weights, each with its mend: none
 *  where it is no model's and holds no "fetched", nor where it is the owner's own and names no address nor "fetched".
 *  Weights the owner made are pinned only where they are fetched, by their digest and an address at no branch's
 *  newest: the owner's own work names no version (licence-scan.mjs) and no publisher but the owner. */
export function modelFaults(audit, e) {
  const at = `${audit}: ${e.name}`;
  if (!coversWeights(e)) return e.fetched === undefined ? [] : [own`${at}: "fetched" is said only of a model's weights. Mend: write "kind": "model" on it where it is one, or take "fetched" out`];
  if (e.kind === "own" && e.address === undefined && e.fetched === undefined) return [];
  return [...fetchFaults(at, e), ...pinFaults(at, e)];
}

// (what is wrong with the entry's "address" and "fetched")
function fetchFaults(at, e) {
  const faults = [];
  if (e.address !== undefined && addressesOf(e).length !== [e.address].flat().length) faults.push(own`${at}: "address" is not an address, nor a list of them. Mend: write the address the product fetches these weights from, or a list of them, else take it out`);
  for (const a of addressesOf(e)) if (NEWEST.test(a)) faults.push(own`${at}: its address ${a} takes the weights at a branch's newest, never one exact version (floor rule 7). Mend: write the publisher's revision, a commit, in place of the branch`);
  if (e.fetched !== undefined && typeof e.fetched !== "boolean") faults.push(own`${at}: "fetched" is not true or false. Mend: write "fetched": true where the product fetches these weights when it runs, "fetched": false where only a tool, a test or a benchmark does, else take it out`);
  return faults;
}

// (what is wrong with the entry's version, publisher and digest: the owner's own names its digest alone)
function pinFaults(at, e) {
  const faults = [], named = (v) => typeof v === "string" && v.trim() !== "";
  if (e.kind !== "own" && (!named(e.version) || LOOSE.test(e.version.trim()))) faults.push(own`${at}: a model's weights name one exact version, never "the newest" nor a range (floor rule 7). Mend: write the exact version, or the publisher's revision, as "version"`);
  if (e.kind !== "own" && !named(e.publisher)) faults.push(own`${at}: a model's weights name their publisher (floor rule 7). Mend: write who publishes them as "publisher"`);
  if (!declared(e)) faults.push(own`${at}: a model's weights name the digest they are checked against (floor rule 7). Mend: write their SHA-256 as "digest", 64 hex digits ("sha256:" before it or not), and check the weights against it before they are loaded`);
  return faults;
}
