// Native workspace hooks (https://antigravity.google/docs/hooks/, read 20 December 2026, #2328).
// Last line: yes
// Done: Prevent native handlers, including disabled ones, from escaping inventory and source checks.
// Refuse ambiguous JSON and retain whole-file protection where enumeration is incomplete.
// Read both workspace folders (#2237). The portable plugin format is separate.
import { createHash } from "node:crypto";
import { addHook, NO_KIT, object } from "./agent-tools-read.mjs";
import { uniqueJson } from "./json-keys-read.mjs";
import { DEEPEST } from "./guards.mjs";
import { MIB } from "./own-read.mjs";
import { own } from "./own-mend.mjs";

const FILES = [[".agents/hooks.json", "hooks.json"], [".agent/hooks.json", ".agent/hooks.json"]];
const WHOLE = "its hooks, read whole";
const DIRECT = ["SessionStart", "PreInvocation", "PostInvocation", "Stop"];
const GROUPED = ["PreToolUse", "PostToolUse"];
const list = v => Array.isArray(v) && v.length > 0;

export function readAntigravity(state, { read }) {
  for (const [file, event] of FILES) {
    const hold = hook => addHook(state, file, { tool: "Antigravity", event, matcher: "", hook, runs: true, text: WHOLE, commands: [NO_KIT], setting: true });
    const text = read(file, blob => {
      const problem = own`${file} could not be read. Mend: put a readable regular file of at most ${MIB} bytes there, or take it out`;
      if (!blob) { state.problems.push(problem); return; }
      // Compare the verified blob, keeping any previous listing and mark due.
      state.flag(problem, file, blob);
      hold({ blob });
    });
    if (text === null) continue;
    // Git may write CRLF on checkout. Escaped returns in commands stay untouched.
    const source = text.replaceAll("\r\n", "\n");
    const hooks = uniqueJson(text, DEEPEST);
    if (!object(hooks)) {
      state.flag(own`${file} cannot be read as a JSON object with unique keys, nested no deeper than ${DEEPEST} objects and lists. Mend: write one object with each hook name and each field given just once`, file, source);
    }
    // An ambiguous file may have a previous whole-file listing. Keep that
    // obligation even when no definition can be safely read.
    // Keep the whole-file guard as well wherever a part is unknown or malformed. Read
    // all its neighbours even then, so one bad entry cannot hide the others.
    // A problem addHook finds in a matcher belongs to this same reading of
    // the file. Keep its normalized text instead of reopening it per handler.
    const flag = problem => state.flag(problem, file, source);
    const definitions = object(hooks) ? Object.entries(hooks) : [];
    const context = { state: { ...state, flag }, file, remaining: MIB };
    let whole = !definitions.length;
    for (const [i, [name, definition]] of definitions.entries()) {
      if (!readDefinition(context, `${event} ${JSON.stringify(name)}`, definition, i)) whole = true;
    }
    if (whole) hold(source);
  }
}

// A project that listed the file before #2328 can keep that entry on an unrelated
// pull request. Once it removes the entry or its source mark, apply that same
// obligation to the individual hooks that stood in the file. Existing individual
// entries and marks always stand on their own.
export function retainAntigravity(head, base, baseList, list) {
  if (!base || !baseList) return;
  for (const [file, event] of FILES) {
    const whole = `hook Antigravity ${event}: ${WHOLE}`;
    if (!baseList.keys.has(whole)) continue;
    const entries = [...base.tools].filter(([key, at]) => at === file && key !== whole);
    if (!entries.length) continue;
    // Once the file goes, an old entry left behind is stale. It cannot use
    // heldBefore's exception for a name neither commit ever configured.
    if (![...head.tools.values()].includes(file)) base.tools.set(whole, file);
    for (const [key] of entries) {
      if (!list?.keys.has(whole)) baseList.keys.add(key);
      if (baseList.from.has(whole) && !list?.from.has(whole)) baseList.from.set(key, baseList.from.get(whole));
    }
  }
}

function readDefinition(context, name, definition, index) {
  if (!object(definition)) return false;
  // Hold the position in the parsed object and full definition, including
  // enabled, timeouts and array order. Numeric object keys enumerate by
  // number. Hash once so a long list is not copied into each handler's id.
  const hook = [index, createHash("sha256").update(JSON.stringify(definition)).digest("hex")];
  const { enabled, ...events } = definition;
  let complete = enabled === undefined || typeof enabled === "boolean";
  for (const [event, entries] of Object.entries(events)) {
    const at = `${name} ${event}`;
    if (DIRECT.includes(event)) {
      if (!readHandlers(context, hook, at, entries, "")) complete = false;
    } else if (GROUPED.includes(event) && list(entries)) {
      for (const [i, group] of entries.entries()) {
        if (!object(group) || Object.keys(group).some(k => k !== "matcher" && k !== "hooks")) complete = false;
        if (!readHandlers(context, hook, `${at}[${i}]`, group?.hooks, group?.matcher)) complete = false;
      }
    } else complete = false;
  }
  return complete && Object.keys(events).length > 0;
}

function readHandlers(context, hook, at, handlers, matcher = "") {
  if (!list(handlers) || typeof matcher !== "string") return false;
  // A long name or matcher may be shared by thousands of handlers. Charge the
  // repeated text before expanding it, holding the file whole past the budget.
  // Each [i] takes at least three characters, plus a digit at each power of ten.
  context.remaining -= (at.length + matcher.length + 3) * handlers.length;
  for (let n = 10; n < handlers.length; n *= 10) context.remaining -= handlers.length - n;
  if (context.remaining < 0) return false;
  let complete = true;
  for (const [i, handler] of handlers.entries()) {
    if (!object(handler) || typeof handler.command !== "string" || (handler.type !== undefined && handler.type !== "command")) {
      complete = false;
      continue;
    }
    if (handler.timeout !== undefined && !Number.isSafeInteger(handler.timeout)) complete = false;
    if (Object.keys(handler).some(k => !["type", "command", "timeout"].includes(k))) complete = false;
    addHook(context.state, context.file, { tool: "Antigravity", event: `${at}[${i}]`, matcher, hook, runs: true, text: handler.command, commands: [handler.command] });
  }
  return complete;
}
