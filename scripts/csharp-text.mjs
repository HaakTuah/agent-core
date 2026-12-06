// The text the parser reads of a file of C# (csharp-tree.mjs, which reads the tree that text gives): where the lines of
// the preprocessor are, which the reader blanks so that the parser reads both sides of an #if as code, and the word
// `extension` where the grammar misreads it as C# 14's keyword.
// Kept apart from the reading of the tree, so that whoever changes how functions or usings are read skips them.

// The text with the word `extension` written `@extension`, the same name to C#: wherever the grammar read it as an
// identifier; as the keyword of C# 14's extension blocks (`extension<T>(T x) where T : U { members }`) where it heads no
// block read with no error and no parameter list follows it; and as that keyword inside the body of a type named
// `extension`, where `extension(...) { }` is its constructor (Codex's finding on #605). The text as it stands where no
// type is so named and the grammar read the file whole. A member whose type is named `extension` (`extension e;`) loses
// the file, the grammar taking it for a block it cannot make, and the next such member, after its recovery, for an
// identifier: all are written so at once. A keyword before a parameter list stays as it is, so that a block with an
// error in it loses its file, never read as a constructor (#1753's reviews). The leaves come in the text's order, so
// the bodies are passed by once each.
export function asIdentifiers(text, root) {
  const own = outermost(typesNamedExtension(text, root));
  if (!own.length && !(root.hasError && /\bextension\b/u.test(text))) return text;
  // (where the keyword of each block with no error stands, its attributes before it: the blocks found in one walk, no
  // leaf climbing to its parent)
  const blocks = new Set(
    root
      .descendantsOfType("extension_declaration")
      .filter((block) => !block.hasError)
      .map((block) => block.children.find((child) => child.type === "extension")?.startIndex),
  );
  let out = "",
    from = 0,
    at = 0;
  for (const node of leaves(root)) {
    if (node.type !== "extension" && !(node.type === "identifier" && node.text === "extension"))
      continue;
    while (at < own.length && own[at][1] <= node.startIndex) at++;
    if (
      (at < own.length && node.startIndex > own[at][0]) ||
      node.type !== "extension" ||
      !(blocks.has(node.startIndex) || parametersAfter(text, node.endIndex))
    ) {
      out += `${text.slice(from, node.startIndex)}@`;
      from = node.startIndex;
    }
  }
  return out + text.slice(from);
}

// Whether a parameter list opens in the text at `from`, past white space and comments: a ( there, or after type
// arguments that close within ARGUMENTS characters (so that a text of many that never close is read in time linear in
// its length), a < or > in a comment among them counting for none (#1763, point 3). Read in the text, since the
// grammar's recovery may leave a word it passed over out of the tree. (No line of the preprocessor is passed here: the
// reader blanked them all before (csharp-tree.mjs).)
const ARGUMENTS = 2000;
function parametersAfter(text, from) {
  const end = Math.min(text.length, from + ARGUMENTS);
  let k = past(text, from, end),
    depth = 0;
  if (text[k] === "<") {
    for (
      ;
      k < end && (depth += text[k] === "<" ? 1 : text[k] === ">" ? -1 : 0) > 0;
      k = past(text, k + 1, end)
    );
    if (depth > 0) return false;
    k = past(text, k + 1, end);
  }
  return k < end && text[k] === "(";
}
// Where the text from `k` holds something other than white space and comments; `end` where nothing does before it.
function past(text, k, end) {
  for (;;) {
    while (k < end && /\s/u.test(text[k])) k++;
    if (k >= end) return end;
    if (text.startsWith("//", k)) for (k += 2; k < end && text[k] !== "\n"; k++);
    else if (text.startsWith("/*", k)) {
      for (k += 2; k < end && !text.startsWith("*/", k); k++);
      k += 2;
    } else return k;
  }
}

// Spans [start, end) as a word strictly inside one of them reads them, in the text's order and none inside another: a
// body inside another adds nothing, and two that touch are kept apart, since where one ends and the next begins is in
// neither.
function outermost(spans) {
  const out = [];
  for (const [start, end] of spans.sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && start < last[1]) last[1] = Math.max(last[1], end);
    else out.push([start, end]);
  }
  return out;
}

// The bodies of the types the file names `extension` ([start, end) in the text), found only where its text declares
// one.
const TYPES = new Set([
  "class_declaration",
  "struct_declaration",
  "record_declaration",
  "record_struct_declaration",
]);
function typesNamedExtension(text, root) {
  if (!/\b(?:class|struct|record)\s+@?extension\b/u.test(text)) return [];
  const out = [],
    stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (
      TYPES.has(node.type) &&
      node.childForFieldName("name")?.text.replace(/^@/u, "") === "extension"
    ) {
      const body = node.childForFieldName("body");
      if (body) out.push([body.startIndex, body.endIndex]);
    }
    for (const c of node.children) stack.push(c);
  }
  return out;
}

// The leaves of the tree under `root` in the order the text holds them, comments passed over: walked once with a
// stack of its own, so that no chain of nodes, however long or deep, is climbed again for each leaf.
export function leaves(root) {
  const out = [],
    stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (node.type === "comment") continue;
    const children = node.children;
    if (!children.length) {
      out.push(node);
      continue;
    }
    for (let k = children.length - 1; k >= 0; k--) stack.push(children[k]);
  }
  return out;
}

// ---- the preprocessor's lines ----

// What a # on a line of its own may lie inside and be no directive: a string's text, a character, or a comment.
const TEXTS = new Set([
  "string_literal",
  "verbatim_string_literal",
  "raw_string_literal",
  "interpolated_string_expression",
  "character_literal",
  "comment",
]);
// The lines (from 0) of the preprocessor: those whose first sign, after white space alone, is a # that lies in no
// string or comment of the tree read as it stands. The strings and comments are found in one walk, and each # is looked
// up among them, so the work grows with the file, never with its lines times its depth.
export function preprocessor(src, root) {
  const found = new Set(),
    texts = textSpans(root);
  let line = 0;
  for (let at = 0; at <= src.length; line++) {
    const end = src.indexOf("\n", at),
      stop = end < 0 ? src.length : end;
    let k = at;
    while (
      k < stop &&
      (src[k] === " " ||
        src[k] === "\t" ||
        src[k] === "\r" ||
        src[k] === "\f" ||
        src[k] === "\v" ||
        src[k] === "\uFEFF")
    )
      k++;
    if (src[k] === "#" && !within(texts, k)) found.add(line);
    if (end < 0) break;
    at = end + 1;
  }
  return found;
}
// The outermost strings and comments of the tree, by where each starts and ends, in order: none holds another. The
// walk goes by the tree's cursor, which makes no node of each it passes.
function textSpans(root) {
  const spans = [],
    c = root.walk();
  try {
    for (;;) {
      if (TEXTS.has(c.nodeType)) spans.push([c.startIndex, c.endIndex]);
      else if (c.gotoFirstChild()) continue;
      while (!c.gotoNextSibling()) if (!c.gotoParent()) return spans;
    }
  } finally {
    c.delete();
  }
}
// Whether `at` lies inside one of `spans`, found by halving.
function within(spans, at) {
  let lo = 0,
    hi = spans.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1,
      [start, end] = spans[mid];
    if (at < start) hi = mid - 1;
    else if (at >= end) lo = mid + 1;
    else return true;
  }
  return false;
}
