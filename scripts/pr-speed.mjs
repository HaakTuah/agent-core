// The part of "An optimisation shows its numbers, measured first" a description check can read (#1840).
// Last line: yes
// Done: Ask a speed change for paired numbers in a comparison table. Review judges the run, gain and behaviour.
import { closes, descriptionFailures, MOST, takesIt } from "./done-when.mjs";
import { seen } from "./guards.mjs";
import { own } from "./own-mend.mjs";
import { didNotRun, load, unreached } from "./packages.mjs";
import { parts } from "./pr-line.mjs";
import { asked as kinds } from "./reading.mjs";

const RULE = "tasks/keeps-working.md: An optimisation shows its numbers, measured first";

// Use the same issues as the closing and line checks, plus an explicit assignment. A passing reference, a quote
// or an example is no assignment. An issue's label or the kind under "What to read" is what reading.mjs takes.
function issues(text) {
  const prose = text.replace(/`[^`\n]*`/gu, " ");
  const builder = /^From a builder session, on #(\d{1,9})(?!\d)/iu.exec(prose.trimStart());
  return new Set([...closes(prose), ...[...parts(prose)].map(n => `#${n}`), ...(builder ? [`#${builder[1]}`] : [])]);
}

const before = /\b(?:before|base|baseline|old|previous|original)\b/iu;
const after = /\b(?:after|head|new|candidate|updated)\b/iu;
const measured = s => /^[≈~<>≤≥+-]?\s*[−-]?(?:\d|[.,]\d)/u.test(s);
const side = s => Number(after.test(s)) - Number(before.test(s));

// Match columns in a single row, or rows in a single column. Never pair observations from different tables.
function paired(header, rows) {
  const sides = header.map(side);
  // In a table with several pairs, a second metric's After is no match for a missing value.
  const many = sides.filter(Boolean).length > 2;
  const metric = header.map(s => many ? s.toLowerCase().replace(before, "").replace(after, "").trim() : "");
  const across = new Map();
  for (const row of rows) {
    const along = new Map(), label = side(row[0]);
    for (const [i, value] of row.entries()) {
      if (!measured(value)) continue;
      const column = sides[i];
      if (column && along.get(metric[i]) === -column || label && across.get(i) === -label) return true;
      if (column) along.set(metric[i], column);
      if (label) across.set(i, label);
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
  else if (!found) fail(RULE, own`the description for speed work (${speed.join(", ")}) has no recognised table of paired numbers. Mend: show the same work before and after in a Markdown table, for example with Before and After columns. Use the fixed run where enabled, otherwise say how you measured both the same way. Give evidence of unchanged behaviour and the gain to users after noise and other costs (${at}tasks/keeps-working.md)`);
  return { keys, mends, line: found ? "ok   paired speed figures found. Review the method, unchanged behaviour, noise, costs and gain for users" : null };
}
