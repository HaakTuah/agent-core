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
function tokens(node, body = null) {
  const stack = [node], parts = [];
  while (stack.length) {
    const next = stack.pop();
    if (next.id === body?.id || comment(next)) continue;
    if (!next.childCount) parts.push(next.text);
    else for (const child of next.children.toReversed()) stack.push(child);
  }
  return parts;
}

// Keep a plain top-level type name where possible. Store a fixed-size key for
// qualified types, trait implementations and nested contexts. Include the
// whole header (type parameters and where clauses too), never the body.
const key = parts => "$" + createHash("sha256").update(JSON.stringify(parts)).digest("hex");

// Summarise nested expressions once per node, from leaves to root. A
// predicate needs the whole expression, including any closure it calls.
// Its inner declarations need the enclosing headers without their own
// bodies. Keep a separate cache for each view, shared by the entire file.
function expressionBody(node) {
  if (node.type === "match_expression") return node.childForFieldName("body");
  return functionBody(node);
}

function expression(root, cache, headerOnly = false) {
  const stack = [{ node: root, children: null }];
  while (stack.length) {
    const { node, children } = stack.pop();
    if (cache.has(node.id)) continue;
    if (!node.childCount) cache.set(node.id, [node.text]);
    else if (children) cache.set(node.id, children.map(child => {
      const value = cache.get(child.id);
      return child.childCount ? key(value) : value[0];
    }));
    else {
      const body = headerOnly ? expressionBody(node) : null;
      const parts = node.children.filter(child => !comment(child) && child.type !== "function_item" && child.id !== body?.id);
      stack.push({ node, children: parts });
      for (const child of parts) stack.push({ node: child, children: null });
    }
  }
  return cache.get(root.id).slice();
}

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
function matchOwner(node, outer, { resolve, syntax }) {
  const value = expression(node.childForFieldName("value"), syntax);
  const parent = pathOf(outer, resolve);
  // Preserve the previous singleton key for the whole group.
  const match = scopedChild(scopedChild(parent, node.type, value), 0);
  match.name = parent.name;
  return match;
}

function patternOwner(node, outer, { groups, resolve, syntax, headers }) {
  const pattern = node.childForFieldName("pattern");
  const arm = pattern.type === "match_pattern";
  const binding = expression(arm ? pattern.firstChild : pattern, syntax);
  if (arm) for (const child of node.children) {
    if (child.type !== "attribute_item") continue;
    const attribute = tokens(child);
    if (["cfg", "cfg_attr"].includes(attribute[2])) binding.push(...attribute);
  }
  const parent = scopedChild(pathOf(outer, resolve), node.type, binding);
  const condition = pattern.childForFieldName("condition");
  const guard = condition ? key(expression(condition, syntax)) : "";
  const selector = arm ? guard : key(expression(node, syntax));
  if (!groups.has(parent.id)) groups.set(parent.id, []);
  const siblings = groups.get(parent.id);
  // The temporary id keeps nested groups separate. It is never saved.
  const scope = { name: parent.name, id: key([parent.id, siblings.length]), resolve, exact: "", edit: "",
    arm, selector, occurrence: null, left: "", context: null, inner: null };
  // A match or closure inside the initializer owns its body. Its own
  // path needs only the surrounding syntax and the declaration header.
  // A different declaration outside it still sees the whole expression.
  if (!arm) {
    let header;
    scope.inner = () => header ??= scopedChild(parent, "inner", key(expression(node, headers, true)));
  }
  siblings.push(scope);
  resolve.push(() => {
    scope.exact = key([parent.exact, scope.occurrence]);
    // Older edit keys saw only one match. They cannot prove that the
    // other statements were unchanged, even for a single remaining arm.
    scope.edit = key([parent.edit, "siblings", scope.context]);
  });
  return scope;
}

// A repeated guard still has an arm when its function goes. Local
// bindings are counted by declaration instead, in assignScopes.
// A prefix and suffix give each arm the other selectors in linear work.
function recordPatterns(groups) {
  for (const siblings of groups.values()) {
    for (const same of Map.groupBy(siblings, a => a.selector).values()) {
      same.forEach((scope, index) => {
        scope.occurrence = scope.arm ? [scope.selector, index, same.length] : [scope.selector, 0, 1];
      });
    }
    let left = "", right = "";
    for (const scope of siblings) {
      scope.left = left;
      left = key([left, scope.selector]);
    }
    for (const scope of siblings.reverse()) {
      if (siblings.length > 1) scope.context = [scope.left, right];
      right = key([scope.selector, right]);
    }
  }
}

function ownerOf(node, outer, context) {
  const { conditions } = context;
  if (outer.inner && ["match_expression", "closure_expression"].includes(node.type)) outer = outer.inner();
  if (conditions.has(node)) outer = childOf(outer, conditions.get(node));
  if (node.type === "match_expression") return matchOwner(node, outer, context);
  if (["match_arm", "let_declaration", "parameter", "let_condition"].includes(node.type) &&
    node.childForFieldName("pattern")) return patternOwner(node, outer, context);
  if (node.type === "closure_expression") {
    const parameters = node.childForFieldName("parameters");
    return childOf(outer, node.type, expression(parameters, context.syntax));
  }
  if (node.type === "match_pattern") return childOf(outer, node.type);
  return declarationOwner(node, outer, context.syntax);
}

function declarationOwner(node, outer, syntax) {
  // Follow the grammar's named declarations, including variants, fields
  // and types whose values or array bounds can contain local functions.
  // The walk already carries a function's own name into its block.
  if (!["mod_item", "trait_item", "impl_item"].includes(node.type)) {
    if (node.type === "function_item") return outer;
    const field = node.type === "field_initializer" ? "field" : "name";
    const name = node.childForFieldName(field);
    if (name && ["identifier", "type_identifier", "field_identifier"].includes(name.type)) return childOf(outer, node.type, name.text);
    const pattern = node.childForFieldName("pattern");
    return pattern ? childOf(outer, node.type, expression(pattern, syntax)) : outer;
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

// Only functions with the same name and exact enclosing syntax compete
// for a local slot. A binding containing no such declaration has no slot.
function assignScopes(functions) {
  const scoped = functions.filter(fn => typeof fn.owner !== "string");
  for (const same of Map.groupBy(scoped, fn => key([fn.owner.exact, fn.name])).values()) {
    for (const [i, fn] of same.entries()) {
      const slot = value => same.length === 1 ? value : key([value, i, same.length]);
      fn.scope = slot(fn.owner.exact) + "." + slot(fn.owner.edit);
      fn.owner = fn.owner.name;
    }
  }
}

export function read(parse, src) {
  const tree = parseWithin(parse, "rust", src, budgetOf(src));
  if (!tree) return null;
  try {
    const root = tree.rootNode;
    if (root.hasError) return { syntax: true };
    const context = { conditions: new WeakMap(), groups: new Map(), resolve: [], syntax: new Map(), headers: new Map() };
    const functions = walkFunctions(root, { functionBody, nameOf, branches, isControl, nestedIn,
      childrenOf: node => childrenOf(node, context),
      ownerOf: (node, owner) => ownerOf(node, owner, context),
      rowsOf: node => [node.startPosition.row, node.endPosition.row] });
    recordPatterns(context.groups);
    for (const resolve of context.resolve) resolve();
    assignScopes(functions);
    return functions;
  } finally { tree.delete(); }
}
