// A second check on the syntax trees of scripts/ in parse-errors-test.mjs (#2473).
// Last line: yes
// Done: Flag direct reads of the packages field outside the project lock reader and reviewed uses below.
// A computed name whose value depends on code still needs review.
function field(n) {
  if (n.type === "shorthand_property_identifier_pattern") return n.text === "packages";
  const key = { member_expression: "property", subscript_expression: "index", pair_pattern: "key" }[n.type];
  if (!key) return false;
  const node = n.childForFieldName(key);
  const value = node?.type === "computed_property_name" ? node.namedChildren.find(c => c.type !== "comment") : node;
  return /^(?:packages|["'`]packages["'`])$/u.test(value?.text);
}

// Keep the expression and the surrounding declaration, including the source of a destructure.
// Removing one use cannot authorise a different one in its place.
function use(n) {
  const pattern = n.type.endsWith("_pattern");
  if (pattern) return n.parent.parent.text;
  for (let a = n.parent; a; a = a.parent) {
    if (a.type === "function_declaration" || a.type === "variable_declarator")
      return `${a.childForFieldName("name")?.text} ${n.text}`;
  }
  return n.text;
}

// These are the kit's options, workspaces, shape maps, Cargo metadata, NuGet and the core's own installs.
const approved = {
  "cargo-metadata": ["{ packages: crates, workspace_members, workspace_root, resolve } = formatOne(raw) ?? {}"],
  "code-shape": ["to book.packages"],
  fresh: ["kind o.packages"],
  held: ["otherVersions lockPackages(readOwn(path.join(root, lockPath), { root, bound: 256 * MIB }), lockPath).packages", "{ packages, unread } = heldPackages(root, configs)"],
  install: ["{ packages: entries = {} } = parseBounded(readOwn(path.join(root, lock), { root, bound: LOCK_MAX }))"],
  "kit-files": ["FILES", "at", "at", "licences", "oneJob", "oneJob", "words", "written", "written"].map(k => `${k} o.packages`),
  lookup: ["{ packages, failures } = lockPackages(text, lockPath)"],
  nuget: ["({ failures, split, packages }, at, id, entry)", "lockedPackages read.packages", 'shippedAtBase lockPackages(textAt(c.root, c.base, lock) ?? "", lock).packages'],
  "nuget-fetch": ["readLocks read.packages"],
  packages: ["formFaults lock.packages", "formFaults lock.packages", "formFaults lock.packages", "formFaults lock?.packages", "lockFaults lock?.packages", "read JSON.parse(text()).packages"],
  "read-nothing": ["member JSON.parse(text)?.workspaces?.packages"],
  "shape-survey": ["ctx js.packages", ...["known", "localInput", "oneImport", "to"].map(k => `${k} ctx.packages`)],
  "steps-kit": ["roundTrip given.packages", "roundTrip o.packages"],
  "week-wait": ["{ packages } = json(f) ?? {}", 'JSON.parse(gitExec(["show", `${process.env.PACKAGES_BASE || "HEAD^1"}:${f}`], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] })).packages'],
  "workflow-install": ["folders", "keepInstall", "takeInstall"].map(k => `${k} install.packages`),
};

export function checkAccess() {
  const left = structuredClone(approved);
  return (file, node) => {
    if (file === "scripts/npm-lock.mjs" || !field(node)) return true;
    const key = file.slice(8, -4);
    if (!Object.hasOwn(left, key)) return false;
    const at = left[key].indexOf(use(node));
    if (at < 0) return false;
    left[key].splice(at, 1);
    return true;
  };
}

export function accessCases(parser, ok) {
  const cargo = "scripts/cargo-metadata.mjs";
  const read = "const { packages: crates, workspace_members, workspace_root, resolve } = formatOne(raw) ?? {};";
  for (const [src, allowed, file = "scripts/lookup.mjs"] of [
    ["const { packages, failures } = lockPackages(text, lockPath)", true],
    ["const { packages, failures } = lock", false],
    ['const { ["packages"]: read } = lock', false],
    ["const { [`packages`]: read } = lock", false],
    ["const read = lock?.packages", false],
    ["const read = lock['packages']", false],
    [read, true, cargo],
    [read, false],
    [read.replace("formatOne(raw)", "lock"), false, cargo],
    [`{ ${read} } { ${read} }`, false, cargo],
    ["const crates = lock.packages", false, cargo],
  ]) {
    const tree = parser.parse("javascript", src), stack = [tree.rootNode], access = checkAccess();
    let passed = true;
    while (stack.length) {
      const n = stack.pop();
      stack.push(...n.children);
      if (!access(file, n)) passed = false;
    }
    tree.delete();
    ok(passed === allowed, `only the reviewed package read passes in ${file}: ${src}`);
  }
}
