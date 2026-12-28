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
function tokens(node, body = null, mode = "header") {
  const stack = [node], parts = [];
  while (stack.length) {
    const next = stack.pop();
    if (next.id === body?.id || comment(next)) continue;
    // Local declarations can change independently of their initializer.
    if (mode === "initializer" && next !== node && ["function_item", "let_declaration", "let_condition"].includes(next.type)) continue;
    // A const block in a pattern can itself contain declarations. Do
    // not hash nested code again at each level of the enclosing pattern.
    if (mode !== "header" && next !== node && ((mode === "binding" && next.type === "block") ||
      ["match_block", "match_expression", "closure_expression"].includes(next.type))) parts.push("{}");
    else if (!next.childCount) parts.push(next.text);
    else for (const child of next.children.toReversed()) stack.push(child);
  }
  return parts;
}

// Keep a plain top-level type name where possible. Store a fixed-size key for
// qualified types, trait implementations and nested contexts. Include the
// whole header (type parameters and where clauses too), never the body.
const key = parts => "$" + createHash("sha256").update(JSON.stringify(parts)).digest("hex");
// Names pass through the walk immediately. Resolve pattern keys in
// parent order once all the competing declarations have been seen.
function pathOf(owner, resolve) {
  return typeof owner === "string" ? { name: owner, id: owner, exact: owner, edit: owner, resolve } : owner;
}
function childOf(outer, ...path) {
  if (typeof outer === "string") return key([outer, ...path]);
  return scopedChild(outer, ...path);
}
function scopedChild(outer, ...path) {
  const child = { name: key([outer.name, ...path]), id: key([outer.id, ...path]), resolve: outer.resolve, exact: "", edit: "" };
  outer.resolve.push(() => {
    child.exact = key([outer.exact, ...path]);
    child.edit = key([outer.edit, ...path]);
  });
  return child;
}
const nestedIn = (owner, name) => childOf(owner, "fn", name);

// A match on the same expression can introduce more competitors.
// Its position among statements cannot prove an arm's identity.
function matchOwner(node, outer, resolve) {
  const value = tokens(node.childForFieldName("value"), null, "binding");
  const parent = pathOf(outer, resolve);
  // Preserve the previous singleton key for the whole group.
  const match = scopedChild(scopedChild(parent, node.type, value), 0);
  match.name = parent.name;
  return match;
}

function patternOwner(node, outer, { groups, resolve }) {
  const pattern = node.childForFieldName("pattern");
  const arm = pattern.type === "match_pattern";
  const binding = tokens(arm ? pattern.firstChild : pattern, null, "binding");
  if (arm) for (const child of node.children) {
    if (child.type !== "attribute_item") continue;
    const attribute = tokens(child);
    if (["cfg", "cfg_attr"].includes(attribute[2])) binding.push(...attribute);
  }
  const parent = scopedChild(pathOf(outer, resolve), node.type, binding);
  const condition = pattern.childForFieldName("condition");
  const guard = condition ? key(tokens(condition, null, "binding")) : "";
  const selector = arm ? guard : key(tokens(node, null, "initializer"));
  if (!groups.has(parent.id)) groups.set(parent.id, []);
  const siblings = groups.get(parent.id);
  // The temporary id keeps nested groups separate. It is never saved.
  const scope = { name: parent.name, id: key([parent.id, siblings.length]), resolve, exact: "", edit: "",
    selector, occurrence: null, left: "", context: null };
  siblings.push(scope);
  resolve.push(() => {
    scope.exact = key([parent.exact, scope.occurrence]);
    // Older edit keys saw only one match. They cannot prove that the
    // other statements were unchanged, even for a single remaining arm.
    scope.edit = key([parent.edit, "siblings", scope.context]);
  });
  return scope;
}

// Count all included scopes, even empty ones. Occurrences only
// distinguish literally repeated selectors, whose multiplicity matters.
// A prefix and suffix give each arm the other selectors in linear work.
function recordPatterns(groups) {
  for (const siblings of groups.values()) {
    for (const same of Map.groupBy(siblings, a => a.selector).values()) {
      same.forEach((arm, index) => { arm.occurrence = [arm.selector, index, same.length]; });
    }
    let left = "", right = "";
    for (const arm of siblings) {
      arm.left = left;
      left = key([left, arm.selector]);
    }
    for (const arm of siblings.reverse()) {
      if (siblings.length > 1) arm.context = [arm.left, right];
      right = key([arm.selector, right]);
    }
  }
}

function ownerOf(node, outer, context) {
  const { conditions, resolve } = context;
  if (conditions.has(node)) outer = childOf(outer, conditions.get(node));
  if (node.type === "match_expression") return matchOwner(node, outer, resolve);
  if (["match_arm", "let_declaration", "parameter", "let_condition"].includes(node.type) &&
    node.childForFieldName("pattern")) return patternOwner(node, outer, context);
  if (node.type === "match_pattern") return childOf(outer, node.type);
  return declarationOwner(node, outer);
}

function declarationOwner(node, outer) {
  // Follow the grammar's named declarations, including variants, fields
  // and types whose values or array bounds can contain local functions.
  // The walk already carries a function's own name into its block.
  if (!["mod_item", "trait_item", "impl_item"].includes(node.type)) {
    if (node.type === "function_item") return outer;
    const field = node.type === "field_initializer" ? "field" : "name";
    const name = node.childForFieldName(field);
    if (name && ["identifier", "type_identifier", "field_identifier"].includes(name.type)) return childOf(outer, node.type, name.text);
    const pattern = node.childForFieldName("pattern");
    return pattern ? childOf(outer, node.type, tokens(pattern, null, "binding")) : outer;
  }
  const parts = tokens(node, node.childForFieldName("body"));
  if (!outer && parts.length === 2 && parts[0] === "impl" && parts[1].length <= 256 &&
    /^[\p{ID_Continue}#]+$/u.test(parts[1])) return parts[1];
  return childOf(outer, node.type, parts);
}

// Attributes are siblings of the item, possibly separated by comments or other
// attributes. Recognise only direct test markers, never infer a feature selection.
function childrenOf(node, { conditions }) {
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
    const context = { conditions: new WeakMap(), groups: new Map(), resolve: [] };
    const functions = walkFunctions(root, { functionBody, nameOf, branches, isControl, nestedIn,
      childrenOf: node => childrenOf(node, context),
      ownerOf: (node, owner) => ownerOf(node, owner, context),
      rowsOf: node => [node.startPosition.row, node.endPosition.row] });
    recordPatterns(context.groups);
    for (const resolve of context.resolve) resolve();
    for (const fn of functions) {
      if (typeof fn.owner === "string") continue;
      fn.scope = fn.owner.exact + "." + fn.owner.edit;
      fn.owner = fn.owner.name;
    }
    return functions;
  } finally { tree.delete(); }
}
