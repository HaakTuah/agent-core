// Advisory part of reading.mjs --changed [--issue ...] (#1852). File names show where work happened.
// Whether a thing was added, and the reason for touching another system, stay with the review.
import { parseBounded, seen } from "./guards.mjs";
import { installed } from "./packages.mjs";
import { STEPS, TEST_CONFIG_BYTES } from "./reading.mjs";
import { baseConfigOf, isObject, plainPath } from "./shape-config.mjs";
import { systemOf } from "./shape-survey.mjs";

const names = list => list.map(name => name === "none" ? '"none"' : name).join(", ") || "none";
const systemName = name => /^[a-z][a-z0-9-]*$/u.test(name);
const field = /^ {0,3}Systems:/u;

function declaration(body, systems, changed) {
  if (typeof body !== "string") return "Systems: issue unreadable.";
  if (body.length > 65536) return "Systems: issue too long to compare.";
  const lines = seen(body).split("\n").filter(line => field.test(line));
  if (!lines.length) return systems.length === 1 ? "Systems: optional for one system." : "Systems: missing. Review the intended scope with the issue.";
  if (lines.length > 1) return "Systems: multiple lines. Review the declaration.";
  const fields = lines[0].replace(field, "").split(",").flatMap(s => s.trim().split(/[ \t]+/u));
  const declared = new Set(fields.map(s => s.startsWith("`") && s.endsWith("`") ? s.slice(1, -1) : s));
  if (![...declared].every(systemName)) return "Systems: unclear. Review the declaration.";
  const known = systems.filter(name => declared.has(name));
  if (known.length !== declared.size && fields.length > lines[0].split(",").length) return "Systems: unclear. Review the declaration.";
  const extra = changed.filter(name => !declared.has(name));
  return [
    `Systems: ${names(known)}${known.length < declared.size ? " (also names unknown systems)" : ""}`,
    `Not named by Systems: ${names(extra)}`,
    ...(extra.length ? ["Review the reason under “Readings taken”."] : []),
  ].join(". ");
}

function touched(kinds, files, system) {
  const found = [];
  let conflicts = 0;
  for (const [kind, place] of Object.entries(kinds)) {
    if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(kind) || !plainPath(place)) { conflicts++; continue; }
    const prefix = place.endsWith("/") ? place : place + "/";
    const hits = files.filter(([file]) => file === place || file.startsWith(prefix));
    if (hits.some(([, owner]) => owner !== system)) conflicts++;
    if (hits.some(([, owner]) => owner === system)) found.push(`${kind} (${place})`);
  }
  return { found, conflicts };
}

function places(config, files, changed) {
  const lines = [];
  let invalid = 0, configured = 0;
  for (const [system, { kinds }] of Object.entries(config.systems)) {
    if (kinds === undefined) continue;
    if (!isObject(kinds)) { invalid++; continue; }
    configured += Object.keys(kinds).length;
    const { found, conflicts } = touched(kinds, files, system);
    invalid += conflicts;
    if (found.length) {
      // Avoid repeating a large list for every system. The complete list always heads the report.
      const others = changed.length > 12 ? `the other ${changed.length - 1} above` : names(changed.filter(name => name !== system));
      lines.push(`${system} / ${names(found)}. Other changed systems: ${others}`);
    }
  }
  if (lines.length) lines.unshift("Named places touched (review whether anything was added)");
  if (invalid) lines.push(`Unreadable or conflicting kind places: ${invalid}. Review the shape config.`);
  if (!lines.length) return configured ? "No named kind place touched." : "No kind places configured.";
  return lines.join("\n");
}

export function systemReport(text, paths, issues = []) {
  if (!paths) return "Changed systems: unknown. Git changes unavailable.";
  if (typeof text !== "string" || Buffer.byteLength(text) > TEST_CONFIG_BYTES) return "Changed systems: shape config missing or unreadable.";
  let config;
  try { config = baseConfigOf(parseBounded(text)); } catch { return "Changed systems: invalid shape config."; }
  const systems = Object.keys(config.systems);
  if (!systems.length) return "Changed systems: no systems configured.";
  if (!systems.every(systemName)) return "Changed systems: invalid system names.";
  const count = Object.values(config.systems).reduce((n, s) => n + s.paths.length + Object.keys(s.kinds ?? {}).length, 0);
  if (count * (paths.length + issues.length) > STEPS) return "Changed systems: too many paths to compare. Review by hand.";
  const roots = systems.flatMap(name => [...new Set(config.systems[name].paths)]);
  const ties = new Set(roots).size < roots.length;
  const files = paths.map(file => [file, systemOf(config, file)]);
  const owners = new Set(files.map(([, name]) => name));
  const changed = systems.filter(name => owners.has(name));
  return [
    `Changed systems: ${names(changed)}. Outside named systems: ${files.filter(([, name]) => name === null).length}.`,
    ...(!installed("ajv") ? ["Shape config schema unchecked. The core's ajv package is unavailable."] : []),
    ...(ties ? ["Shared paths in config. The shape check uses the first system for a tie. Review ownership."] : []),
    places(config, files, changed),
    ...issues.map((body, i) => (issues.length > 1 ? `Issue ${i + 1} of ${issues.length}. ` : "") + declaration(body, systems, changed)),
    ...(!issues.length && systems.length > 1 ? ["Systems: no issue supplied. Give --issue to compare."] : []),
  ].join("\n");
}
