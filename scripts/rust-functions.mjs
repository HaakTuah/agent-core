// Choice 030 and #487 count a function from its declaration, and a closure only
// with a block body. Count syntax, including conditional alternatives, never expansions.
import { inParser, unreachedFor } from "./parser.mjs";
import { LARGEST, budgetOf, parseWithin, walkFunctions } from "./tree-walk.mjs";

export function rustFunctions(src) {
  if (unreachedFor("rust")) return { functions: [], skipped: true };
  if (typeof src !== "string") return { functions: [], skipped: true, failure: "Rust source unavailable as a regular UTF-8 project file under the size limit" };
  if (src.length > LARGEST.rust || src.includes("\0")) return { functions: null };
  try {
    return { functions: inParser(import.meta.url, { grammar: "rust", reader: "read" }, src) };
  } catch (e) {
    if (e?.kind === "read" || e?.kind === "lost") return { functions: null };
    if (e?.kind === "load") return { functions: [], skipped: true, failure: "The installed parser could not load the Rust grammar" };
    throw e;
  }
}

function functionBody(node) {
  if (node.type !== "function_item" && node.type !== "closure_expression") return null;
  const body = node.childForFieldName("body");
  return body?.type === "block" ? body : null;
}

function nameOf(node, parent) {
  const name = node.childForFieldName("name") ?? parent.childForFieldName("pattern");
  return name?.type === "identifier" ? name.text : "(anonymous)";
}

const control = new Set(["if_expression", "for_expression", "while_expression", "loop_expression"]);
function branches(node) {
  if (node.type === "match_arm" || control.has(node.type)) return 1;
  if (node.type === "match_pattern") return Number(Boolean(node.childForFieldName("condition")));
  if (node.type === "binary_expression") return Number(["&&", "||"].includes(node.childForFieldName("operator")?.type));
  if (node.type === "let_chain") return node.children.filter(c => c.type === "&&").length;
  return 0;
}

// A match opens one control block. Sibling arms and an else-if chain do not stack.
const isControl = (node, parent) => node.type === "match_block" ||
  (node.type === "block" && (control.has(parent.type) || parent.type === "else_clause"));

// Attributes are siblings of the item, possibly separated by comments or other
// attributes. Recognise only direct test markers, never infer a feature selection.
function childrenOf(node) {
  const children = node.children;
  if (!["source_file", "declaration_list", "block"].includes(node.type)) return children;
  let test = false;
  return children.filter(c => {
    if (c.type === "attribute_item") {
      test ||= ["#[test]", "#[cfg(test)]"].includes(c.text.replace(/\s/gu, ""));
      return false;
    }
    if (c.type === "line_comment" || c.type === "block_comment") return false;
    const include = !test;
    test = false;
    return include;
  });
}

export function read(parse, src) {
  const tree = parseWithin(parse, "rust", src, budgetOf(src));
  if (!tree) return null;
  try {
    const root = tree.rootNode;
    if (root.hasError) return null;
    return walkFunctions(root, { functionBody, nameOf, branches, isControl, childrenOf,
      rowsOf: node => [node.startPosition.row, node.endPosition.row] });
  } finally { tree.delete(); }
}
