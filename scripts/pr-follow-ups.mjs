// "Bugs don't wait" (#1992). Only the two agreed phrases. Reviewers judge the issue's relevance.
// Last line: yes
// Done: name each affected part that reports a follow-up without an issue.
import { ITEM } from "./done-when.mjs";
import { isPart } from "./milestones.mjs";
import { own } from "./own-mend.mjs";
import { linesOf } from "./pr-head.mjs";
import { HEADING } from "./pr-number.mjs";

const report = /\b(?:(?<!\b(?:nothing|not) )left for a follow-up|not filed)\b/iu;
const singleQuote = /(?<!\w)'[^']*'(?!\w)|‘[^‘’]*’/gu;
const number = /(?<![\w./&#-]|\]\()(?:[\w-]+\/[\w.-]+)?#[1-9]\d{0,8}(?![\w-])/u;
const link = /(?:^|[\s[(<])https:\/\/github\.com\/[\w-]+\/[\w.-]+\/issues\/[1-9]\d{0,8}(?![\w-])/iu;
const namesIssue = text => number.test(text) || link.test(text) || [...text.matchAll(ITEM)].some(m => m[0].startsWith("inbox/"));

// As in pr-number, a part ends at the next heading. Keep repeated parts separate.
// Mark omitted spans so that words on either side of an example never become a phrase.
export function followUpMends(body) {
  const parts = [];
  let current, previous = 0;
  for (const { at, prose, text } of linesOf(body, () => false)) {
    if (current && at > previous + 1) current.lines.push("|"); // linesOf skips quoted lines.
    previous = at;
    const heading = HEADING.exec(prose);
    if (heading) {
      const name = ["Readings taken", "Left"].find(part => isPart(heading[1], part));
      current = name ? { name, lines: [] } : null;
      if (current) parts.push(current);
    } else if (current) current.lines.push(!prose.trim() || /^(?: {4}| *\t)/u.test(prose) ? "|" : text);
  }
  const missing = new Set();
  for (const { name, lines } of parts) {
    const text = lines.join(" ").replace(singleQuote, "|").replace(/[*_]/gu, "").replace(/\s+/gu, " ");
    if (report.test(text) && !namesIssue(text)) missing.add(name);
  }
  return [...missing].map(name => own`the description reports a follow-up under "${name}" without an issue. Mend: file the bug and name its issue under "${name}"`);
}
