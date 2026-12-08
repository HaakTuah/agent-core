// Tests of the rights the core's workflows ask of those who call them (#2275, #2289): the description check's jobs ask
// no right beyond what GitHub's restricted default grants (`contents: read`), since a project's caller written by hand
// before the kit wrote its grants grants that alone, its old sync moving only the pins, and GitHub starts none of a
// called workflow whose job asks more than its caller grants; and each call a template makes grants every right its
// called workflow's jobs ask. The kit's templates and the core's workflows, read as YAML. Node's own modules and the
// YAML package.
//
//   node tests/caller-grants-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseYaml } from "../scripts/parse-yaml.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

const LEVEL = { none: 0, read: 1, write: 2 };
// (a `permissions:` value as a function of a right to its level; null where none is written, the host's default, which
// no file says)
const rightsOf = p => {
  if (p === undefined || p === null) return null;
  if (p === "read-all" || p === "write-all") return () => LEVEL[p.slice(0, -4)];
  if (typeof p !== "object") return () => 0;
  return right => LEVEL[p[right]] ?? 0;
};
// (the rights GitHub grants a token by name, each of which `read-all` or `write-all` asks)
const RIGHTS = ["actions", "attestations", "checks", "contents", "deployments", "discussions", "id-token", "issues", "models", "packages", "pages", "pull-requests", "repository-projects", "security-events", "statuses"];
// (the rights a workflow's jobs ask, as { right: level }: each job's own, else the workflow's)
const asked = wf => {
  const want = {};
  for (const job of Object.values(wf.jobs ?? {})) {
    const p = job?.permissions ?? wf.permissions;
    if (p === undefined || p === null) continue;
    const named = typeof p === "string" ? Object.fromEntries(RIGHTS.map(r => [r, p.slice(0, -4)])) : p;
    for (const [right, level] of Object.entries(named)) want[right] = Math.max(want[right] ?? 0, LEVEL[level] ?? 0);
  }
  return want;
};
// (the rights asked that a grant leaves out, each "right: level"; every right where the grant is none written)
const short = (grant, want) => Object.entries(want).filter(([right, level]) => level > 0 && !(grant && grant(right) >= level))
  .map(([right, level]) => `${right}: ${Object.keys(LEVEL)[level]}`);
const read = file => parseYaml(fs.readFileSync(path.join(root, file), "utf8").replace(/\{\{[a-z]+\}\}/gu, "x"));

// the comparison itself, on each side of the case the bug was: a grant of contents alone under a job that asks issues too
ok(short(rightsOf({ contents: "read" }), { contents: 1, issues: 1 }).join() === "issues: read", "a grant of `contents: read` alone leaves out a called job's `issues: read`");
ok(short(rightsOf({ contents: "read", issues: "read" }), { contents: 1, issues: 1 }).length === 0, "a grant of both covers it");
ok(short(rightsOf({ contents: "read", issues: "write" }), { contents: 1, issues: 1 }).length === 0 && short(rightsOf("read-all"), { issues: 1 }).length === 0, "and so does a grant of more, or `read-all`");
ok(short(rightsOf({ contents: "read", issues: "read" }), { issues: 2 }).join() === "issues: write" && short(null, { contents: 1 }).join() === "contents: read", "a read where a write is asked, or no grant written, leaves it out");
ok(RIGHTS.every(r => asked({ permissions: "read-all", jobs: { a: {} } })[r] === LEVEL.read && asked({ jobs: { a: { permissions: "write-all" } } })[r] === LEVEL.write),
  "a called job's `read-all` or `write-all` asks every right at that level");

// the description check's jobs, where it runs on its own and as a step of core.yml's one job: no more than an older
// caller's default grant
const DEFAULT_GRANT = rightsOf({ contents: "read", packages: "read" });
for (const [file, job] of [[".github/workflows/core.yml", "core"], [".github/workflows/pr-description.yml", "pr-description"]]) {
  const wf = read(file), want = asked({ ...wf, jobs: { [job]: wf.jobs?.[job] } }), missing = short(DEFAULT_GRANT, want);
  ok(want.contents === LEVEL.read && missing.length === 0,
    `${file}'s job ${job}, which runs the description check, asks \`contents: read\` and nothing a caller's restricted default leaves out`, `beyond it: ${missing.join(", ")}`);
}

// each call of each template the kit writes, as GitHub starts it
const folder = "setup/template/workflows", calls = [];
for (const name of fs.readdirSync(path.join(root, folder)).filter(f => f.endsWith(".yml.tmpl"))) {
  const wf = read(path.join(folder, name));
  for (const [id, job] of Object.entries(wf.jobs ?? {})) {
    const m = /\/\.github\/workflows\/([\w.-]+\.yml)@/u.exec(String(job?.uses ?? ""));
    if (!m) continue;
    calls.push(`${name}/${id}`);
    const missing = short(rightsOf(job.permissions ?? wf.permissions), asked(read(path.join(".github/workflows", m[1]))));
    ok(missing.length === 0, `${name}'s job ${id} grants every right the core's ${m[1]} asks`, `left out: ${missing.join(", ")}`);
  }
}
ok(calls.includes("core.yml.tmpl/core") && calls.includes("pr-description.yml.tmpl/pr-description"), "the calls read include the description check's two", calls.join());

console.log(`${failed ? "FAIL" : "ok  "} ${count - failed} of ${count} assertions on the rights the kit's calls give`);
process.exitCode = failed ? 1 : 0;
