// #3510: the installed report must distinguish commit age from unmeasured work and changed waits.
import fs from "node:fs";
import path from "node:path";
import { loadedBy, root, scratchRepositories, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { tmp, run } = scratchRepositories("stalled-report-");
const dir = path.join(tmp, "core/scripts");
fs.mkdirSync(dir, { recursive: true });
for (const file of [...loadedBy("stalled.mjs", { staticOnly: true }), "labels.json"])
  fs.copyFileSync(path.join(root, "scripts", file), path.join(dir, file));
fs.writeFileSync(path.join(tmp, "states.json"), '{"5":"working"}');

// Supply both the projected gh output (including raw commit lines) and ordinary JSON item reads.
fs.writeFileSync(path.join(tmp, "host.mjs"), `
  import child from "node:child_process";
  import fs from "node:fs";
  import { syncBuiltinESMExports } from "node:module";
  import { mock } from "node:test";
  mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 5, 3, 13) });
  child.execFileSync = (_, [, route]) => {
    if (route.includes("/pulls?")) return fs.readFileSync("pulls", "utf8");
    if (!route.startsWith("repos/o/r/commits/")) return "";
    const sha = route.split("/").at(-1);
    if (["1", "2"].includes(sha[0])) throw new Error("read an outside or unknown source");
    const date = { 4: "invalid", 6: "2026-06-03T12:00:00Z" }[sha[0]] ?? "2026-06-01T00:00:00Z";
    return date + "\\t0\\t\\t" + sha + "\\nNext: verify";
  };
  child.spawnSync = (_, [, route]) => {
    const number = Number(route.split("/").at(-1));
    const state = { 31: "closed", 33: "open" }[number];
    return { status: 0, stdout: JSON.stringify({ number, state, repository_url: "https://api.github.com/repos/o/r" }) };
  };
  syncBuiltinESMExports();
`);
function report(...numbers) {
  const rows = numbers.map(n => JSON.stringify([n, "title", n === 3 ? "dependabot/x" : "lane/" + n,
    String(n).repeat(40), n === 1 ? "other/r" : n === 2 ? null : "o/r", false,
    "Waits on: " + ({ 4: "#32", 6: "#33", 7: "the owner: proceed?" }[n] ?? "#31"), []]));
  fs.writeFileSync(path.join(tmp, "pulls"), rows.join("\n"));
  const { status, out } = run(tmp, "--import", "./host.mjs", "core/scripts/stalled.mjs", "--repo", "o/r", "--states", "states.json");
  ok(status === 0 && !/No lane stalled|none .*without a push/u.test(out), "no blanket assurance for " + numbers, out);
  return out;
}
const unknown = report(1, 2, 3, 4);
ok(unknown.includes("measured for 0 of 4 open") && !unknown.includes("closed or merged"), "no commit age measured or wait proved stale", unknown);
const busy = report(1, 2, 3, 4, 5, 6);
ok(["measured for 1 of 6 open", "0 over 3 h", "1 fork", "1 Dependabot", "1 unknown source", "1 unread time"].every(s => busy.includes(s)),
  "only the recent own head was measured, and each gap is explained", busy);
ok(busy.includes("#5 lane/5: working") && busy.includes("#5: the named item closed") && busy.includes("Next:")
  && busy.includes("unverified for #4") && !busy.includes("#6:"), "revisit the changed wait independently of worker state and unrelated activity", busy);
const mixed = report(1, 7, 6);
ok(mixed.includes("measured for 2 of 3 open") && mixed.includes("1 over 3 h") && mixed.includes("#7 lane/7: 61.0 h") && !mixed.includes("#7:"),
  "the clock counts the old head but never resolves its owner wait", mixed);
done("the installed stalled-work report");
