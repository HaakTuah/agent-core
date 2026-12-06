// A model's weights in the licence check's audit (floor rule 10, in floor/topics/licences.md beside this folder, and
// rule 7's "A model's weights the product fetches are pinned", in floor/topics/what-ships.md; #485). An entry of "kind":
// "model" lists one model's weights that the product ships, or is built with ("ships": true, its notice with it), or
// fetches when it runs ("fetched": true): each names its exact "version", its "publisher" and the "digest" its weights
// are checked against (SHA-256 or SHA-512, as hex, "sha256:" or "sha512:" before it or not), never "the newest"; one
// that ships or is fetched is held to the list for what ships, an agent's tools' "agentTools" being the form it follows.
// licences.mjs holds each entry to it; licence-scan.mjs, that a tracked file of weights, known by its name, is covered
// by such an entry. Weights a user brings are no entry: the product ships and fetches none. Node's own modules only.
import { own } from "./own-mend.mjs";

export const MODEL = "model";
// A file of weights by its name, in the forms the common runtimes load (ONNX, GGUF and GGML, safetensors, TensorFlow
// Lite, Core ML, PyTorch, Keras, Caffe); one in another form is a binary file, which the scan holds to an entry already.
export const WEIGHTS = /\.(onnx|ort|gguf|ggml|safetensors|tflite|mlmodel|pt|pth|ckpt|keras|caffemodel)$/iu;
const DIGEST = /^(?:sha256:)?[0-9a-f]{64}$|^(?:sha512:)?[0-9a-f]{128}$/iu;
// (a version that is no one version: a word for the newest, a range or a wildcard)
const LOOSE = /^(?:latest|newest|main|master|head|stable|current|next|any)$|[*^~<>|]|^x$|\.x\b|\s/iu;

/** Whether the entry `e` stands for what runs on users' machines, so its licence is held to the list for what ships:
 *  it ships, or it is a model's weights the product fetches when it runs. */
export const runsForUsers = (e) => e.ships === true || (e.kind === MODEL && e.fetched === true);

/** What is wrong with the audit entry `e` (of the audit at `audit`) as a model's weights, each with its mend: none
 *  where it is no model's and holds no "fetched". */
export function modelFaults(audit, e) {
  const at = `${audit}: ${e.name}`;
  if (e.kind !== MODEL) return e.fetched === undefined ? [] : [own`${at}: "fetched" is said only of a model's weights. Mend: write "kind": "model" on it where it is one, or take "fetched" out`];
  const faults = [];
  if (e.fetched !== undefined && typeof e.fetched !== "boolean") faults.push(own`${at}: "fetched" is not true or false. Mend: write "fetched": true where the product fetches these weights when it runs, else take it out`);
  if (typeof e.version !== "string" || !e.version.trim() || LOOSE.test(e.version.trim())) faults.push(own`${at}: a model's weights name one exact version, never "the newest" nor a range (floor rule 7). Mend: write the exact version, or the publisher's revision, as "version"`);
  if (typeof e.publisher !== "string" || !e.publisher.trim()) faults.push(own`${at}: a model's weights name their publisher (floor rule 7). Mend: write who publishes them as "publisher"`);
  if (typeof e.digest !== "string" || !DIGEST.test(e.digest.trim())) faults.push(own`${at}: a model's weights name the digest they are checked against (floor rule 7). Mend: write their SHA-256 as "digest", 64 hex digits ("sha256:" before it or not), and check the weights against it before they are loaded`);
  return faults;
}
