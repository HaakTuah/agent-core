// A new audit by a reader (#558, tasks/cleaning.md). Only the dose's record identifies this kind of
// report. The audits folder also holds other readings and older reports with different questions.
// Shared with dose.mjs and strength.mjs so the check reads exactly the records their writers name.
// Last line: yes
// Done: Refuse a new dose record without its dated report, unrelated changes beyond the report,
// record and configured strength baseline, and missing or off-scale scores in unambiguous answers.
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { seen, parseBounded, inProject } from "./guards.mjs";
import { CORE_ROOT, coreText, MIB, ownText } from "./own-read.mjs";
import { own } from "./own-mend.mjs";
import { rawOf } from "./nit-fix.mjs";
import { leftOut, rowToken } from "./reading.mjs";
import { configSlotCell } from "./manifest-rows.mjs";
import { slotDefinitions } from "./slots.mjs";
import { git, notLinked, tolerant } from "./shape-files.mjs";
import { SCRIPT } from "./power.mjs";

const aDay = v => typeof v === "string" && /^\d{4}-\d\d-\d\d$/u.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`));
const aCount = v => Number.isInteger(v) && v >= 0;
// The last audit a baseline records, or null where it records none the script can read.
export const auditOf = audited => (audited && aDay(audited.day) && aCount(audited.listed) && aCount(audited.read) ? audited : null);

export const ROW = "*mutation tool*";
// The row that names the mutation tool: { command } (its words), { none } (the reason given), or null where there is
// no row. The command is the row's first text in backticks.
export function toolOf(rules) {
  const token = rowToken(rules, ROW);
  if (!token?.said) return null;
  return token.said === "none" ? { none: token.reason } : { command: token.said.split(/\s+/u) };
}

// Where the baseline stands: beside the shape check's.
export const baselineOf = config => path.posix.join(path.posix.dirname(config.baseline), "strength-baseline.json");

// The source is the numbered list in the brief. Changes apply only to the next report.
function questions() {
  const brief = coreText("tasks/cleaning.md").split("questions at every audit, on this scale:")[1]?.split("\n  - ")[0];
  return [...(brief ?? "").matchAll(/^    (\d+)\. /gmu)].map(m => m[1]);
}

// A bare number in evidence (even in a numbered list) is no score. Recognise Q1: 2,
// numbered questions with a Score label and a Question | Score table. Leave other layouts
// and conflicting scores to the reviewer. Other tables include the tests' record.
const number = /^(q(?:uestion)?\s*#?)?(\d{1,3})\b/iu;
function scores(text) {
  const given = new Map();
  let column = -1, pending = null;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/[*`]/gu, "").trim();
    const cells = line.includes("|") ? line.replace(/^\||\|$/gu, "").split("|").map(s => s.trim()) : [];
    if (/^(?:#|q|question)$/iu.test(cells[0])) column = cells.findIndex(c => /^score\b/iu.test(c));
    if (cells.length && column > 0) {
      const q = number.exec(cells[0]);
      if (q) record(given, q[2], cells[column] ?? "");
      pending = null;
      continue;
    }
    column = -1;
    const body = line.replace(/^(?:#{1,6}|-)\s+/u, "");
    const q = number.exec(body);
    if (q) pending = q[2];
    if (!pending) continue;
    const tail = q ? body.slice(q[0].length).trimStart().replace(/^[.:)–—]\s*/u, "") : body;
    // Read standalone Score fields, never the word inside a label such as Previous score.
    // Q6: 2 — evidence gives a score. Q6: 2 files may give one later, after a label.
    const [first, ...labels] = tail.split(/(?:^|[.!?,;:()|–—-]|(?<=\d)\s)\s*(?:current\s+)?score\s*[:=]\s*/iu);
    if (q?.[1] && /^[-+]?\d+\s*(?:$|[.,;:–—)|/-])/u.test(first)) labels.push(first);
    for (const value of labels) record(given, pending, value);
    if (labels.length) pending = null;
  }
  return given;
}

function record(given, id, text) {
  const rating = text.replace(/^(\d)\s*\/\s*/u, "$1/");
  const score = /^([0-3])(?:\/3)?(?=$|\s|[,;:–—)|]|\.(?!\d))/u.exec(rating)?.[1] ?? "";
  given.set(id, given.has(id) && given.get(id) !== score ? null : score);
}

export function answers(text, file) {
  const visible = seen(text), ids = questions(), given = scores(visible);
  const review = { note: `${file}: review the audit answers by hand. The questions or scores could not be identified unambiguously` };
  if (!ids.length || (!given.size && visible.trim())) return review;
  const result = ids.some(id => given.get(id) === null) ? review : {};
  const missing = ids.filter(id => !given.has(id) || given.get(id) === "");
  if (missing.length) return { ...result, fail: own`FAIL: ${file} lacks a score on the scale for audit question(s) ${missing.join(", ")}. Mend: give each question a score of 0, 1, 2 or 3, for example Q1: 2, alongside its evidence` };
  return result;
}

function folder(manifest, rules) {
  const cell = manifest === null ? rowToken(rules, "*audits*")?.said : configSlotCell(manifest, "audits");
  const value = cell === "" || cell === undefined ? slotDefinitions(CORE_ROOT).get("audits").default : cell;
  const name = /`([^`]+)`/u.exec(value)?.[1] ?? value;
  if (!inProject(name)) return null;
  const dir = path.posix.join(name.replaceAll("\\", "/"), "/");
  return dir === "./" ? "" : dir;
}

// A rename also changes its old path. A link, a deletion or a mode change is neither writer's work.
function report(config, base, day, manifest, rules) {
  const dir = folder(manifest, rules), strength = toolOf(rules)?.command && baselineOf(config);
  const changes = tolerant(() => rawOf(git(["diff", "--raw", "--no-abbrev", "-z", "--no-renames", "--no-relative", "--ignore-submodules=none", "--no-ext-diff", base, "--"], { maxBuffer: 64 * MIB })));
  if (!changes || dir === null) return { fail: own`FAIL: cannot locate the new audit report. Mend: check the base is available in git and name the audits folder by a project-relative path in the manifest` };
  const others = changes.filter(({ file, before, after, status }) => {
    if (status === "M" && before === after && after.startsWith("100") && (file === path.posix.normalize(config.baseline) || file === strength)) return false;
    return !(file === strength && status === "A" && after === "100644");
  });
  if (others.length > 1) return { fail: own`FAIL: the audit changes other files. Mend: move all changes except the new report, the audit record and any whole run's strength baseline into another pull request` };
  const { file, status, after } = others[0] ?? {};
  // A script or source file by name, even in a language the shape check cannot parse, is no report.
  if (status !== "A" || after !== "100644" || !file.startsWith(dir) || !path.posix.basename(file).includes(day) || SCRIPT.test(file)) {
    return { fail: own`FAIL: the audit of ${day} has no new report under ${dir || "."}. Mend: add a report named by its day there and move any other changes to a separate pull request` };
  }
  const text = ownText(notLinked(file), { linked: false });
  if (text === null) return { fail: own`FAIL: cannot read the audit report at ${file}. Mend: make it a regular file of at most 1 MiB inside the project, reached through no link` };
  return answers(text, file);
}

export function auditRecord(config, base, baselineText, rulesHere) {
  if (!base?.baseline || base.baseline === baselineText) return {};
  const { audited, ...rest } = tolerant(() => parseBounded(baselineText)) ?? {};
  if (!auditOf(audited)) return {};
  const previous = tolerant(() => parseBounded(base.baseline));
  if (!previous) return { note: "Review the audit record by hand. The earlier baseline could not be read" };
  const { audited: last, ...before } = previous;
  if (isDeepStrictEqual(audited, last)) return {};
  const { manifest, rules } = rulesHere();
  if (manifest && leftOut(manifest).has("cleaning.md")) return {};
  if (Object.keys(audited).length !== 3 || !isDeepStrictEqual(rest, before)) return { fail: own`FAIL: ${config.baseline} changes outside the audit record. Mend: restore the base's baseline and record just the audit with dose.mjs --audited` };
  return report(config, base.name, audited.day, manifest, rules);
}
