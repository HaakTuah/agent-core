// Choice 030 and #487 count a function from its declaration, and a closure only
// with a block body. Count syntax, including conditional alternatives, never expansions.
import { createHash } from "node:crypto";
import { inParser, unreachedFor } from "./parser.mjs";
import { LARGEST, budgetOf, parseWithin, walkFunctions } from "./tree-walk.mjs";

export function rustFunctions(src) {
  if (unreachedFor("rust")) return { functions: [], skipped: true };
  if (typeof src !== "string") return { functions: null, failure: "Rust source unavailable as a regular UTF-8 project file under the size limit" };
  // Rust treats CRLF as LF. Even an all-CRLF file cannot shrink by
  // more than half. Never send the grammar more than its usual limit.
  if (src.length > 2 * LARGEST.rust || src.includes("\0")) return { functions: null };
  src = src.replaceAll("\r\n", "\n");
  if (src.length > LARGEST.rust) return { functions: null };
  try {
    const result = inParser(import.meta.url, { grammar: "rust", reader: "read" }, src);
    return result?.syntax ? { functions: null, syntax: true } : { functions: result, source: src };
  } catch (e) {
    if (e?.kind === "read") return { functions: null };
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

const comment = node => node.type === "line_comment" || node.type === "block_comment";

// Compare syntax tokens without comments or layout. Stop before the body,
// which can change independently of its owner.
function tokens(node, body = null, binding = false) {
  const stack = [node], parts = [];
  while (stack.length) {
    const next = stack.pop();
    if (next.id === body?.id || comment(next)) continue;
    // A const block in a pattern can itself contain declarations. Do
    // not hash nested code again at each level of the enclosing pattern.
    if (binding && next.type === "block") parts.push("{}");
    else if (!next.childCount) parts.push(next.text);
    else for (const child of next.children.toReversed()) stack.push(child);
  }
  return parts;
}

// Keep a plain top-level type name where possible. Store a fixed-size key for
// qualified types, trait implementations and nested contexts. Include the
// whole header (type parameters and where clauses too), never the body.
const key = parts => "$" + createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const nestedIn = (owner, name) => key([owner, "fn", name]);
function ownerOf(node, outer, conditions) {
  if (conditions.has(node)) outer = key([outer, conditions.get(node)]);
  // Follow the grammar's named declarations, including variants, fields
  // and types whose values or array bounds can contain local functions.
  // The walk already carries a function's own name into its block.
  if (!["mod_item", "trait_item", "impl_item"].includes(node.type)) {
    if (node.type === "function_item") return outer;
    const field = node.type === "field_initializer" ? "field" : "name";
    const name = node.childForFieldName(field);
    if (name && ["identifier", "type_identifier", "field_identifier"].includes(name.type)) return key([outer, node.type, name.text]);
    // A match_pattern wraps the pattern and an optional guard. Take
    // the pattern alone, including anonymous tokens such as _.
    const pattern = node.childForFieldName("pattern");
    const binding = pattern?.type === "match_pattern" ? pattern.firstChild : pattern;
    return binding ? key([outer, node.type, tokens(binding, null, true)]) : outer;
  }
  const parts = tokens(node, node.childForFieldName("body"));
  if (!outer && parts.length === 2 && parts[0] === "impl" && parts[1].length <= 256 &&
    /^[\p{ID_Continue}#]+$/u.test(parts[1])) return parts[1];
  return key([outer, node.type, parts]);
}

// Attributes are siblings of the item, possibly separated by comments or other
// attributes. Recognise only direct test markers, never infer a feature selection.
function childrenOf(node, conditions) {
  const children = node.children;
  if (!["source_file", "declaration_list", "block", "enum_variant_list", "field_declaration_list"].includes(node.type)) return children;
  let test = false, cfg = [];
  return children.filter(c => {
    if (c.type === "attribute_item") {
      const parts = tokens(c);
      test ||= ["# [ test ]", "# [ cfg ( test ) ]"].includes(parts.join(" "));
      if (["cfg", "cfg_attr"].includes(parts[2])) cfg.push(parts);
      return false;
    }
    if (comment(c)) return false;
    const include = !test;
    if (cfg.length) conditions.set(c, cfg);
    cfg = [];
    test = false;
    return include;
  });
}

export function read(parse, src) {
  const tree = parseWithin(parse, "rust", src, budgetOf(src));
  if (!tree) return null;
  try {
    const root = tree.rootNode;
    if (root.hasError) return { syntax: true };
    const conditions = new WeakMap();
    return walkFunctions(root, { functionBody, nameOf, branches, isControl, nestedIn,
      childrenOf: node => childrenOf(node, conditions),
      ownerOf: (node, owner) => ownerOf(node, owner, conditions),
      rowsOf: node => [node.startPosition.row, node.endPosition.row] });
  } finally { tree.delete(); }
}
