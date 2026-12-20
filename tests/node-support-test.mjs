// #538. The monthly check can request a change only after the configured line's last UTC day.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { coreText, MIB } from "../scripts/own-read.mjs";
import { root as core, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { issue, versionIssues } from "../scripts/versions.mjs";

const { ok, done } = tally();
const repo = scratchRepositories("least-node-");
const root = repo.fresh("project");
const { nodeLeast } = JSON.parse(coreText(".github/versions.json"));
const setLine = text => writeFileSync(path.join(root, ".node-least"), text);
const first = Date.parse("2040-03-01T00:00:00Z");
const line = { start: "2037-04-01", lts: "2037-10-01", maintenance: "2038-10-01", end: "2040-02-29", codename: "<unused>" };
const json = JSON.stringify({ v62: line, v60: { ...line, end: "2039-01-01" } });
let requests = 0, safe = true;
const get = async (url, options) => {
  requests++;
  safe &&= url === "https://raw.githubusercontent.com/nodejs/Release/main/schedule.json" &&
    options.signal instanceof AbortSignal && options.redirect === "error" && options.credentials === "omit" && !options.headers;
  return new Response(json);
};
const config = path.join(root, "pins.json");
const configure = options => writeFileSync(config, JSON.stringify({ entries: [], ...options }));
const run = (now = first, read = get, report = null) => versionIssues(config, root, now, { report, get: read });
const refusal = async read => {
  try { await run(first, read); return ""; } catch (err) { return err.message; }
};

configure({});
ok(!(await run()).length && !requests, "a project without the core setting makes no request");
configure({ nodeLeast: "../other" });
ok((await refusal(get)).includes("Mend:") && !requests, "the config cannot select another file");
configure({ nodeLeast });
ok((await refusal(get)).includes("Mend:"), "a missing least line fails with a mend");
for (const bad of ["", "0", "062", "62.0", "62\n60", "../62", "<62>", "1".repeat(10), "6".repeat(MIB + 1)]) {
  setLine(bad);
  ok((await refusal(get)).includes("Mend:") && !requests, "an invalid least line stops before a request", bad.slice(0, 16));
}
setLine("62\r\n");
const log = [];
ok(!(await run(first - 86400001)).length && !(await run(first - 1, get, s => log.push(s))).length &&
  log.length === 1 && log[0].includes(line.end), "the end date is reported but no issue opens before or during that UTC day");
const pending = await run(), [proposal] = pending;
ok(safe && requests === 3, "each run asks only the fixed schedule with a deadline and no credentials or redirects");
ok(pending.length === 1 && proposal?.title.startsWith(proposal.key) && proposal.title.includes("62") && proposal.body.includes(line.end) &&
  proposal.body.includes(".node-least") && proposal.body.includes("suites") && !proposal.body.includes(line.codename),
  "at the next midnight one proposal identifies the line, evidence and proof required, without copying unrelated fields");
const [again] = await run(first + 32 * 86400000);
const pin = issue({ name: "node", version: "62.0.0" }, "62.1.0", "pins.json");
setLine("60\n");
const [other] = await run();
ok(proposal.title.includes(again.key) && !proposal.title.includes(other.key) &&
  !proposal.title.includes(pin.key) && !pin.title.includes(proposal.key),
  "the workflow's open-title match suppresses a repeat but leaves pin and other major proposals independent");
setLine("62");
for (const end of [null, 0, [line.end], "2041-02-29", "2040-13-01", "2040-02-29Z", "../2039-01-01", "<unused>", line.lts]) {
  const message = await refusal(async () => Response.json({ v62: { ...line, end } }));
  ok(message.includes("Mend:") && !message.includes("unused"), "a non-date or inconsistent end is refused without quoting it", JSON.stringify(end));
}
// Newer lines can have an alpha release and no separate maintenance date.
const newer = { alpha: "2036-10-01", start: line.start, lts: line.lts, end: line.end };
const schedule = dates => async () => Response.json({ v62: dates });
ok(!(await run(first - 1, schedule(newer))).length && (await run(first, schedule(newer))).length === 1,
  "a line without a maintenance date still uses its last support day");
for (const dates of [
  { ...line, start: undefined }, { ...line, start: line.end }, { ...line, start: "2037-02-29" },
  { ...line, maintenance: null }, { ...line, maintenance: line.lts }, { ...line, maintenance: "2040-04-01" },
  { ...newer, alpha: line.lts }, { ...newer, alpha: 0 },
]) ok((await refusal(schedule(dates))).includes("Mend:"), "support milestones must be real dates in order", JSON.stringify(dates));
const unreadable = {
  empty: "", truncated: json.slice(0, -1), excessive: json.padEnd(MIB + 1), encoding: new Uint8Array([255]),
  missing: JSON.stringify({ v60: line }), nonLts: JSON.stringify({ v62: { end: line.end } }),
  ambiguous: '{"v62":{"start":"2037-04-01","lts":"2037-10-01","end":"2045-04-30","end":"2039-04-30"}}',
  deep: '{"extra":' + "[".repeat(200) + "]".repeat(200) + "," + json.slice(1),
};
for (const [fault, response] of Object.entries(unreadable))
  ok((await refusal(async () => new Response(response))).includes("Mend:"), `no verdict on bad schedule data (${fault})`);
ok((await run(first, async () => new Response(json.padEnd(MIB)))).length === 1, "the full byte budget is usable");
for (const read of [
  async () => new Response(json, { status: 206 }), async () => new Response(json, { status: 503 }),
  async () => { throw new Error("offline"); },
  async () => new Response(new ReadableStream({ start(controller) { controller.error(new Error("short")); } })),
]) ok((await refusal(read)).includes("Mend:"), "a failed or partial read stops even if its text could parse");
// The issue step reads pin proposals only on success. A refused schedule must stay visible.
const warnings = [];
const mixed = read => versionIssues(config, root, first, { get: read, warn: message => warnings.push(message) });
const entry = { name: "fern", registry: "pypi", file: "pin.txt", pattern: "(\\d+\\.\\d+\\.\\d+)", days: 7, how: "Move the pin." };
writeFileSync(path.join(root, entry.file), "1.0.0");
configure({ nodeLeast, entries: [entry] });
const registry = "https://pypi.org/pypi/fern/json";
const releases = { "1.0.1": [{ upload_time_iso_8601: "2001-10-01T00:00:00Z" }] };
const pins = async url => {
  if (url === registry) return Response.json({ releases });
  throw new Error("offline");
};
const preload = path.join(root, "offline.mjs");
writeFileSync(preload, `globalThis.fetch = async url => url === ${JSON.stringify(registry)}
  ? Response.json(${JSON.stringify({ releases })}) : new Response("", { status: 503 });`);
repo.env.GITHUB_ACTIONS = "true";
const cli = repo.run(root, path.join(core, "scripts/printer.mjs"), process.execPath, "--import", pathToFileURL(preload).href,
  path.join(core, "scripts/versions.mjs"), config, "--issues");
const [output, ...messages] = cli.out.split("\n");
const partial = cli.status === 0 && JSON.parse(output);
ok(partial.length === 1 && partial[0].title.includes("fern 1.0.0 is behind 1.0.1") &&
  messages.some(m => /^::warning::Incomplete.*Node 62.*Mend:/u.test(m)),
  "the printed CLI keeps the verified pin JSON publishable and annotates the failed schedule", cli.out);
setLine("");
ok((await mixed(pins)).length === 1 && warnings.length === 1 && warnings[0].includes("Mend:"),
  "an unreadable least line also refuses only the unsupported proposal");
setLine("62");
ok((await refusal(pins)).includes("Mend:"), "without a warning channel an incomplete run still fails");
const failed = async read => { try { await mixed(read); return false; } catch { return true; } };
ok(await failed(async () => new Response("", { status: 503 })) && warnings.length === 1, "a registry failure remains fatal");
configure({ nodeLeast });
ok(await failed(pins) && warnings.length === 1, "a failed schedule alone cannot give a successful empty result");
done("the least Node support check");
