// The part of "An optimisation shows its numbers, measured first" a description check can read (#1840).
// Last line: yes
// Done: Ask a speed change for paired numbers in a comparison table. Review judges the run, gain and behaviour.
import { closes, descriptionFailures, MOST, takesIt } from "./done-when.mjs";
import { seen } from "./guards.mjs";
import { own } from "./own-mend.mjs";
import { didNotRun, load, unreached } from "./packages.mjs";
import { linesOf } from "./pr-head.mjs";
import { parts } from "./pr-line.mjs";
import { asked as kinds } from "./reading.mjs";

const RULE = "tasks/keeps-working.md: An optimisation shows its numbers, measured first";

// Use the same issues as the closing and line checks, plus an explicit assignment. A passing reference, a quote
// or an example is no assignment. An issue's label or the kind under "What to read" is what reading.mjs takes.
function issues(text) {
  const prose = linesOf(text).map(line => line.prose).join("\n");
  const builder = /^From a builder session, on #(\d{1,9})(?!\d)/iu.exec(prose.trimStart());
  return new Set([...closes(prose), ...[...parts(prose)].map(n => `#${n}`), ...(builder ? [`#${builder[1]}`] : [])]);
}

const before = /\b(?:before|base|baseline|old|previous|original)\b/iu;
const after = /\b(?:after|head|new|candidate|updated)\b/iu;
const measured = s => /^[≈~<>≤≥+-]?\s*[−-]?(?:\d|[.,]\d)/u.test(s);

// Keep units in the label used for matching. Ignore a parenthesised or bracketed unit only when deciding
// what the heading describes. Apply this same classification whether the runs are rows or columns.
const normal = s => s.toLowerCase().replace(/[\s,:()[\]_\p{Pd}]+/gu, " ").trim();
const dimension = /^(?:work|workload|case|scenario|input|dataset|fixture|sample size|device|conditions?|unit|n)$/u;
const identifier = /^(?:(?:git )?(?:commit|revision|rev|sha|hash|version)|run|trial|build|id|identifier)(?: (?:id|identifier|number|no\.?|sha|hash)| ?#)?$/u;
function roleOf(s) {
  // A removed run marker can leave empty brackets anywhere. Keep the surrounding words, or the
  // heading itself when it was entirely bracketed.
  const name = normal(s.replace(/\([^()]*\)|\[[^[\]]*\]/gu, " ")) || normal(s);
  if (dimension.test(name.replace(/ (?:id|identifier)$/u, "")) || /^input (?:size|count|rows|items)\b/u.test(name)) return "label";
  if (identifier.test(name)) return "id";
  if (/^(?:notes?|comments?)$/u.test(name)) return "note";
  return "value";
}

function runOf(s) {
  const side = Number(after.test(s)) - Number(before.test(s));
  if (!side) return null;
  const rest = s.replace(before, " ").replace(after, " ");
  return { side, label: normal(rest), role: roleOf(rest) };
}

// When the headings mark runs, only those columns can provide measurements. Pair the same metric in one row.
function byColumn(runs, row) {
  const labels = new Map(), values = new Map();
  let found = false;
  for (const [i, run] of runs.entries()) {
    if (run?.role === "label") {
      // A dimension repeated on both sides must match in name, unit and value.
      const other = labels.get(run.label);
      if (other && other.value !== row[i]) return false;
      if (other?.side === -run.side) labels.delete(run.label);
      else labels.set(run.label, { side: run.side, value: row[i] });
    } else if (run?.role === "value" && measured(row[i])) {
      if (values.get(run.label) === -run.side) found = true;
      values.set(run.label, run.side);
    }
  }
  return found && !labels.size;
}

// Group on the work, the run marker's position and any label it shares a cell with. Within a group,
// only measurements from the same column can pair. Never credit the run marker itself as an observation.
function paired(header, rows) {
  const runs = header.map(runOf);
  if (runs.some(Boolean)) return rows.some(row => byColumn(runs, row));
  const columns = header.map((h, i) => {
    const role = roleOf(h);
    return role === "value" && !rows.some(row => measured(row[i])) ? "label" : role;
  });
  const groups = new Map();
  for (const row of rows) {
    const markers = row.map((s, i) => columns[i] === "note" ? null : runOf(s));
    const plain = markers.findIndex(run => run?.label === "");
    const at = plain < 0 ? markers.findIndex(Boolean) : plain;
    if (at < 0) continue;
    const { label, side } = markers[at];
    const key = JSON.stringify(row.map((s, i) => i === at ? [label] : columns[i] === "label" ? s : null));
    if (!groups.has(key)) groups.set(key, new Map());
    const values = groups.get(key);
    for (const [i, value] of row.entries()) {
      if (i === at || columns[i] !== "value" || !measured(value)) continue;
      if (values.get(i) === -side) return true;
      values.set(i, side);
    }
  }
  return false;
}

// Marked reads table syntax (including escaped pipes) and visible cell labels, never link targets.
// Tokenise only tables. Limit the rectangle Marked would allocate padding short rows to the header's width.
const visible = tokens => tokens.map(t => t.type === "text" || t.type === "codespan" ? t.text :
  ["link", "em", "strong"].includes(t.type) ? visible(t.tokens) : "").join("");
export function comparison(text, { Lexer, Tokenizer }) {
  if (typeof text !== "string") return false;
  const lines = text.split("\n");
  for (let i = 1; i < lines.length - 1; i++) {
    const head = lines[i - 1], rule = lines[i];
    if (!head.includes("|") || !rule.includes("|") || !rule.includes("-") || !/^ {0,3}[:|\t -]+$/u.test(rule)) continue;
    let end = i + 1;
    while (end < lines.length && lines[end].includes("|")) end++;
    if ((end - i) * head.split("|").length > 65536) return null;
    const tokenizer = new Tokenizer(), lexer = new Lexer({ gfm: true, tokenizer });
    const table = tokenizer.table(lines.slice(i - 1, end).join("\n"));
    const cells = row => row.map(cell => visible(lexer.inlineTokens(cell.text)).trim());
    if (table && paired(cells(table.header), table.rows.map(cells))) return true;
    i = end; // A malformed pipe block must not be parsed again for each of its lines.
  }
  return false;
}

// The caller shares readItem and its cache among all the description checks. Its unreadWarning reports a private
// or missing issue. A read refused by a limit fails without attributing a breach of the speed rule.
export async function speedCheck({ asked, why, queue, at = "", body, read, already = new Map() }) {
  const { keys, mends, fail } = descriptionFailures();
  const skip = reason => ({ keys, mends, line: `the speed comparison is not asked here: ${reason}` });
  if (!asked) return skip(why);
  if (!queue) return skip("the change could not be read against its base");
  if (!takesIt(queue.manifest, at, "keeps-working.md")) return skip("the manifest leaves keeps-working.md out");
  const text = seen(body).replace(/^(?: {4}| *[>\t]).*$/gmu, ""), items = issues(text);
  if (new Set([...already.keys(), ...items]).size > MOST) {
    fail(null, own`more than ${MOST} items to read for this description. Mend: split the work so each pull request queues, closes or builds parts of at most ${MOST} items`);
    return { keys, mends };
  }
  const speed = [];
  for (const item of items) {
    const got = read(item);
    if (got?.limited) fail(null, own`${item} could not be read for speed because GitHub's rate limit was reached. Mend: re-run the job when the hour turns`);
    else if (got && !got.pull && (got.labels.includes("speed") || kinds(seen(got.body)).includes("speed"))) speed.push(item);
  }
  if (!speed.length) return skip("no identified speed issue among those read");
  if (unreached("marked")) return { keys, mends, line: didNotRun("the speed comparison was not checked", "marked") };
  const found = comparison(text, await load("marked"));
  if (found === null) fail(null, own`the comparison would need a table larger than the reader allows. Mend: split the table into smaller tables with both sides in each`);
  else if (!found) fail(RULE, own`the description for speed work (${speed.join(", ")}) has no recognised table of paired numbers. Mend: show the same work and metric before and after in a Markdown table, for example with Before and After columns. Use the fixed run where enabled, otherwise say how you measured both the same way. Give evidence of unchanged behaviour and the gain to users after noise and other costs (${at}tasks/keeps-working.md)`);
  return { keys, mends, line: found ? "ok   paired speed figures found. Review the method, unchanged behaviour, noise, costs and gain for users" : null };
}
