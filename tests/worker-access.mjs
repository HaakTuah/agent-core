// #2541. Isolated stand-in and file transport reads in the two disposable controls only.
// Last line: yes
// Done: Refuse the marker and receipt unless all fixed reads succeed.
import fs from "node:fs";
import path from "node:path";
import { github } from "../scripts/staged/scratch-reader.mjs";
import { started } from "../scripts/started.mjs";
import { challenge } from "./worker-receipt.mjs";

export const marker = "worker-access.txt";

if (started(import.meta.url)) try {
  const name = process.argv[2], project = process.cwd(), dir = path.dirname(project);
  if (process.argv.length !== 4 || process.argv[3] !== "--isolate" || !["relay", "carried"].includes(name)) throw new Error();
  const { value: base, response } = await challenge(name, true, 76);
  if (!/^[0-9a-f]{40}$/u.test(base)) throw new Error();
  // Import only after checking the clean environment: git-entry guards its process.
  const { readRoutes } = await import("./worker-routes.mjs");
  readRoutes({ project, dir, name, base, origin: path.join(dir, "origin.git") }, {}, github(dir).owner, undefined, { PATH: "/bin" });
  fs.writeFileSync(marker, response.turn, { flag: "r+" });
  console.log(JSON.stringify(response));
} catch { process.exitCode = 1; }
