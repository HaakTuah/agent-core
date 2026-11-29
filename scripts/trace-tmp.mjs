// Temporary: shows the description check's reads in the host's run (route kind, status, counts only). Removed before ready.
import { spawnSync } from "node:child_process";
import { textsOf } from "./owner-yes.mjs";
import { statedWhole } from "./meaning-kept.mjs";
const kind = r => r === "graphql" ? "graphql" : r.replace(/^repos\/[^/]+\/[^/]+\//, "").replace(/collaborators\/[^/]+\//, "collaborators/:login/").replace(/[0-9a-f]{40}/g, "SHA").replace(/\d+/g, "N");
const gh = (route, query) => {
  const r = spawnSync("gh", query === undefined ? ["api", route] : ["api", "graphql", "-f", `query=${query}`], { encoding: "utf8", maxBuffer: 1 << 24 });
  let j = null; try { j = JSON.parse(r.stdout); } catch {}
  const http = (r.stderr.match(/HTTP (\d{3})/) ?? [])[1] ?? "-";
  const types = Array.isArray(j?.errors) ? [...new Set(j.errors.map(e => `${e.type ?? "?"}`))].join(",") : "-";
  console.log(`trace ${kind(route)} exit=${r.status} http=${http} errors=${types}`);
  return r.status === 0 ? j : null;
};
const t = textsOf("HaakTuah/agent-core", [1723], gh);
console.log(`trace textsOf read=${t.read} counted=${t.texts.length} refused=${JSON.stringify(t.refused)}`);
const w = process.argv[2];
const s = statedWhole({ cwd: w, repo: "HaakTuah/agent-core", number: "1723", asked: ["roles/shared/review-guidelines.md"], gh });
console.log(`trace statedWhole paths=${JSON.stringify(s.paths)} refused=${JSON.stringify(s.refused)}`);
