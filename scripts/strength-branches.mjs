// The core's extra faults on changed JavaScript lines (#1968). The same grammar, bounds and worker as the shape
// check: a string, comment or regular expression is never read as code. Each fault changes just one node. The trial
// runs the same tests again in a working copy (strength-cases.mjs). Node's own modules and the core's parser.
import { inParser } from "./parser.mjs";
import { budgetOf, LARGEST, parseWithin } from "./tree-walk.mjs";

// A missing result means this file was not measured. A parser line has to mean the same as git's (#2425).
export function branches(text, changed, test) {
  if (typeof text !== "string" || text.length > LARGEST.javascript || /\r(?!\n)|[\u2028\u2029]/u.test(text)) return null;
  return inParser(import.meta.url, "read", text, changed, test);
}

const TRIP = "(() => { throw new Error(); })()";
const and = node => node.type === "binary_expression" && node.childForFieldName("operator")?.type === "&&";

// Stop in one arm alone, including where it holds nothing Stryker would change. For && drop one requirement at
// a time. Dropping all at once, or substituting ||, can fail on a case that never distinguishes a particular term.
function codeAt(node, put) {
  if (and(node)) {
    for (const field of ["left", "right"]) {
      const term = node.childForFieldName(field);
      // Separate the first term from a keyword in e.g. return!a&&b. Parentheses can
      // continue a previous statement as a call where a semicolon was omitted.
      if (!and(term) && term.type !== "true") put(term, "&& term", field === "left" ? " true" : "true");
    }
  }
  if (node.type !== "if_statement" && node.type !== "ternary_expression") return;
  for (const field of ["consequence", "alternative"]) {
    const arm = node.childForFieldName(field);
    if (!arm) continue;
    const part = arm.type === "else_clause" ? arm.namedChildren.find(c => c.type !== "comment") : arm;
    if (part) put(part, "branch", node.type === "if_statement" ? "{ throw new Error(); }" : TRIP);
  }
}

// The core's ok(condition, message), and Node's assert and assert.ok. A false condition must matter. On every()
// in the condition, replacing the predicate also catches an assertion that passes on an empty list. A missing
// condition or literal true has nothing to test: name it directly, without adding to the mutation counts.
function testAt(node, inside, put) {
  if (node.type !== "call_expression") return inside;
  const fn = node.childForFieldName("function");
  const first = node.childForFieldName("arguments")?.namedChildren.find(c => c.type !== "comment");
  if (first && inside && fn.type === "member_expression" && fn.childForFieldName("property")?.text === "every") {
    put(first, "every assertion", "() => false");
  }
  if (fn.endIndex - fn.startIndex > 9 || !["ok", "assert", "assert.ok"].includes(fn.text)) return inside;
  if (!first || first.type === "true") put(node, "empty assertion", null);
  else put(first, "assertion", "false");
  return first?.endIndex ?? inside;
}

// The parser thread returns only offsets and names. Walk with a stack, so nesting cannot exhaust the call stack.
// A fault must lie wholly within changed lines (as in stryker-choice.mjs), even on a multiline expression.
export function read(parse, text, changed, test) {
  const tree = parseWithin(parse, "javascript", text, budgetOf(text));
  if (!tree) return null;
  try {
    if (tree.rootNode.hasError) return null;
    const faults = [], runs = [0], stack = [[tree.rootNode, 0]];
    for (let line = 1; line <= tree.rootNode.endPosition.row + 1; line++) runs.push(changed.has(line) ? runs[line - 1] + 1 : 0);
    const put = (node, kind, replacement) => {
      const line = node.startPosition.row + 1, end = node.endPosition.row + 1;
      if (runs[end] >= end - line + 1) faults.push({ at: node.startIndex, length: node.endIndex - node.startIndex, line, column: node.startPosition.column + 1, kind, replacement });
    };
    while (stack.length) {
      const [node, inside] = stack.pop();
      if (!test) codeAt(node, put);
      const next = test ? testAt(node, node.startIndex < inside ? inside : 0, put) : 0;
      for (const child of node.namedChildren.reverse()) stack.push([child, next]);
    }
    return faults;
  } finally { tree.delete(); }
}
