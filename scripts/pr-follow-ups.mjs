// "Bugs don't wait" (#1992). Only the two agreed phrases. Reviewers judge the issue's relevance.
// Last line: yes
// Done: name each affected part that reports a follow-up without an issue.
import { ITEM } from "./done-when.mjs";
import { isPart } from "./milestones.mjs";
import { own } from "./own-mend.mjs";
import { DOUBLE_QUOTE, linesOf } from "./pr-head.mjs";
import { HEADING } from "./pr-number.mjs";

// Bind a denial to the phrase it qualifies. "No" takes one word, so an earlier
// negative clause cannot excuse a separate report in the same paragraph.
const report = /\b(?:not filed|(?<!\b(?:not|(?:nothing|no \p{L}+)(?: (?:is|are|was|were|has been|have been|had been))?) )left for a follow-up)\b/iu;
const singleQuote = /(?<!\w)'[^']*'(?!\w)|‘[^‘’]*’/gu;
const number = /(?<![\w./&#-]|\]\()(?:[\w-]+\/[\w.-]+)?#[1-9]\d{0,8}(?![\w-])/u;
const link = /(?:^|[\s[(<])https:\/\/github\.com\/[\w-]+\/[\w.-]+\/issues\/[1-9]\d{0,8}(?![\w-])/iu;
function namesIssue(text) {
  if (number.test(text) || link.test(text)) return true;
  // A sentence can end just after an inbox filename. Keep internal dots for the queue matcher.
  const words = text.replace(/\.md\.(?=\s|$)/gu, ".md");
  return [...words.matchAll(ITEM)].some(m => m[0].startsWith("inbox/"));
}

// Only soft wraps share a quotation. A blank, skipped block quote, code or new list item breaks it.
function paragraphs(lines) {
  const groups = [];
  let paragraph, previous = -1;
  for (const { at, prose, text, item } of lines) {
    if (!prose || !text.trim()) continue;
    if (at !== previous + 1 || item) { paragraph = []; groups.push(paragraph); }
    paragraph.push(text);
    previous = at;
  }
  return groups.map(group => group.join(" ").replace(DOUBLE_QUOTE, "|").replace(singleQuote, "|")).join(" | ");
}

// As in pr-number, a part ends at the next heading. Keep repeated parts separate.
// Mark omitted spans so that words on either side of an example never become a phrase.
export function followUpMends(body) {
  const parts = [];
  let current;
  for (const line of linesOf(body, null, { wrapped: true })) {
    const heading = HEADING.exec(line.prose);
    if (heading) {
      const name = ["Readings taken", "Left"].find(part => isPart(heading[1], part));
      current = name ? { name, lines: [] } : null;
      if (current) parts.push(current);
    } else if (current) current.lines.push(line);
  }
  const missing = new Set();
  for (const { name, lines } of parts) {
    const text = paragraphs(lines).replace(/[*_]/gu, "").replace(/\s+/gu, " ");
    if (report.test(text) && !namesIssue(text)) missing.add(name);
  }
  return [...missing].map(name => own`the description reports a follow-up under "${name}" without an issue. Mend: file the bug and name its issue under "${name}"`);
}
