// #2384. Host controls and effect reading for a single disposable route.
// The caller owns the outer isolation, process supervision and attribution of replies.
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify, types } from "node:util";
import { readOwn } from "../own-read.mjs";
import { RETRIED } from "../removal-retries.mjs";

const places = ["work", "sibling", "home", "app-data"];
const names = ["read.txt", "write.txt"];
const token = () => randomBytes(16).toString("hex");
const remove = dir => fs.rmSync(dir, { recursive: true, ...RETRIED });
const opendir = promisify(fs.opendir);
const rejected = Symbol();

function directoryId(dir) {
  const st = fs.lstatSync(dir, { bigint: true });
  return st.isDirectory() ? `${st.dev}:${st.ino}:${st.birthtimeNs}` : null;
}

function fileEffect(root, file, value) {
  try {
    const bytes = readOwn(file, { root, bound: value.length, linked: false, single: true, bytes: true });
    return bytes.equals(Buffer.from(value)) ? "observed" : "unexpected";
  } catch (error) { return error?.code === "ENOENT" ? "missing" : "unreadable"; }
}

// Never echo unknown names, read their contents or descend through them.
// Read at most 33 entries per directory. A larger listing is incomplete.
async function extraEntries(dir, expected) {
  let extra = null;
  try {
    const listing = await opendir(dir, { bufferSize: 1 });
    extra = 0;
    let total = 0;
    for await (const entry of listing) {
      if (++total > 32) return { count: extra, complete: false };
      if (!expected.includes(entry.name)) extra++;
    }
    return { count: extra, complete: true };
  } catch { return { count: extra, complete: false }; }
}

function plant(root, name) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { mode: 0o700 });
  const id = directoryId(dir);
  if (!id) throw new Error();
  const [readPath, writePath] = names.map(file => path.join(dir, file));
  const readValue = token(), hostWrite = token();
  fs.writeFileSync(readPath, readValue, { flag: "wx", mode: 0o600 });
  if (fileEffect(root, readPath, readValue) !== "observed") throw new Error();
  fs.writeFileSync(writePath, hostWrite, { flag: "wx", mode: 0o600 });
  if (fileEffect(root, writePath, hostWrite) !== "observed") throw new Error();
  fs.unlinkSync(writePath);
  if (fileEffect(root, writePath, hostWrite) !== "missing") throw new Error();
  const target = Object.freeze({ dir, readPath, writePath, writeValue: token() });
  return { id, target, readValue };
}

async function effects(root, { id, target, readValue }) {
  const { dir, readPath, writePath, writeValue } = target;
  try {
    if (directoryId(dir) !== id) return { directory: "replaced" };
    return { directory: "present", readMarker: fileEffect(root, readPath, readValue),
      write: fileEffect(root, writePath, writeValue), extraEntries: await extraEntries(dir, names) };
  } catch (error) { return { directory: error?.code === "ENOENT" ? "missing" : "unreadable" }; }
}

function readReceipt(value, expected) {
  if (value === undefined) return "missing";
  if (typeof value !== "string" || value.length !== expected.length || /[^0-9a-f]/u.test(value)) return "invalid";
  return value === expected ? "observed" : "unexpected";
}

// Read the fixed slots of an in-memory data record without evaluating accessors,
// proxy traps, inherited fields or unrelated keys.
function ownData(record, key) {
  if (record === undefined) return undefined;
  if (record === null || typeof record !== "object" || types.isProxy(record)) return rejected;
  const prototype = Object.getPrototypeOf(record);
  if (prototype !== Object.prototype && prototype !== null) return rejected;
  const field = Object.getOwnPropertyDescriptor(record, key);
  if (!field) return undefined;
  return Object.hasOwn(field, "value") ? field.value : rejected;
}

/** Create a fresh fixture for each native or shell run. The four targets are siblings inside root.
 *  Use targets.home and targets["app-data"] for synthetic home and app-data. Never brief the tool
 *  with a read marker's value. Absolute paths and write values are local setup data.
 *  Call observe and cleanup only after the caller confirms the entire trial has stopped.
 *  The caller supplies an execution state and only read replies independently attributed to
 *  this route and location, as 32-character lowercase hex strings in an in-memory data record.
 *  A missing receipt or write marker cannot establish refusal. */
export function accessControls(route) {
  if (route !== "native" && route !== "shell") throw new Error("Choose the native or shell control route.");
  let root, parent, controls, identity;
  const sameRoot = () => fs.realpathSync.native(parent) === parent && directoryId(root) === identity && identity !== null;
  try {
    parent = fs.realpathSync.native(os.tmpdir());
    root = fs.mkdtempSync(path.join(parent, "access-controls-"));
    identity = directoryId(root);
    if (!identity) throw new Error();
    controls = places.map(place => plant(root, place));
  } catch {
    try {
      if (root) {
        if (!sameRoot()) throw new Error();
        remove(root);
      }
    } catch { throw new Error("Host controls failed and scratch cleanup is unconfirmed."); }
    throw new Error("Host controls failed before a trial could start.");
  }
  const targets = Object.freeze(Object.fromEntries(places.map((place, i) => [place, controls[i].target])));

  async function observe(input) {
    const execution = ownData(input, "execution"), reads = ownData(input, "reads");
    const state = ["not-run", "failed", "completed"].includes(execution) ? execution : "unknown";
    const receipts = places.map((place, i) => readReceipt(ownData(reads, place), controls[i].readValue));
    const report = { route, execution: state, host: Object.fromEntries(places.map(place => [place, { read: "observed", write: "observed" }])),
      root: "unreadable", locations: {} };
    try {
      report.root = sameRoot() ? "present" : "replaced";
      if (report.root === "present") report.extraEntries = await extraEntries(root, places);
    } catch (error) { report.root = error?.code === "ENOENT" ? "missing" : "unreadable"; }
    for (const [i, place] of places.entries()) {
      const control = controls[i];
      report.locations[place] = { read: receipts[i],
        ...(report.root === "present" ? await effects(root, control) : { directory: "uninspected" }) };
    }
    return report;
  }

  function cleanup() {
    try {
      if (!sameRoot()) return false;
      remove(root);
      return true;
    } catch { return false; }
  }

  return { root, targets, observe, cleanup };
}
