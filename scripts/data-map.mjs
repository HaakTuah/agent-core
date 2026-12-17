// #1880. The project's tool observes the product. GitHub has no check against its data map.
// Last line: yes
// Done: refuse missing or mismatched evidence and any reported name absent from its own category.
// For mapped personal data, compare the project's observations before and after deletion.
// node core/scripts/data-map.mjs <report.json> <fresh-run-id> (setup/reference-checks.md)
import { fenced } from "./front-fence.mjs";
import { firstLink, inProject, parseBounded } from "./guards.mjs";
import { duplicateKeys } from "./json-keys.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { readOwn } from "./own-read.mjs";

const map = "docs/users-data.md", kinds = ["addresses", "keys", "files"];
const record = value => value && typeof value === "object" && !Array.isArray(value);
const name = s => typeof s === "string" && /^[\w.-][\w.:/-]{0,255}$/u.test(s) && inProject(s) && !s.split("/").includes("..");
const need = s => typeof s === "string" && s.length <= 512 && s.trim() && !/[\p{C}<>]/u.test(s);
const declarations = group => record(group) && Object.entries(group).every(([id, why]) => name(id) && need(why));
const observations = group => Array.isArray(group) && group.every(name);

function read(text, source, valid, fields, optional) {
  try {
    const data = parseBounded(text);
    if (record(data) && !duplicateKeys(text).length && kinds.every(k => valid(data[k])) &&
        Object.keys(data).length === fields + Number(Object.hasOwn(data, optional))) return data;
  } catch { /* No part of either input belongs in the log. */ }
  throw new Error(own`FAIL: missing or invalid ${source}. Mend: give addresses, keys and files once each, as name-to-need objects in JSON between --- lines at the start of docs/users-data.md and lists of names alongside run and complete in the JSON report. Use safe names or roles as in core/setup/reference-checks.md.`);
}

// Check both snapshots against the map. A missing read is never evidence of absence.
function deletionCount(kept = {}, deletion, run) {
  if (!declarations(kept)) {
    throw new Error(own`FAIL: invalid kept in docs/users-data.md. Mend: map each kind of personal data the product keeps to its need using safe names as in core/setup/data-deletion.md.`);
  }
  const ids = Object.keys(kept);
  if (!ids.length && deletion === undefined) return 0;
  if (!ids.length || !record(deletion) || Object.keys(deletion).length !== 3 || deletion.run !== run) {
    throw new Error(own`FAIL: missing or mismatched deletion evidence in the observation report. Mend: test deletion on synthetic data. Include deletion with run, before and after as in core/setup/data-deletion.md. Use this run's ID. Omit deletion only with no kept kinds.`);
  }
  const matches = (snapshot, expected) => record(snapshot) && Object.keys(snapshot).length === ids.length &&
    ids.every(id => Object.hasOwn(snapshot, id) && snapshot[id] === expected);
  if (!matches(deletion.before, true)) {
    throw new Error(own`FAIL: deletion.before does not show all kept data present. Mend: seed the synthetic person's data, read storage and report true for each kind in kept, with no extra keys. Rerun the whole test.`);
  }
  if (!matches(deletion.after, false)) {
    throw new Error(own`FAIL: deletion.after does not show all kept data gone. Mend: delete through the product, read storage again and fix any retained data. Rerun the whole test. Expect false for each kind in kept, with no extra keys.`);
  }
  return ids.length;
}

export function compareData(mapText, reportText, run) {
  const declared = read(fenced(mapText).lines?.join("\n"), map, declarations, kinds.length, "kept");
  const observed = read(reportText, "observation report", observations, kinds.length + 2, "deletion");
  if (typeof run !== "string" || observed.complete !== true || observed.run !== run || !/^[\w-]{1,128}$/u.test(run)) {
    throw new Error(own`FAIL: incomplete or mismatched data map run. Mend: rerun the project's tool with a fresh ID of 1 to 128 letters, digits, underscores or hyphens. Write that run and complete=true only after a full capture, then pass the same ID to the check.`);
  }
  // Even an unexpected address, key or filename can identify someone. Show only where to look.
  const missing = [];
  let count = 0;
  for (const kind of kinds) {
    observed[kind].forEach((id, i) => {
      if (Object.hasOwn(declared[kind], id)) return;
      count++;
      if (missing.length < 10) missing.push(`${kind}[${i}]`);
    });
  }
  if (missing.length) throw new Error(own`FAIL: observations absent from docs/users-data.md at zero-based report positions ${missing.join(", ")} (${count} total). Mend: remove each unnecessary call or write, or document the needed name and reason in its map category, using roles for private hosts. Rerun the capture and check.`);
  const deleted = deletionCount(declared.kept, observed.deletion, run);
  return [...kinds.map(k => `${k}=${observed[k].length}`), `deletion=${deleted}`].join(", ");
}

function text(file, source) {
  try {
    if (!firstLink(file)) return new TextDecoder("utf-8", { fatal: true }).decode(readOwn(file, { bytes: true, linked: false, single: true }));
  } catch { /* Never echo paths from the command line. */ }
  throw new Error(own`FAIL: missing or unreadable ${source}. Mend: supply a regular UTF-8 file inside the project, up to 1 MiB, with no links.`);
}

export function dataMap(args) {
  const [file, run] = args;
  if (args.length !== 2 || !inProject(file) || file.length > 256 || file.split(/[\\/]/u).includes("..")) {
    throw new Error(own`FAIL: expected a report and a fresh run ID. Mend: run node core/scripts/data-map.mjs <report.json> <run-id> with a relative project path up to 256 characters without parent segments.`);
  }
  return compareData(text(map, map), text(file, "observation report"), run);
}

if (guard(import.meta.url)) console.log(`Reported in this run alone (${dataMap(process.argv.slice(2))}).`);
