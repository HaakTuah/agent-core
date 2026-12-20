// #538. The monthly check can request a change only after the configured line's last UTC day.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { coreText, MIB } from "../scripts/own-read.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";
import { issue, versionIssues } from "../scripts/versions.mjs";

const { ok, done } = tally();
const root = scratchDir("least-node-");
const { nodeLeast } = JSON.parse(coreText(".github/versions.json"));
const setLine = text => writeFileSync(path.join(root, ".node-least"), text);
const first = Date.parse("2040-03-01T00:00:00Z");
const line = { lts: "2037-10-01", end: "2040-02-29", codename: "<unused>" };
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
const run = (now = first, read = get, report = null) => versionIssues(config, root, now, report, read);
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
const unreadable = {
  empty: "", truncated: json.slice(0, -1), excessive: json.padEnd(MIB + 1), encoding: new Uint8Array([255]),
  missing: JSON.stringify({ v60: line }), nonLts: JSON.stringify({ v62: { end: line.end } }),
  ambiguous: '{"v62":{"lts":"2037-10-01","end":"2045-04-30","end":"2039-04-30"}}',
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
done("the least Node support check");
