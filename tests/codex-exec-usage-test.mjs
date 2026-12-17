// #534: credit only the bounded, complete turn from one successful launcher-owned Codex exec child.
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { codexExecUsage, EXEC_LIMITS } from "../scripts/codex-exec-usage.mjs";
import { reading } from "../scripts/core-cost.mjs";
import { costMend, NO_COST, scoped } from "../scripts/pr-cost.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { observedLine, usageLine } from "../scripts/usage.mjs";

const { ok, done } = tally();
const id = "11111111-1111-4111-8111-111111111111";
const thread = { type: "thread.started", thread_id: id };
const start = { type: "turn.started" };
const usage = { input_tokens: 15, cached_input_tokens: 6, cache_write_input_tokens: 2,
  output_tokens: 7, reasoning_output_tokens: 3 };
const end = { type: "turn.completed", usage };
const row = event => JSON.stringify(event) + "\n";
const stream = (...events) => events.map(row).join("");
const before = stream(thread, start), success = before + row(end);
const want = "Observed tokens (Codex exec turn): input 15, read 6, uncached 9, written 2, output 7, reasoning 3, total 22.";

function childWithStdout() {
  return Object.assign(new EventEmitter(), { stdout: new PassThrough(), exitCode: null, signalCode: null });
}

async function collect(input, { code = 0, signal = null, error = false } = {}) {
  const child = childWithStdout();
  const result = codexExecUsage(child);
  for (const chunk of Array.isArray(input) ? input : [input]) child.stdout.write(chunk);
  child.stdout.end();
  if (error) child.emit("error", new Error("private error"));
  child.emit("close", code, signal);
  const line = await result;
  return { line, drained: child.stdout.readableEnded };
}

const report = async (...args) => (await collect(...args)).line;
const refuses = async inputs => (await Promise.all(inputs.map(input => report(input)))).every(line => line === "");

const item = { type: "item.completed", item: { id: "private/item", type: "agent_message",
  text: "private résumé <script> /private/brief\n" + row(end) } };
const bytes = Buffer.from(stream(thread, start, item, end).replaceAll("\n", "\r\n"));
const split = bytes.indexOf(Buffer.from("é")) + 1;
ok(await report([bytes.subarray(0, split), bytes.subarray(split)]) === want,
  "counts survive a multibyte chunk boundary and CRLF without using the ID, markup, paths or nested text");
const warning = { ...item, item: { id: "private-warning", type: "error", severity: "warning", message: "private" } };
ok(await report(stream(thread, warning, start, end, warning)) === want && await report(success + row(item)) === "",
  "non-fatal warnings outside a turn do not attribute another turn or accept other trailing content");
ok(observedLine(want) && scoped(want) === want && costMend(want) === null && !reading(want),
  "the line passes the normal description check while contributing no share or price");
ok(!observedLine(want.replace("uncached 9", "uncached 10")) && !observedLine(want.replace("total 22", "total 23")) &&
  costMend(want + "\n" + want) && costMend(want + "\n" + NO_COST) &&
  !usageLine(JSON.stringify({ source: "codex-exec", expectedId: id, snapshot: end })),
  "description validation and the separate launcher-envelope reader cannot accept altered, duplicate or unbound evidence");

const complete = fields => before + row({ ...end, usage: fields });
ok(await report(complete({ input_tokens: 15, output_tokens: 7 })) === want.replace("read 6, uncached 9, written 2", "read unknown, uncached unknown, written unknown")
  .replace("reasoning 3", "reasoning unknown"), "absent detail stays unknown");
ok(await report(complete({ ...usage, cached_input_tokens: 0, cache_write_input_tokens: 0, reasoning_output_tokens: 0 })) ===
  want.replace("read 6, uncached 9, written 2", "read 0, uncached 15, written 0").replace("reasoning 3", "reasoning 0"),
  "a nonzero aggregate preserves explicit zero breakdowns");
ok(await refuses([{ input_tokens: 0, cached_input_tokens: 0, output_tokens: 0 }, { output_tokens: 7 },
  { ...usage, input_tokens: Number.MAX_SAFE_INTEGER }].map(complete)),
  "default all-zero usage, missing base counts and arithmetic overflow are refused");
ok(await refuses([null, {}, [], { ...usage, cached_input_tokens: 16 }, { ...usage, cache_write_input_tokens: 10 },
  { ...usage, model: "private" }, { ...usage, reasoning_output_tokens: 8 },
  ...["<script>", "/private/input", null, -1, 1.5, Number.MAX_SAFE_INTEGER + 1].map(input_tokens => ({ ...usage, input_tokens }))]
  .map(complete)), "wrong types, unsupported fields, markup, paths and out-of-range counters produce no line");
const wireCount = (field, value) => before + row(end).replace(new RegExp(`"${field}":\\d+`, "u"), `"${field}":${value}`);
ok(await refuses([wireCount("input_tokens", "1e-324"), wireCount("output_tokens", "1.00000000000000000001"),
  wireCount("cached_input_tokens", "6.0"), wireCount("cache_write_input_tokens", "-0"),
  wireCount("reasoning_output_tokens", "3e0")]), "only nonnegative integer wire counters count, before JavaScript rounding");
ok(await report(before + row(item).replace('"text":', '"input_tokens":1e-324,"text":') + row(end)) === want,
  "numeric wire checks apply to turn usage without restricting item data");
ok(await refuses(["", before, row(end), row(thread) + row(end), stream(start, thread, end), success.slice(0, -1),
  before + '{"type":"turn.completed","usage":', stream({ ...thread, thread_id: "/private/id" }, start, end),
  stream({ ...thread, thread_id: id.repeat(2) }, start, end), stream(thread, start, "<private>", end)]),
  "missing or malformed streams, wrong order, invalid IDs and truncated rows never give usage credit");
ok(await refuses([success + success, before + stream(thread, start, end), before + stream(start, end), success + row(end),
  before + stream({ type: "turn.failed", error: { message: "private" } }, end), success + row({ type: "error", message: "private" }),
  before + stream({ type: "unexpected" }, end), before + row(end).replace('"usage":{', '"usage":{},"usage":{'),
  before + row(end).replace('"type":"turn.completed"', '"type":"turn.failed","t\\u0079pe":"turn.completed"')]),
  "retries within a stream, conflicting evidence, unknown events and duplicate JSON keys refuse the whole attempt");
const nested = depth => before + stream({ ...item, item: { ...item.item,
  text: JSON.parse("[".repeat(depth) + "0" + "]".repeat(depth)) } }, end);
ok(await report(nested(198)) === want && await refuses([nested(199),
  Buffer.concat([Buffer.from(before), Buffer.from([255]), Buffer.from(row(end))])]),
  "depth above 200 and broken UTF-8 are refused even in otherwise ignored event content");
ok(await report(success, { code: 1 }) === "" && await report(success, { code: null, signal: "SIGTERM" }) === "" &&
  await report(success, { error: true }) === "" && await codexExecUsage({}) === "" && await codexExecUsage() === "",
  "even a complete stream needs a successful child close with a piped stdout");

const child = childWithStdout();
const result = codexExecUsage(child);
child.stdout.write(success);
child.stdout.destroy(new Error("private stream error"));
child.emit("close", 0, null);
ok(await result === "", "a broken pipe with a zero exit code still gives no usage credit");

const withItems = line => before + line + row(end);
const emptyItem = { ...item, item: { ...item.item, text: "" } };
const itemWithSize = size => row({ ...item, item: { ...item.item, text: "x".repeat(size - row(emptyItem).length + 1) } });
const maxLine = itemWithSize(EXEC_LIMITS.line);
ok(Buffer.byteLength(maxLine) === EXEC_LIMITS.line + 1 && await report(withItems(maxLine)) === want &&
  await report(withItems(itemWithSize(EXEC_LIMITS.line + 1))) === "", "the exact line byte bound excludes only the newline");
const maxEvents = row(item).repeat(EXEC_LIMITS.events - 3);
ok(await report(withItems(maxEvents)) === want && await report(withItems(maxEvents + row(item))) === "",
  "the exact count of events includes thread start, turn start and turn completion");
const full = maxLine.repeat(7);
const rest = EXEC_LIMITS.bytes - Buffer.byteLength(withItems(full));
const total = withItems(full + itemWithSize(rest - 1));
const beyond = await collect(withItems(full + itemWithSize(rest)));
ok(Buffer.byteLength(total) === EXEC_LIMITS.bytes && await report(total) === want && beyond.line === "" && beyond.drained,
  "the total byte cap stops parsing without interrupting the child's stdout drain");
done("Codex exec turn usage");
