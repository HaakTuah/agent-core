// Direct reads for tasks/code-shape.md (#1852). Called on the shape reader's bounded tree, never on
// tokens or source lines. These are API names, not arbitrary objects' methods. Keep the list small:
// a request alone may only send data, and opening a file may be for writing.
// Keep the qualified names used in findings. Bare method names are ambiguous, and
// the same method on a different module need not read anything.
const MODULES = Map.groupBy([
  "fs.readFile", "fs.readFileSync", "fs.read", "fs.readSync", "fs.readv", "fs.readvSync",
  "fs.promises.readFile", "fs/promises.readFile", "ai.generateText", "ai.generateObject",
], name => name.split(".", 1)[0]);
const DISK = ["ReadAllText", "ReadAllBytes", "ReadAllLines", "ReadLines"].flatMap(n => [n, n + "Async"]);
const TERMINAL = ["Read", "ReadLine", "ReadKey"];
const field = (node, name) => node?.childForFieldName(name);
// Bound every slice independently of nesting (a chain of calls can be as long as the file).
const short = n => n && n.endIndex - n.startIndex <= 160 ? n.text : "";
const member = { javascript: "member_expression", python: "attribute", csharp: "member_access_expression" };
const call = { javascript: "call_expression", python: "call", csharp: "invocation_expression" };

// Only plain, static imports. The binding's position distinguishes it from a parameter or a
// declaration of the same name. Report the API's name even for an alias.
function jsImports(node, bind, allowed) {
  const mod = short(field(node, "source")).slice(1, -1).replace(/^node:(?=fs(?:\/|$))/u, "");
  const api = MODULES.get(mod)?.map(name => name.slice(mod.length + 1));
  if (!api || node.children.some(n => n.type === "type")) return;
  for (const part of node.namedChildren.find(n => n.type === "import_clause")?.namedChildren ?? []) {
    if (part.type === "identifier" && mod !== "ai") bind(part, mod, api);
    if (part.type === "namespace_import") bind(part.lastNamedChild, mod, api);
    if (part.type !== "named_imports") continue;
    for (const spec of part.namedChildren) {
      if (spec.type !== "import_specifier" || spec.firstChild.type === "type") continue;
      const name = field(spec, "name"), imported = short(name);
      // A named import may be a function or the receiver of a method (fs.promises).
      // Only the remaining path is used through its local binding.
      const methods = api.filter(path => path.split(".", 1)[0] === imported).map(path => path.slice(imported.length + 1));
      if (!methods.length) continue;
      allowed.add(name.id); // The exported name in "name as alias" does not rebind a local "name".
      bind(field(spec, "alias") ?? name, mod + "." + imported, methods);
    }
  }
}

function names(root, lang, allowed) {
  const apis = new Map();
  function put(local, name, methods) {
    for (const suffix of methods) {
      const tail = suffix ? "." + suffix : "";
      apis.set(local + tail, name + tail);
    }
  }
  const bind = (node, name, methods) => { if (short(node)) { allowed.add(node.id); put(short(node), name, methods); } };
  if (lang === "javascript") {
    for (const name of ["prompt", "fetch"]) put(name, name, [""]);
    for (const node of root.namedChildren) if (node.type === "import_statement") jsImports(node, bind, allowed);
  } else if (lang === "python") {
    for (const name of ["input", "open"]) put(name, name, [""]);
    for (const node of root.namedChildren) if (node.type === "import_statement") {
      if (short(node) === "import urllib.request") bind(field(node, "name").firstNamedChild, "urllib", ["request.urlopen"]);
      if (short(node) === "import sys") bind(field(node, "name").firstNamedChild, "sys", ["stdin.read", "stdin.readline", "stdin.readlines"]);
    }
  } else csharpNames(root, put, allowed);
  return apis;
}

function csharpNames(root, put, allowed) {
  put("System.IO.File", "System.IO.File", DISK);
  put("System.Console", "System.Console", TERMINAL);
  for (const node of root.namedChildren) if (node.type === "using_directive") {
    if (short(node) === "using System.IO;") put("File", "System.IO.File", DISK);
    if (short(node) === "using System;") put("Console", "System.Console", TERMINAL);
    if (!field(node, "name")) for (const id of node.descendantsOfType("identifier")) if (id.text === "System") allowed.add(id.id);
  }
}

// For a response or file handle require the read itself: (await fetch(url)).json(),
// open(path).read(), urllib.request.urlopen(url).read(). Never copy arguments into a finding.
function handle(fn, lang) {
  const target = field(fn, "object");
  if (lang === "python" && target?.type === "call" && ["read", "readline", "readlines"].includes(short(field(fn, "attribute"))))
    return field(target, "function");
  if (lang !== "javascript" || target?.type !== "parenthesized_expression") return null;
  if (!["text", "json", "arrayBuffer", "bytes", "formData", "blob"].includes(short(field(fn, "property")))) return null;
  const wait = target.firstNamedChild, request = wait?.firstNamedChild;
  return wait?.type === "await_expression" && request?.type === "call_expression" && field(request, "arguments")?.type === "arguments" ? field(request, "function") : null;
}

function direct(node, lang, apis, allowed) {
  if (lang === "javascript" && field(node, "arguments")?.type !== "arguments") return null;
  const fn = field(node, "function"), via = handle(fn, lang), target = via ?? fn;
  // Resolve the receiver of every call before looking up reads. The root of a
  // write such as sys.stdout.write is a use, never a new binding of sys.
  let root = target;
  while (root?.type === member[lang]) root = field(root, lang === "csharp" ? "expression" : "object");
  if (root?.type !== "identifier") return null;
  allowed.add(root.id);
  const api = apis.get(short(target));
  if (!api || Boolean(via) !== ["open", "urllib.request.urlopen", "fetch"].includes(api)) return null;
  return { root: root.text, api, line: root.startPosition.row + 1 };
}

// A second binding anywhere in the file may shadow the import or global. Decline that name
// altogether, even on an unrelated use we cannot distinguish from another binding.
export function inputReads(root, lang) {
  const allowed = new Set(), apis = names(root, lang, allowed), calls = [];
  if (lang === "python" && root.descendantsOfType("wildcard_import").length) return [];
  for (const node of root.descendantsOfType(call[lang])) {
    const read = direct(node, lang, apis, allowed);
    if (read) calls.push(read);
  }
  if (!calls.length) return [];
  const other = new Set();
  for (const id of root.descendantsOfType(["identifier", "shorthand_property_identifier_pattern", "type_identifier"]))
    if (!allowed.has(id.id)) other.add(short(id).replace(/^@/u, ""));
  const counts = new Map();
  for (const { root: name, api, line } of calls) if (!other.has(name)) {
    if (!counts.has(api)) counts.set(api, { count: 0, line });
    counts.get(api).count++;
  }
  return [...counts];
}
