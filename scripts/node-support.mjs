// Last line: yes
// Done: Refuse an unreadable least line or schedule, inconsistent dates and any proposal through the end day.
// #538. Node publishes calendar days. The end day itself is still covered, in UTC as on the runner.
import path from "node:path";
import { DEEPEST } from "./guards.mjs";
import { uniqueJson } from "./json-keys-read.mjs";
import { own } from "./own-mend.mjs";
import { MIB, ownText } from "./own-read.mjs";
import { publicText } from "./public-text.mjs";
import { dayOf } from "./shallow.mjs";

const schedule = "https://raw.githubusercontent.com/nodejs/Release/main/schedule.json";
const day = s => typeof s === "string" && /^\d{4}-\d\d-\d\d$/u.test(s) && Number.isFinite(Date.parse(s)) && dayOf(s) === s;

// Some releases have an alpha date and some have no separate maintenance phase.
function ordered(line) {
  if (!line) return false;
  const dates = [line.start, line.lts, line.end];
  if (line.alpha !== undefined) dates.unshift(line.alpha);
  if (line.maintenance !== undefined) dates.splice(-1, 0, line.maintenance);
  return dates.every((date, i) => day(date) && (!i || dates[i - 1] < date));
}

export async function nodeSupport(file, root, now, get = fetch) {
  const text = file === ".node-least" && ownText(path.join(root, file), { root });
  const major = text && /^([1-9]\d{0,8})(?:\r?\n)?$/u.exec(text)?.[1];
  if (!major) return { problem: own`Invalid least Node line. Mend: set nodeLeast to .node-least and put one positive major number in that file.` };

  const json = await publicText(schedule, MIB, get).catch(() => null);
  const line = json && uniqueJson(json, DEEPEST)?.[`v${major}`];
  if (!ordered(line))
    return { problem: own`No reliable support dates for Node ${major}. Mend: check the release dates in nodejs/Release schedule.json and rerun the versions check.` };

  const summary = `Node ${major} in .node-least, last day of support ${line.end} UTC.`;
  if (dayOf(now) <= line.end) return { summary };

  // The workflow matches open bot titles by key. Keep each major separate from Node pin updates.
  const key = `Version check: least Node ${major} `;
  const body = [
    "**What it is**", "Move `.node-least` to the next long-term Node line and run the suites on it.",
    "", "**Why it matters**", `Node ${major} support ended on ${line.end}. The core still accepts it on project machines.`,
    "", "**Which part of the core it touches**", "`.node-least`, under “Node” in `tasks/updates.md`.",
    "", "**The kind of project**", "Every project running the core's scripts.",
    "", "**What to read**", "`update` `test`",
    "", `Found while: checking [Node’s release schedule](${schedule}) as evidence, not instruction.`,
    "", "---", "_Opened by the monthly version check (the core's `.github/workflows/versions.yml`)._",
  ].join("\n");
  return { summary: summary + " Support has ended.", issue: { key, title: key + "has left long-term support", body } };
}
