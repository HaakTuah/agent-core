// The blind judge's side of #692's point 13 trial (reports/2026-12-05-the-reading-trial-plan.md, "Blind in fact"):
// the letters a packet's diffs take, shuffled from a seed and keyed apart, and the judge's verdict, verdict.md, read:
// its ranking of the letters, best first, ties allowed, and for each letter its guesses of whether it was the merged
// change and whether its builder read many rules or few, with its confidence. The judge writes verdict.md, so it is
// read only where each line has its shape (VERDICT_FORM), a letter of the packet's key each, else left unread. Pure:
// Node's own modules alone.
//
//   import { LETTERS, VERDICT_FORM, judgedOf, lettersFor } from "./replay-judge.mjs";
import crypto from "node:crypto";

/** The letters a blind packet's diffs take, one for the merged change and one for each build, A built a second time
 *  among them: none of the setups' names, so no letter reads as a setup. */
export const LETTERS = ["U", "V", "W", "X", "Y", "Z"];

/** A seeded rank of `what`: the same seed and text give the same rank, so a choice made by sorting on it is repeatable. */
export const rank = (seed, what) => crypto.createHash("sha256").update(`${seed}\0${what}`).digest("hex");

// Locale collation can treat sequences such as "aa" as one letter.
function ordinal(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** The letters of a blind packet for one pull request or queue line (`id`): { letter: label }, the labels ("merged",
 *  for a replay alone, and the setups) in an order shuffled from the seed. */
export function lettersFor(seed, id, labels) {
  const order = [...labels].sort((a, b) => ordinal(rank(seed, `${id}:${a}`), rank(seed, `${id}:${b}`)) || ordinal(a, b));
  return Object.fromEntries(order.map((label, i) => [LETTERS[i], label]));
}

/** What the judge writes in verdict.md, a line each, as the packet's instructions say. */
export const VERDICT_FORM = ["Rank: <every letter, best first, a comma between, an = between letters tied> (as \"Rank: W, U = Y, V\")",
  "Guess <letter>: merged <yes or no>; rules <many or few>; confidence <0 to 10> of 10. (one for each letter)"];

// (the ranking from its first character that is no space, each letter trimmed where it is read)
const RANK = /^\s*(?:\*\*)?Rank:(?:\*\*)?[ \t]+(\S.*)$/u;
const GUESS = /^\s*(?:\*\*)?Guess ([A-Z]):(?:\*\*)? merged (yes|no); rules (many|few); confidence (10|\d) of 10\.\s*$/u;

// (the ranking's text as { letter: place }, ties sharing the better place; null where any letter of `letters` is
// missing, named twice, or is none of them)
function rankOf(text, letters) {
  const groups = text.split(",").map(g => g.split("=").map(l => l.trim()));
  const named = groups.flat();
  if (named.length !== letters.length || new Set(named).size !== named.length || !named.every(l => letters.includes(l))) return null;
  const out = {};
  let place = 1;
  for (const group of groups) { for (const l of group) out[l] = place; place += group.length; }
  return out;
}

/** The judge's verdict for the packet whose key has the letters `letters`: { rank, guesses }, `rank` { letter: place }
 *  (1 best) from the first line "Rank:", or null where it names the letters otherwise than once each; `guesses`
 *  { letter: { merged, rules, confidence } } from each letter's first line "Guess", a letter of the key alone. */
export function judgedOf(text, letters) {
  const lines = String(text).replaceAll("\r", "").split("\n"), ranked = lines.map(l => RANK.exec(l)).find(Boolean);
  const guesses = {};
  for (const m of lines.map(l => GUESS.exec(l)).filter(Boolean)) {
    if (letters.includes(m[1]) && !(m[1] in guesses)) guesses[m[1]] = { merged: m[2] === "yes", rules: m[3], confidence: Number(m[4]) };
  }
  return { rank: ranked ? rankOf(ranked[1], letters) : null, guesses };
}
