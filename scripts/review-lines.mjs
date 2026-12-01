// What a posted review declares on lines of its own (tasks/reviews.md, "What a posted review declares"; #299): its
// blocking points, its other points and its score, each a number or null (not read). Split from review-comments.mjs,
// beside this file, which reads the rest of a comment, so that review-stands.mjs, which that file imports, reads a
// review's blocking count with no cycle between them; and where its report starts (reportOf). It reads, labels.json
// beside this file among what it reads; it writes nothing. Node's own modules.
import { parseBounded, seen } from "./guards.mjs";
import { coreText } from "./own-read.mjs";

// A comment's text as its lines, each carriage return taken out (the web editor ends a line with one before the line feed).
export const lines = body => String(body ?? "").replaceAll("\r", "").split("\n");

// An opening line of the list (roles/shared/inbox.md, "Labels and openers say who wrote what"): one of `names`, with
// the task (", on #241") where there is one, then a colon; labels.mjs reads the list's whole with it.
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
export const openerOf = names => new RegExp(`^(?:${names.map(esc).join("|")})(?:, on #\\d+)?:`, "u");
// (the openers of labels.json but those that name a posted review, which open the report itself)
const PASSED = openerOf(parseBounded(coreText("scripts/labels.json")).openers.filter(o => !["Security review", "Code review", "Design check"].includes(o)));
// A posted review's text from its report's first line on (#2025): where the comment's first line that is not blank is
// one opener of the list, past it and the blank lines round it, so that a review that keeps the labels rule counts;
// else the text as it is, so that a report line after anything else (prose, a quote, a second opener) is none.
export function reportOf(body) {
  const all = lines(body);
  let at = all.findIndex(l => l.trim());
  if (at < 0 || !PASSED.test(all[at].trim())) return all.join("\n");
  do at++; while (at < all.length && !all[at].trim());
  return all.slice(at).join("\n");
}

// The one count that the lines of a posted review matching `count` (its number) or `none` (zero) declare, or null where
// none declares it or they disagree.
function declared(body, count, none) {
  const said = new Set();
  for (const raw of lines(seen(body))) { // (as the reader sees it: no line in an HTML comment or a fenced block of code)
    const line = raw.replaceAll("**", "").trim();
    const n = count.exec(line);
    if (n) said.add(Number(n[1]));
    else if (none.test(line)) said.add(0);
  }
  return said.size === 1 ? [...said][0] : null;
}

// The blocking points, and the other points, a posted review declares, each a number or null (not read).
export const blockingOf = body => declared(body, /^Blocking findings: (\d{1,6})\.(?:\s|$)/u, /^(?:No blocking findings?|No findings?|Nothing blocks|Blocking: none)\.(?:\s|$)/iu);
export const otherOf = body => declared(body, /^Other findings: (\d{1,6})\.(?:\s|$)/u, /^(?:No other findings?|No findings?)\.(?:\s|$)/iu);
// The score a posted review declares, on a line "Score: N of 10." of its own, N a whole number from 1 to 10
// (roles/shared/review-guidelines.md, "Every reviewer"; #710), or null (not read).
export const scoreOf = body => declared(body, /^Score: (10|[1-9]) of 10\.(?:\s|$)/u, /(?!)/u);
