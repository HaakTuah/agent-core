// The caller identity shared by a sync, its writers and its proof. Read the original
// text, including the BOM and line ends, so the parser's ranges address that text.
// Never expand aliases or reprint YAML. An uncertain reading is null, never [].
// Last line: yes
// Done: allow only unambiguous job call pins when proving a workflow change.
import { CORE } from "./core-address.mjs";
import { installed, loadSync } from "./packages.mjs";
import { LONGEST, pruned } from "./yaml-keys.mjs";

const address = CORE.toLowerCase() + "/";
const call = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/\.github\/workflows\/([A-Za-z0-9._-]+\.ya?ml)@([0-9a-f]{40})$/u;

function document(src, { Parser, Composer }) {
  const composer = new Composer({ schema: "core", prettyErrors: false });
  const docs = [];
  for (const token of new Parser().parse(src)) {
    if (pruned([token]).size) return null;
    docs.push(...composer.next(token));
    if (docs.length > 1) return null;
  }
  docs.push(...composer.end());
  const [doc] = docs;
  return docs.length === 1 && !doc.errors.length && !doc.warnings.length ? doc.contents : null;
}

const directText = (node, isScalar) => isScalar(node) && !node.anchor && !node.tag && typeof node.value === "string";

// Require direct, unshared mappings and text keys on the path to a call.
function fields(map, { isMap, isScalar }, field) {
  if (!isMap(map) || map.anchor || map.tag) return false;
  const keys = new Set();
  for (const { key } of map.items) {
    if (!directText(key, isScalar) || key.value === "<<") return false;
    const name = key.value.toLowerCase();
    if (keys.has(name) || (name === field && key.value !== field)) return false;
    keys.add(name);
  }
  return true;
}

// Accept only a literal whose decoded value and complete source agree.
function pinAt(src, uses, previous) {
  const value = uses.value;
  const match = call.exec(value);
  if (!match) return null;
  const [, name, sha] = match, [at, until] = uses.range;
  const literal = src.slice(at, until);
  if (literal !== value && literal !== '"' + value + '"' && literal !== "'" + value + "'") return null;
  const end = until - Number(literal !== value), start = end - sha.length;
  if (start < previous || src.slice(start, end) !== sha) return null;
  return { name, sha, start, end };
}

export function workflowPins(src) {
  if (typeof src !== "string" || src.length > LONGEST || /[\0\ufffd\u0085\u2028\u2029]|\r(?!\n)/u.test(src)) return null;
  try {
    if (!installed("yaml")) return null;
    const yaml = loadSync("yaml"), top = document(src, yaml), pins = [];
    if (!fields(top, yaml, "jobs")) return null;
    const jobs = top.get("jobs", true);
    if (!fields(jobs, yaml)) return null;
    for (const { key, value: job } of jobs.items) {
      if (!fields(job, yaml, "uses")) return null;
      const uses = job.get("uses", true);
      if (uses === undefined) continue;
      if (!directText(uses, yaml.isScalar)) return null;
      const value = uses.value;
      if (!value.trim().toLowerCase().startsWith(address)) continue;
      const pin = pinAt(src, uses, pins.at(-1)?.end ?? 0);
      if (!pin) return null;
      pins.push({ job: key.value, ...pin });
    }
    return pins;
  } catch { return null; }
}

export function rewritePins(src, pins, replace) {
  let out = "", at = 0;
  for (const [i, pin] of pins.entries()) {
    out += src.slice(at, pin.start) + replace(pin, i);
    at = pin.end;
  }
  return out + src.slice(at);
}

// Reproduce the entire second text by moving only the first text's pins.
export function onlyWorkflowPins(before, after, target) {
  const from = workflowPins(before), to = workflowPins(after);
  return from !== null && to !== null && from.length === to.length
    && from.every(({ start, sha }, i) => start === to[i].start && (!target || sha === to[i].sha || target === to[i].sha))
    && rewritePins(before, from, (_, i) => to[i].sha) === after;
}
