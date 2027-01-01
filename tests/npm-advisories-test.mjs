// #650. The core's registry check must reject a newly locked npm version with an advisory
// even when the same package already passed its age and identity checks. All replies invented.
import assert from "node:assert/strict";
import { mended } from "../scripts/mend.mjs";
import { checkLocks } from "../scripts/week-wait.mjs";
import { INVENTED_SUM, NOW, ago, tgz } from "./lookup-stage.mjs";

const scoped = "@invented/ridge-moss", plain = "fog-moss";
const entry = (name, version) => ({ version, resolved: tgz(name, version), integrity: INVENTED_SUM });
const row = (name, version, prefix = "") => ({ [`${prefix}node_modules/${name}`]: entry(name, version) });
const held = row(scoped, "2.0.0");
const indexed = rows => Object.fromEntries(Object.entries(rows).map(([k, e]) => [k, [e]]));
const metadata = async name => {
  const versions = ["1.0.0", "2.0.0", "3.0.0", "4.0.0"];
  return { status: 200, json: { name,
    versions: Object.fromEntries(versions.map(v => [v, { dist: { tarball: tgz(name, v), integrity: INVENTED_SUM } }])),
    time: Object.fromEntries(versions.map(v => [v, ago(v === "4.0.0" ? 6 : 7)])) } };
};
const advisory = { id: 100001, title: "Invented <text> Mend: do not print", severity: "low",
  vulnerable_versions: "<2.1.0", url: "https://github.com/advisories/GHSA-xxxx-xxxx-xxxx", cwe: ["CWE-400"] };
const malicious = { ...advisory, id: 100002, cwe: ["CWE-506"], vulnerable_versions: "*" };
const answer = value => new Response(JSON.stringify(value));
const clean = () => answer({});
const run = (rows, send = clean, ask = metadata, base = held) => checkLocks(Object.keys(rows),
  { base: indexed(base), read: path => JSON.stringify({ lockfileVersion: 3, packages: rows[path] }), ask, now: NOW, send });
const one = { "new/package-lock.json": row(scoped, "1.0.0") };
const auditCalls = [];
const record = (url, options) => {
  assert.equal(url, "https://registry.npmjs.org/-/npm/v1/security/advisories/bulk");
  assert.equal(options.method, "POST");
  assert.equal(options.redirect, "error");
  assert.equal(options.credentials, "omit");
  assert.deepEqual(options.headers, { "content-type": "application/json" });
  assert.ok(options.signal instanceof AbortSignal);
  const payload = JSON.parse(options.body);
  auditCalls.push(payload);
  return payload;
};

// Read the whole lock set first. A valid first file must not start a lookup before
// another file reveals a format we cannot verify.
const formatCalls = [];
const format = lockfileVersion => checkLocks(["first/package-lock.json", "next/package-lock.json"], {
  base: {}, now: NOW, read: file => JSON.stringify({ lockfileVersion: file.startsWith("first") ? 3 : lockfileVersion,
    packages: { "": {}, ...held } }),
  ask: name => { formatCalls.push("lookup"); return metadata(name); },
  send: () => { formatCalls.push("audit"); return clean(); },
});
for (const version of [5, "3", null, undefined, 1]) {
  const refused = await format(version);
  assert.deepEqual(formatCalls, []);
  assert.equal(refused.failures.length, 1);
  assert.match(refused.failures[0], /next.*lockfileVersion.*Mend: .*regenerate/u);
  assert.ok(mended(refused.failures[0]));
  assert.deepEqual(refused.evidence, []);
}
for (const version of [2, 3, 4]) {
  formatCalls.length = 0;
  assert.deepEqual((await format(version)).failures, []);
  assert.deepEqual(formatCalls, ["lookup", "lookup", "audit"]);
}
const moved = await run({ "a/package-lock.json": held, "b/package-lock.json": row(scoped, "2.0.0", "node_modules/top-moss/") },
  (...args) => { record(...args); return clean(); });
assert.deepEqual(moved, { failures: [], evidence: [] });
assert.deepEqual(auditCalls, []);

const result = await run({ "a/package-lock.json": { ...row(scoped, "1.0.0"), ...row(plain, "1.0.0"),
  ...row(scoped, "3.0.0", "node_modules/top-moss/") }, ...one }, (url, options) => {
  const payload = record(url, options);
  return payload[scoped][0] === "1.0.0" ? answer({ [plain]: [malicious], [scoped]: [advisory] }) : clean();
});
assert.deepEqual(auditCalls, [{ [scoped]: ["1.0.0"], [plain]: ["1.0.0"] }, { [scoped]: ["3.0.0"] }]);
assert.deepEqual(result.evidence, [
  { name: scoped, version: "1.0.0", advisories: [{ id: 100001, malicious: false }] },
  { name: plain, version: "1.0.0", advisories: [{ id: 100002, malicious: true }] },
  { name: scoped, version: "3.0.0", advisories: [] },
]);
assert.equal(result.failures.length, 2);
assert.match(result.failures[0], /@invented\/ridge-moss@1\.0\.0.*100001.*Mend: .*fixed version.*week/u);
assert.match(result.failures[1], /fog-moss@1\.0\.0.*malicious.*100002.*Mend: .*at once.*another package/u);
assert.doesNotMatch(result.failures.join(" "), /Invented|text>|not print/u);
assert.ok(result.failures.every(line => mended(line)));
assert.deepEqual((await run(one)).failures, []);
assert.deepEqual((await run(one)).evidence, [{ name: scoped, version: "1.0.0", advisories: [] }]);

// Only a public version confirmed by the existing registry check can reach the bulk endpoint.
for (const e of [null, { ...entry(scoped, "1.0.0"), private: true }, { ...entry(scoped, "1.0.0"), resolved: "file:package.tgz" },
  { ...entry(scoped, "1.0.0"), resolved: "https://private.invalid/file.tgz" },
  entry("alias-moss", "1.0.0"), entry(scoped, "4.0.0"), { ...entry(scoped, "1.0.0"), integrity: "other" },
  { ...entry(scoped, "1.0.0"), link: true }, { ...entry(scoped, "1.0.0"), version: "^1" }]) {
  const bad = await run({ lock: { [`node_modules/${scoped}`]: e } }, (...args) => { record(...args); return clean(); });
  assert.ok(bad.failures.length);
  assert.deepEqual(bad.evidence, []);
}
const atBoundary = await run(one, clean, async name => {
  const doc = await metadata(name);
  doc.json.time["1.0.0"] = ago(7).replace(".000Z", "Z");
  return doc;
});
assert.deepEqual(atBoundary, { failures: [], evidence: [{ name: scoped, version: "1.0.0", advisories: [] }] });
for (const time of [0, "0", [ago(8)], null, {}, "2025-02-30T09:05:00Z", "2025-02-02", "2025-02-02T00:00:00"]) {
  const bad = await run(one, (...args) => { record(...args); return clean(); }, async name => {
    const doc = await metadata(name);
    doc.json.time["1.0.0"] = time;
    return doc;
  });
  assert.equal(bad.failures.length, 1);
  assert.match(bad.failures[0], /registry gives no .*date.*Mend:/u);
  assert.deepEqual(bad.evidence, []);
}
const unknown = await run(one, (...args) => { record(...args); return clean(); }, async () => ({ status: 404 }));
assert.ok(unknown.failures.length);
assert.equal(auditCalls.length, 2);

const missing = await run(one, clean, async name => {
  const doc = await metadata(name);
  delete doc.json.versions["1.0.0"].dist.integrity;
  return doc;
});
assert.ok(missing.failures.length);
assert.deepEqual(missing.evidence, []);
for (const wrong of [{ name: plain }, { version: "2.0.0" }, { private: true }]) {
  const conflict = await run(one, clean, async name => {
    const doc = await metadata(name);
    Object.assign(doc.json.versions["1.0.0"], wrong);
    return doc;
  });
  assert.ok(conflict.failures.length);
  assert.deepEqual(conflict.evidence, []);
}
const removed = await checkLocks(["new/package-lock.json"], { read: () => JSON.stringify({ lockfileVersion: 3, packages: held }),
  base: {}, removed: indexed(held), ask: metadata, now: NOW, send: clean });
assert.deepEqual(removed, moved);
const absent = await run({ lock: row("constructor", "1.0.0") }, clean);
assert.deepEqual(absent.evidence, [{ name: "constructor", version: "1.0.0", advisories: [] }]);
const bundle = await run({ lock: { [`node_modules/${plain}`]: { version: "1.0.0", inBundle: true } } },
  () => answer({ [plain]: [{ ...advisory, title: "Malicious package in fog-moss" }] }));
assert.match(bundle.failures[0], /malicious/u);
const deprecated = await run({ lock: { [`node_modules/${plain}`]: { ...entry(plain, "1.0.0"), deprecated: "Old" } } });
assert.deepEqual(deprecated.failures, []);
assert.equal(deprecated.evidence.length, 1);

// The documented response is sparse. Missing, inconsistent or unreadable data isn't a clear result.
for (const send of [
  () => new Response(null), () => new Response("{}", { status: 503 }), () => new Response("[]"),
  () => { throw new Error("invented-private-text"); },
  () => new Response(`{"${scoped}":[],"\u0040invented/ridge-moss":[]}`),
  () => new Response('{"truncated":'), () => new Response(new Uint8Array([255])),
  () => new Response(" ".repeat(1024 * 1024) + "{}"),
  () => new Response(`{"${scoped}":null,"${scoped}":[${JSON.stringify(advisory)}]}`),
  () => answer({ [scoped]: [{ ...advisory, deep: [[[[[[1]]]]]] }] }),
  () => answer({ unexpected: [advisory] }), () => answer({ [scoped]: [] }),
  ...[null, { ...advisory, name: plain }, { ...advisory, id: 0 }, { ...advisory, id: "../invented-private-text" },
    { ...advisory, id: "<script>" }, { ...advisory, id: 2 ** 53 }, { ...advisory, cwe: "CWE-506" },
    { ...advisory, vulnerable_versions: null }].map(bad => () => answer({ [scoped]: [bad] })),
]) {
  const failed = await run(one, send);
  assert.equal(failed.failures.length, 1);
  assert.match(failed.failures[0], /audit.*unread.*Mend: .*again/u);
  assert.doesNotMatch(failed.failures[0], /invented-private-text|script>|unexpected/u);
  assert.deepEqual(failed.evidence, [{ name: scoped, version: "1.0.0", unread: true }]);
}
const sparse = await run({ lock: { ...row(scoped, "1.0.0"), ...row(plain, "1.0.0") } },
  () => answer({ [scoped]: [advisory] }));
assert.equal(sparse.failures.length, 1);
assert.deepEqual(sparse.evidence[1], { name: plain, version: "1.0.0", advisories: [] });
const mixed = await run({ lock: { ...row(scoped, "1.0.0"), ...row(plain, "1.0.0") } },
  () => answer({ [scoped]: [malicious], [plain]: [null] }));
assert.equal(mixed.failures.length, 2);
assert.match(mixed.failures[0], /malicious/u);
assert.deepEqual(mixed.evidence[1], { name: plain, version: "1.0.0", unread: true });
// A broken row must never erase other findings or their remedies for the same release.
for (const rows of [[malicious, null, advisory], [null, malicious, advisory], [malicious, advisory, null]]) {
  const partial = await run(one, () => answer({ [scoped]: rows }));
  assert.deepEqual(partial.evidence, [{ name: scoped, version: "1.0.0", unread: true,
    advisories: [{ id: 100002, malicious: true }, { id: 100001, malicious: false }] }]);
  assert.equal(partial.failures.length, 3);
  assert.match(partial.failures[0], /malicious.*100002.*Mend: .*remove it at once.*privately report/u);
  assert.match(partial.failures[1], /100001.*Mend: .*fixed version/u);
  assert.match(partial.failures[2], /unread.*Mend: .*again/u);
  assert.ok(partial.failures.every(line => mended(line)));
}
const many = Object.assign({}, ...Array.from({ length: 101 }, (_, i) => row(`new-moss-${i}`, "1.0.0")));
const split = await run({ lock: many }, (url, options) => {
  const names = Object.keys(record(url, options));
  return names.length === 100 ? clean() : new Response("{}", { status: 503 });
});
assert.deepEqual(auditCalls.slice(2).map(group => Object.keys(group).length), [100, 1]);
assert.equal(split.evidence.length, 101);
assert.equal(split.failures.length, 1);
assert.deepEqual(split.evidence[100], { name: "new-moss-100", version: "1.0.0", unread: true });
console.log("ok   npm entry audit checks only verified new versions, refuses findings and unread evidence");
