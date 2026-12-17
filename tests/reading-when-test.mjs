// Tests of how a file says when it is read (reading.mjs): the opening paragraph, and the kinds, paths, tools, roles and
// files a module's or a role's file names there. Split from one file by the part of the script each case tests (#852).
// Node's own modules only.
//
//   node tests/reading-when-test.mjs
import { START, opening, readsOf, whenOf } from "../scripts/reading.mjs";
import { eq } from "../scripts/reading-scratch.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();

// how a file says when it is read
const w = text => whenOf(`# A title\n\n${text}\n\nMore, with the kind \`later\`.\n`);
const trigger = "Read for the kinds `test`,\r\n`workflow` and `audit`; the path `tests/`.";
const point = "- **A point.** Run at its start for the kind `later` and the path `other/`.";
const adjacent = `# T\r\n\r\n${trigger}\r\n${point}`;
ok(opening(adjacent) === trigger.replace("\r\n", " "), "#1908: the opening ends at a point that follows without a blank line");
ok(eq(whenOf(adjacent), { start: false, kinds: ["test", "workflow", "audit"], paths: ["tests/"], tools: [], others: [], roles: [], core: false }),
  "#1908: only the opening supplies triggers, including a list wrapped across lines");
ok(opening("# T\n\n\nRead when a\nthing is done.\n\nNext.") === "Read when a thing is done." && opening("Read at once.\nMore.") === "Read at once. More." && opening("# T\n") === "", "the opening paragraph is the first after the title, its lines joined");
ok(eq(w("Read when a screen changes (core archive 1): the kinds `screen` and `polish`. A screen is `x`."), { start: false, kinds: ["screen", "polish"], paths: [], tools: [], others: [], roles: [], core: false }), "kinds are read after \"the kinds\", joined by commas, and, or; nothing after the paragraph, and no other word in backticks");
ok(eq(w("Read when an update is taken: the kind `update`; the paths `.github/dependabot.yml`, `.node-version` or\n`package*lock.json`.").paths, [".github/dependabot.yml", ".node-version", "package*lock.json"]) && eq(w("Read for the path `a/`.").paths, ["a/"]), "paths after \"the paths\" or \"the path\", over a line's end too");
ok(eq(w("Read by the tool `claude` at the start of every task."), { start: true, kinds: [], paths: [], tools: ["claude"], others: [], roles: [], core: false }) && eq(w("Read at its start by a session of every tool but `claude` and `codex`.").others, ["claude", "codex"]) && w("Read at its start by x.").start,
  "a tool, every tool but some, and \"at the start\" or \"at its start\"");
ok(w("Read in the core by whoever builds a release: the kind `trial`.").core && !w("Read by whoever reads the core's text: the kind `trial`.").core && !w("Read when a task is in the core: the kind `trial`.").core
  && !w("Read in the core and in every project by whoever builds a release: the kind `trial`.").core,
  "a file read in the core alone opens \"Read in the core\", and one that names the core later in its opening is not (#692, point 2)");
ok(eq(w("Read at its start by the role `stand-in`: a fresh session.").roles, ["stand-in"]) && w("What every reviewer judges by, read whole.") === null && whenOf("") === null && whenOf(null) === null, "a role's file names its role; a paragraph that does not begin \"Read\" says nothing");

// the files a role's file names
const role = `# The x\n\nRead at its start by the role \`x\`.\n\n**${START}** \`tasks/a.md\`, \`roles/builder.md\` and\n\`tasks/b.md\`; with its brief, and \`tasks/not.md\`.\n\n**Hands over, gets back:**\n- y: \`tasks/z.md\`.\n`;
ok(eq(readsOf(role, START), ["tasks/a.md", "roles/builder.md", "tasks/b.md"]) && eq(readsOf(role.replace("; with", ". With"), START), ["tasks/a.md", "roles/builder.md", "tasks/b.md"]) && readsOf("# T\n\nText.\n", START) === null && eq(readsOf(`**${START}** its brief alone.\n`, START), []),
  "a role's line names its files up to the first stop or semicolon, over a line's end; with no such line, none");

done("the reading script's reading of when a file is read");
