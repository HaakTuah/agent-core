// GitHub's lists, one page at a time (cloud gh cannot follow pages itself). For a projected read (#2574), keep
// project(row) unless null, and refuse an incomplete list. Count the host's rows before dropping any of them.
import { spawnSync } from "node:child_process";
import { guardProcess } from "./revision.mjs";
guardProcess();

export function ghCall(args, options = {}) {
  const result = spawnSync("gh", ["api", ...args], { encoding: "utf8", maxBuffer: 1 << 28, ...options });
  if (result.status !== 0) throw new Error(`${result.stderr ?? result.error}`.trim());
  return result.stdout;
}

const LIMIT = 500;
export function readPages(route, read, project) {
  const rows = [];
  for (let page = 1; page <= LIMIT; page++) {
    const got = read(`${route}${route.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
    if (!Array.isArray(got)) throw new Error(`GitHub gave no list for ${route}`);
    if (project) {
      if (got.length > 100) throw new Error("GitHub gave more than 100 rows on one page");
      for (const row of got) {
        const kept = project(row);
        if (kept !== null) rows.push(kept);
      }
    } else rows.push(...got);
    if (got.length < 100) return rows;
  }
  if (project) throw new Error(`comments unread beyond ${LIMIT} full pages`);
  return rows;
}
