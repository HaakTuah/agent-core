// Temporary: traces the description check's reads in the host's run (route kind, status, error types only). Removed before ready.
import { spawnSync } from "node:child_process";
import { countedOf } from "./owner-yes.mjs";
const kind = r => r === "graphql" ? "graphql" : r.replace(/^repos\/[^/]+\/[^/]+\//, "").replace(/collaborators\/[^/]+\//, "collaborators/:login/").replace(/\d+/g, "N").replace(/[0-9a-f]{40}/g, "SHA");
const gh = (route, query) => {
  const r = spawnSync("gh", query === undefined ? ["api", route] : ["api", "graphql", "-f", `query=${query}`], { encoding: "utf8", maxBuffer: 1 << 24 });
  let j = null; try { j = JSON.parse(r.stdout); } catch {}
  const http = (r.stderr.match(/HTTP (\d{3})/) ?? [])[1] ?? "-";
  const types = Array.isArray(j?.errors) ? [...new Set(j.errors.map(e => `${e.type ?? "?"}`))].join(",") : "-";
  const nodes = Array.isArray(j?.data?.nodes) ? ` nodes=${j.data.nodes.length} null=${j.data.nodes.filter(n => n === null).length} noEdits=${j.data.nodes.filter(n => n && !("lastEditedAt" in n)).length}` : "";
  const extra = route.includes("/permission") && j ? ` role=${j.role_name ?? "-"} type=${j.user?.type ?? "-"}` : "";
  console.log(`trace ${kind(route)} exit=${r.status} http=${http} errors=${types}${nodes}${extra}`);
  return r.status === 0 ? j : null;
};
const got = countedOf("HaakTuah/agent-core", [1723], gh);
console.log(`trace countedOf read=${got.read} counted=${got.notes.length}`);
console.log(`trace tree`); gh("repos/HaakTuah/agent-core/git/trees/c8f6876a3f10a0f9e8f3a703f7142619953b74f7?recursive=1");
