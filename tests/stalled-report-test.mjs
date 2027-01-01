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
  const project = child.execFileSync;
  child.execFileSync = (_, [, route, , jq]) => {
    if (route.includes("/pulls?")) return fs.readFileSync("pulls", "utf8");
    if (!route.startsWith("repos/o/r/commits/")) return "";
    const sha = route.split("/").at(-1);
    const id = Number(sha);
    if ([1, 2, 17, 18].includes(id)) {
      process.exitCode = 1; // The report can catch a failed lookup, but these heads must never be read.
      throw new Error("read an outside or unknown source");
    }
    if (id === 22) throw new Error("head unavailable");
    const times = { 4: "invalid", 19: "2026-06-03T13:00:00Z", 20: "2026-06-03T13:00:00.001Z", 21: "2026-06-24T13:00:00Z" };
    const date = times[id] ?? ([6, 9, 11, 53].includes(id) ? "2026-06-03T12:00:00Z" : "2026-06-01T00:00:00Z");
    if ([8, 9, 53].includes(id)) return date + "\\t0\\t\\t" + "f".repeat(40) + "\\nNext: wrong head";
    if ([10, 11].includes(id)) return date;
    if ([12, 13].includes(id)) return [date, 2, String(id + 41).padStart(40, "0"), sha].join("\\t") + "\\nMerge";
    if (id === 54) throw new Error("parent unavailable");
    if ([14, 15].includes(id)) {
      // A missing message must not erase an available identity, or hide a contradictory one.
      const input = JSON.stringify({ sha: id === 14 ? sha : "f".repeat(40), parents: [], commit: { committer: { date } } });
      return project("jq", ["-r", jq], { input, encoding: "utf8" }).replaceAll("\\r\\n", "\\n");
    }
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
  const rows = numbers.map(n => JSON.stringify([n, "title", [3, 16].includes(n) ? "dependabot/" + n : "lane/" + n,
    String(n).padStart(40, "0"), n === 1 ? "other/r" : [2, 17, 18].includes(n) ? null : "o/r", false,
    "Waits on: " + ({ 4: "#32", 6: "#33", 7: "the owner: proceed?" }[n] ?? "#31"), []]));
  fs.writeFileSync(path.join(tmp, "pulls"), rows.join("\n"));
  const { status, out } = run(tmp, "--import", "./host.mjs", "core/scripts/stalled.mjs", "--repo", "o/r", "--states", "states.json");
  ok(status === 0 && !/No lane stalled|none .*without a push/u.test(out), "no blanket assurance for " + numbers, out);
  ok(!/\bnull\b/u.test(out), "an absent wait report produces no placeholder", out);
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
const heading = out => out.split(/\r?\n/u)[0];
const gaps = "Skipped 1 fork, 1 Dependabot, 1 unknown source, 1 unread time.";
ok(heading(unknown) === "Head commit age measured for 0 of 4 open PR rows read, 0 over 3 h. " + gaps
  && heading(busy) === "Head commit age measured for 1 of 6 open PR rows read, 0 over 3 h. " + gaps,
  "each count is exact with or without a measured lane", [unknown, busy]);
ok(heading(mixed) === "Head commit age measured for 2 of 3 open PR rows read, 1 over 3 h. Skipped 1 fork.",
  "a fork without missing origins counts once in the rows actually read", mixed);
const unproved = report(1, 2, 3, 8, 9, 10, 11, 16, 17, 18);
ok(heading(unproved) === "Head commit age measured for 0 of 10 open PR rows read, 0 over 3 h. Skipped 1 fork, 2 Dependabot, 3 unknown sources, 4 unread times."
  && !unproved.includes(" h since ") && unproved.includes("#8: the named item closed"),
  "neither old nor recent dates establish age without matching identity, even when a wait changed", unproved);
const partial = report(12, 13, 14, 15);
ok(heading(partial) === "Head commit age measured for 3 of 4 open PR rows read, 3 over 3 h. Skipped 1 unread time."
  && [12, 13, 14].every(n => partial.split("\n").some(line => line.includes("#" + n + " lane/" + n + ": 61.0 h") && line.includes("could not read the next step")))
  && !partial.includes("#15 lane/"), "a failed or mismatched parent or absent message leaves a verified head time intact", partial);
const clock = report(19, 20, 21);
ok(heading(clock) === "Head commit age measured for 1 of 3 open PR rows read, 0 over 3 h. Skipped 2 unread times."
  && clock.includes("#21: the named item closed"), "zero age counts, future heads leave age unknown and changed waits visible", clock);
const missingHead = report(22, 6, 7);
ok(heading(missingHead) === "Head commit age measured for 2 of 3 open PR rows read, 1 over 3 h. Skipped 1 unread time."
  && missingHead.includes("#22: the named item closed") && !missingHead.includes("#22 lane/")
  && missingHead.includes("#7 lane/7: 61.0 h") && !missingHead.includes("#7:"),
  "a failed head read leaves its changed wait and other ages visible without clearing an owner wait", missingHead);
done("the installed stalled-work report");
