// Last line: yes
// Done: Reject npm advisories and unread audit evidence for the core's verified new versions.
// GitHub's dependency review cannot give npm's registry answer (#650). Use npm audit's Bulk
// Advisory endpoint only. Its Quick Audit fallback sends the whole tree and environment.
// https://docs.npmjs.com/cli/v11/commands/npm-audit/#bulk-advisory-endpoint
import { uniqueJson } from "./json-keys-read.mjs";
import { publicText } from "./public-text.mjs";
import { own } from "./own-mend.mjs";
import { MIB } from "./own-read.mjs";

const BULK = "https://registry.npmjs.org/-/npm/v1/security/advisories/bulk";
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

// npm returns matching advisories by name, without echoing versions. Ask about only one
// version of a name per request, leaving range evaluation entirely to npm.
function batches(entries) {
  const groups = [], next = new Map();
  for (const entry of entries) {
    const i = next.get(entry.name) ?? 0;
    (groups[i] ??= []).push(entry);
    next.set(entry.name, i + 1);
  }
  return groups;
}

// The registry's id alone goes to the log. CWE-506 means embedded malicious code.
// Neither deprecation nor a score is a verdict.
function advisory(a, name) {
  if (!Number.isSafeInteger(a?.id) || a.id < 1 || (a.name !== undefined && a.name !== name)) return null;
  if (typeof a.vulnerable_versions !== "string" || !a.vulnerable_versions.trim()) return null;
  if (typeof a.title !== "string" || !a.title.trim()) return null;
  if (a.cwe !== undefined && (!Array.isArray(a.cwe) || !a.cwe.every(c => typeof c === "string"))) return null;
  return { id: a.id, malicious: Boolean(a.cwe?.includes("CWE-506")) || /^malicious (?:code|package)\b/iu.test(a.title) };
}

async function request(batch, send) {
  const body = JSON.stringify(Object.fromEntries(batch.map(e => [e.name, [e.version]])));
  const text = await publicText(BULK, MIB, (url, options) => send(url,
    { ...options, method: "POST", headers: { "content-type": "application/json" }, body }));
  const reply = uniqueJson(text, 8);
  if (!object(reply)) return null;
  const expected = new Set(batch.map(e => e.name));
  return Object.keys(reply).every(key => expected.has(key)) ? reply : null;
}

function result(entry, reply) {
  const unread = { ...entry, unread: true };
  if (!reply) return unread;
  // Only names with matches occur in a valid bulk response. A named but empty or
  // damaged list is not an omission and cannot establish a clean result.
  if (!Object.hasOwn(reply, entry.name)) return { ...entry, advisories: [] };
  const rows = reply[entry.name];
  if (!Array.isArray(rows) || !rows.length) return unread;
  // A damaged row requires a retry, even when another row requires immediate removal.
  const advisories = rows.map(a => advisory(a, entry.name)).filter(a => a !== null);
  if (!advisories.length) return unread;
  return { ...(advisories.length === rows.length ? entry : unread), advisories };
}

/** One result per distinct verified {name, version} supplied by week-wait.mjs. */
export async function auditVersions(entries, send) {
  const results = [];
  for (const group of batches(entries)) {
    for (let i = 0; i < group.length; i += 100) {
      const batch = group.slice(i, i + 100);
      const reply = await request(batch, send).catch(() => null);
      for (const entry of batch) results.push(result(entry, reply));
    }
  }
  return results;
}

export function auditFailures(results) {
  const failures = [];
  for (const result of results) {
    const at = `${result.name}@${result.version}`;
    for (const a of result.advisories ?? []) {
      if (a.malicious) failures.push(own`FAIL: ${at}: malicious code, npm advisory ${a.id} (floor rules 7 and 15). Mend: remove it at once or restore the last good version. Use another package and privately report any exposure to the owner`);
      else failures.push(own`FAIL: ${at}: known vulnerability, npm advisory ${a.id} (floor rule 15). Mend: take a fixed version through the lookup and the week's wait or replace the package. For an indirect dependency, change the package bringing it`);
    }
    if (result.unread) failures.push(own`FAIL: ${at}: npm audit answer unread (floor rule 15). Mend: run the check again when npm answers. Leave this version out until it passes`);
  }
  return failures;
}
