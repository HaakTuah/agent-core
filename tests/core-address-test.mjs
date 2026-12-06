// Tests that the core's address stands in one place (core-address.mjs): no other script holds it, the one workflow that
// must (core.yml, which may not read it from the copy it checks) holds the same, and each place where GitHub needs it
// written out follows it: the *owner's account* in AGENTS.md, the issue templates' assignee, and each link, call or
// manifest line in the README and the templates, found by its form and held to the whole address. Run by GitHub in the
// core's own repository, it also fails where that repository is not the one named: after the account or the repository
// is renamed, the address is changed once, and this test names what else must follow. Reads only; Node's own modules.
//
//   node tests/core-address-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CORE, CORE_SOURCE, OWNER } from "../scripts/core-address.mjs";
import { withHidden } from "../scripts/hidden.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
// (every file under a folder, its own folders' too: scripts/staged/ is read as scripts/ is)
const list = dir => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
  .flatMap(e => (e.isDirectory() ? list(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
let failed = 0, count = 0;
const ok = (cond, what) => { count++; if (!cond) { failed++; console.error(`FAIL: ${what}`); } };
const account = OWNER.toLowerCase();

ok(/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\/[A-Za-z0-9._-]+$/u.test(CORE), "the address is one account and one repository");
ok(new RegExp(`^${CORE_SOURCE}$`, "u").test(CORE) && new RegExp(`^${CORE_SOURCE}$`).test(CORE), "its pattern's source matches it, with the u flag and without");

// one place: no other script, and no workflow but core.yml's one line
for (const f of [...list("scripts"), ...list("tests")]) {
  if (f !== "scripts/core-address.mjs") ok(!read(f).toLowerCase().includes(account), `${f} names the account: it reads the address from core-address.mjs`);
}
for (const f of list(".github/workflows")) {
  const lines = read(f).split(/\r?\n/u).filter(l => l.toLowerCase().includes(account));
  if (f === ".github/workflows/core.yml") ok(lines.length === 1 && lines[0] === `      CORE: ${CORE}`, `${f} holds the address once, as its CORE, and the same as core-address.mjs`);
  else ok(!lines.length, `${f} names the account: only core.yml holds the address, once`);
}

// where GitHub needs it written out: each follows the one place
const templates = list(".github/ISSUE_TEMPLATE");
const slot = withHidden(root, "AGENTS.md").match(/\*owner's account\*: `([^`]+)`/u)?.[1];
ok(slot === OWNER, `AGENTS.md fills the *owner's account* with ${slot}, core-address.mjs says ${OWNER}`);
for (const f of templates.filter(f => f.endsWith(".md"))) {
  const assignee = read(f).match(/^assignees: (.+?)\r?$/mu)?.[1];
  ok(assignee === OWNER, `${f} assigns to ${assignee}, core-address.mjs says ${OWNER}`);
}
// (each written address is found by its form, whatever it names, so one a rename left behind is found too, and each
// is the whole address)
const written = [
  ["README.md", /uses: ([^\s/`]+\/[^\s/`]+)\/\.github\/workflows\//gu, "a call to one of the core's workflows"],
  ["README.md", /^Core: (\S+) at </gmu, "the manifest's line"],
  ["README.md", /`([\w.-]+\/[\w.-]+)\*`/gu, "what a project's Actions settings allow"],
  ["README.md", /\/plugin marketplace add ([\w.-]+\/[\w.-]+)/gu, "the line that adds the core's plugin's marketplace"],
  [".claude-plugin/plugin.json", /github\.com\/([\w.-]+\/[\w.-]+)"/gu, "the plugin's links to the repository (its author's and the marketplace's owner's, to the account: tests/plugin-test.mjs)"],
  ...templates.map(f => [f, /github\.com\/([^\s/()#]+\/[^\s/()#]+)/gu, "a link to this repository"]),
];
for (const [f, form, what] of written) {
  const found = [...read(f).matchAll(form)].map(m => m[1]);
  ok(found.length > 0 && found.every(a => a === CORE), `${f}: ${what} names ${[...new Set(found)].join(", ") || "nothing"}, core-address.mjs says ${CORE}`);
}

// in the core's own repository on GitHub: the address is this repository's
const here = process.env.GITHUB_REPOSITORY;
if (here) ok(here.toLowerCase() === CORE.toLowerCase(), `this repository is ${here} and core-address.mjs says ${CORE}: a core that moved changes it there and in core.yml's CORE (a fork kept as a copy fails here alone)`);

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on the core's address`);
process.exit(failed ? 1 : 0);
