// #1968, “No description left untrue”. Some scripts list their sibling imports in the opening comment.
// Only a complete “Node's own modules and … beside it.” list claims them all. A mention, an example,
// a list qualified by purpose or a statement about external dependencies alone makes no such claim.
import fs from "node:fs";
import path from "node:path";
import { tokens } from "../scripts/code-shape-lexer.mjs";
import { imports } from "../scripts/code-shape-readers.mjs";
import { isFile, markOf } from "../scripts/own-mend.mjs";
import { CORE_ROOT, coreText } from "../scripts/own-read.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const LIST = /(?:^|\. |; git, )Node(?:'s own modules(?: only)?)?(?:, git)?(?:,? and|,) ([\w-]+\.mjs(?:(?:,|,? and) [\w-]+\.mjs)*),? beside (?:it|this file)\.(?= |$)/gu;

function stale(text) {
  const opening = /^\/\/[^\n]*(?:\n\/\/[^\n]*)*/u.exec(text)?.[0] ?? "";
  const header = opening.replace(/^\/\//gmu, "").replace(/\s+/gu, " ").trim();
  const lists = [...header.matchAll(LIST)];
  if (!lists.length) return;
  const siblings = imports(tokens(text)).filter(i => /^\.\/[^/]+\.mjs$/u.test(i.spec));
  if (siblings.some(i => i.kind !== "import")) return; // Mixed loads and re-exports need a reader.
  const actual = new Set(siblings.map(i => i.spec.slice(2)));
  for (const [, list] of lists) {
    const named = new Set(list.split(/,? and |, /u));
    if (named.symmetricDifference(actual).size) return `header lists ${list}, imports ${[...actual].join(", ") || "none"}`;
  }
  return null;
}

const claim = "// Node's own modules, and oak.mjs and\r\n// ash.mjs beside it.\r\n";
const oak = 'import { tree as t } from "./oak.mjs";\n';
ok(stale(claim + oak + '// import "./ash.mjs";\nconst name = "ash.mjs";')?.includes("imports oak.mjs"),
  "a listed module no longer imported fails even if named in comments and strings");
ok(stale("// Node's own modules and oak.mjs beside it.\n" + oak + 'import "./elm.mjs";')?.includes("elm.mjs"),
  "a sibling import missing from the header fails");
ok(stale(claim + 'import fs from "node:fs";\nimport {\n leaf\n} from "./ash.mjs";\n' + oak) === null,
  "a wrapped list matches the direct imports in either order");
ok(stale("// Node's own modules and ash.mjs beside it for the files.\n" + oak + claim) === undefined,
  "qualified prose and comments after code claim no list");
ok(stale(claim + oak + 'await import("./ash.mjs");') === undefined, "a mixed load stays with review");
ok(stale("// Node's own modules, oak.mjs, ash.mjs and elm.mjs, beside this file.\n" + oak),
  "a comma-separated list also names all the siblings");

let staleHeader = false;
const files = fs.readdirSync(path.join(CORE_ROOT, "scripts"), { recursive: true, withFileTypes: true });
for (const entry of files) {
  if (!entry.isFile() || !entry.name.endsWith(".mjs")) continue;
  const file = path.relative(CORE_ROOT, path.join(entry.parentPath, entry.name)).split(path.sep).join("/");
  if (file.includes("/node_modules/")) continue;
  const mismatch = stale(coreText(file));
  if (mismatch) staleHeader = true;
  if (mismatch !== undefined) ok(!mismatch, `${file} lists its sibling imports`,
    `${mismatch}. Mend: correct or remove the header's list of sibling imports`);
}
done("the core scripts' header lists");
// tests-run.mjs strips the printer's mark. A printer running this test directly gives the rule itself.
if (staleHeader && (!markOf() || isFile(2))) {
  const { fired } = await import("../scripts/rule.mjs");
  console.error(fired("tests/header-imports-test.mjs", CORE_ROOT));
}
