// The line "Taken as obvious:" a pull request that takes a yes as obvious carries (roles/stand-in.md, "A yes whose
// answer is obvious is taken, not asked"; #1632). pr-description.mjs, beside this file, says what the check asks as a
// whole, runs this one and exports what it holds. It holds the line's form alone: that the answer was obvious stays
// with the design check's reading, or the code review's where there is none. Asked only where such a line stands, so no
// pull request from before it is asked.
import { own } from "./own-mend.mjs";

export const OBVIOUS = "Taken as obvious:";

// (a line that opens with the words, past blanks, a list's mark and the marks of bold or code, as a description writes it)
const LINE = /^[ \t]*(?:(?:[-*+]|\d+[.)])[ \t]+)?[*_`]*Taken as obvious:/u;
export const obviousLines = body => String(body ?? "").split(/\r\n|\r|\n/u).filter(l => LINE.test(l));

// (a comment on an issue or a pull request, where the stand-in's verdict and the case it was given are posted)
const COMMENT = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:issues|pull)\/\d+#issuecomment-\d+/u;

// Why the description's lines "Taken as obvious:" fail, or null: each links the comment that holds the verdict, and
// none stands in a pull request that changes `asked`, the files that ask the owner's yes (owner-yes.mjs's asking():
// the floor and the review guidelines), whose yes stays the owner's; `asked` null where the change could not be read.
export function obviousMend(body, asked) {
  const lines = obviousLines(body);
  if (!lines.length) return null;
  if (lines.some((l) => !COMMENT.test(l))) return own`a line "${OBVIOUS}" links no comment. Mend: link, on each such line, the comment that holds the fresh stand-in's verdict with the case as it was given (roles/stand-in.md)`;
  if (asked?.length) return own`this pull request takes a yes as obvious and changes ${asked.join(", ")}, whose yes stays the owner's (floor rule 14). Mend: take out the line "${OBVIOUS}" and ask the owner's yes, or leave those files unchanged`;
  return null;
}
