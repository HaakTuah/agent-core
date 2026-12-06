// Where a file's front matter stands, as every reader of it agrees, or that readers differ: one reader of the forms
// for entry-files.mjs, which reads its keys, and replay-ops.mjs, which moves nothing out of it. Pure: no import.
// The lines between the front matter's two "---": { lines }, none where the file has no front matter, or { unsure }
// where they stand cannot be told.
const ODD = /(?![\t ])[\p{C}\p{Z}\uFFFD]/u;
// (a character's code point as U+ names it)
const hex = (c) => c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
export const fenced = (text) => {
  const t = String(text),
    lines = t.split(/\r?\n/u);
  if (lines[0] !== "---") {
    if (/^\uFEFF[\p{C}\p{Z}\uFFFD]*---/u.test(t))
      return {
        unsure:
          "a byte-order mark stands before its first ---, which some readers skip and others do not",
      };
    if (/^[\p{C}\p{Z}\uFFFD]+---/u.test(t))
      return { unsure: `something stands before its first --- (U+${hex(t)})` };
    if (lines[0].startsWith("---")) return { unsure: "its first line is more than ---" };
    if (/[\0\uFFFD]/u.test(lines[0]))
      return {
        unsure:
          "its first line holds a NUL or a byte that is no UTF-8, so a reader of another encoding may read front matter where this check reads none",
        mend: "save the file as UTF-8, without a byte-order mark, and write any front matter it has plainly",
      };
    if (lines[0].includes("---"))
      return {
        unsure:
          "its first line holds --- among other text, which some readers take for the start of front matter",
      };
    if (lines[0].includes("= yaml ="))
      return {
        unsure:
          "its first line holds = yaml =, which some readers take for the start of front matter",
      };
    if (/^[\p{C}\p{Z}\uFFFD]*\+\+\+/u.test(t))
      return {
        unsure:
          "its first line, past any blank ones, starts with +++, which some readers take for the start of front matter in TOML",
      };
    if (/^[\p{C}\p{Z}\uFFFD]*[{}][ \t]*(?:\r?\n|$)/u.test(t))
      return {
        unsure:
          "its first line, past any blank ones, is { or }, which some readers take for the start of front matter in JSON",
      };
    return { lines: [] };
  }
  const end = lines.findIndex((l, i) => i > 0 && /^---[ \t]*$/u.test(l));
  if (end < 0) return { unsure: "it has no closing ---" };
  if (lines[end] !== "---") return { unsure: "its closing line is more than ---" };
  if (lines.slice(1, end).every((l) => /^[ \t]*$/u.test(l)))
    return {
      unsure:
        "it is empty, which some readers do not end at its closing --- but read on into the file's body",
    };
  // (only printable text, the plain space and the tab: readers differ on where a line breaks, and on what they trim; a
  // byte that is no UTF-8, read as U+FFFD, some refuse)
  const odd = lines.slice(0, end + 1).findIndex((l) => ODD.test(l));
  if (odd >= 0) {
    const c = hex(lines[odd].match(ODD)[0]);
    return {
      unsure: `a character among it that is no printable text, plain space or tab (U+${c}, on the file's line ${odd + 1}), which some readers break a line at, trim or refuse and others do not`,
    };
  }
  if (lines.slice(1, end).some((l) => /^(?:[ \t]*---|[ \t]*\.\.\.[ \t]*$|\.\.\.)/u.test(l)))
    return {
      unsure:
        "a line among it starts with --- or is ..., spaces before them or not, or starts with ..., which some readers take for its end",
    };
  return { lines: lines.slice(1, end) };
};
