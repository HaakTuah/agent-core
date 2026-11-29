// Temporary: route and status of each read the owner's yes rests on. Prints no body, no token.
import { spawnSync } from "node:child_process";
const repo = process.env.GITHUB_REPOSITORY;
const call = args => { const r = spawnSync("gh", ["api", "-i", ...args], { encoding: "utf8" }); return { status: (r.stdout.match(/^HTTP\/\S+ (\d{3})/u) ?? [])[1] ?? `exit ${r.status}`, out: r.stdout }; };
const body = out => { const i = out.indexOf("\r\n\r\n"); try { return JSON.parse(i === -1 ? out.slice(out.indexOf("\n\n")) : out.slice(i + 4)); } catch { return null; } };
for (const route of [`repos/${repo}/issues/549`, `repos/${repo}/issues/549/comments?per_page=100&page=1`, `repos/${repo}/collaborators/HaakTuah/permission`, `repos/${repo}/pulls/1724/comments`]) {
  const got = call([route]), b = body(got.out);
  console.log(`diag ${route.replace(repo, "R")}: ${got.status}${route.includes("permission") ? ` role_name ${b?.role_name !== undefined} user.type ${b?.user?.type ?? "none"}` : ""}`);
}
const issue = body(call([`repos/${repo}/issues/549`]).out);
const q = `query { nodes(ids: [${JSON.stringify(String(issue?.node_id ?? ""))}]) { id ... on UserContentEditable { lastEditedAt userContentEdits(first: 100) { totalCount nodes { editor { login } } } } } }`;
const g = call(["graphql", "-f", `query=${q}`]), gb = body(g.out);
console.log(`diag graphql edits: ${g.status} node ${gb?.data?.nodes?.[0] === null ? "null" : typeof gb?.data?.nodes?.[0]} errors ${(gb?.errors ?? []).map(e => `${e.type ?? "?"}@${(e.path ?? []).join(".")}`).join(",") || "none"}`);
const q2 = `query { nodes(ids: [${JSON.stringify(String(issue?.node_id ?? ""))}]) { id ... on UserContentEditable { lastEditedAt } } }`;
const g2 = call(["graphql", "-f", `query=${q2}`]), g2b = body(g2.out);
console.log(`diag graphql lastEditedAt only: ${g2.status} node ${typeof g2b?.data?.nodes?.[0]} errors ${(g2b?.errors ?? []).map(e => `${e.type ?? "?"}@${(e.path ?? []).join(".")}`).join(",") || "none"}`);
const errs = b => (b?.errors ?? []).map(e => `${e.extensions?.code ?? e.type ?? "?"}: ${String(e.message ?? "").slice(0, 200)}`).join(" | ") || "none";
console.log(`diag graphql errors: ${errs(gb)}`);
const id = JSON.stringify(String(issue?.node_id ?? ""));
for (const [name, q3] of [["on Issue", `query { nodes(ids: [${id}]) { id ... on Issue { lastEditedAt userContentEdits(first: 100) { totalCount nodes { editor { login } } } } } }`],
  ["node on Issue", `query { node(id: ${id}) { id ... on Issue { lastEditedAt } } }`],
  ["typename", `query { nodes(ids: [${id}]) { __typename id } }`]]) {
  const r = call(["graphql", "-f", `query=${q3}`]), rb = body(r.out);
  console.log(`diag graphql ${name}: ${r.status} node ${rb?.data?.nodes?.[0] === undefined ? typeof rb?.data?.node : typeof rb.data.nodes[0]} ${rb?.data?.nodes?.[0]?.__typename ?? ""} errors ${errs(rb)}`);
}
