// Native workspace hooks (https://antigravity.google/docs/hooks/, read 20 December 2026, #2328).
// The root maps names to definitions, including disabled ones. Keep reading the older folder
// too (#2237). The portable plugin format is not the workspace format.
import { createHash } from "node:crypto";
import { addHook, NO_KIT, object } from "./agent-tools-read.mjs";
import { uniqueJson } from "./json-keys-read.mjs";
import { DEEPEST } from "./guards.mjs";
import { MIB } from "./own-read.mjs";
import { own } from "./own-mend.mjs";

const DIRECT = ["SessionStart", "PreInvocation", "PostInvocation", "Stop"];
const GROUPED = ["PreToolUse", "PostToolUse"];
const list = v => Array.isArray(v) && v.length > 0;

export function readAntigravity(state, { read }) {
  for (const [file, event] of [[".agents/hooks.json", "hooks.json"], [".agent/hooks.json", ".agent/hooks.json"]]) {
    const text = read(file);
    if (text === null) continue;
    const hooks = uniqueJson(text, DEEPEST);
    if (!object(hooks)) {
      state.flag(own`${file} cannot be read as a JSON object with unique keys, nested no deeper than ${DEEPEST} objects and lists. Mend: write one object with each hook name and each field given just once`, file, text);
      continue;
    }
    // Keep the whole-file guard as well wherever a part is unknown or malformed. Read
    // all its neighbours even then, so one bad entry cannot hide the others.
    const definitions = Object.entries(hooks), context = { state, file, remaining: MIB };
    let whole = !definitions.length;
    for (const [i, [name, definition]] of definitions.entries()) {
      if (!readDefinition(context, `${event} ${JSON.stringify(name)}`, definition, i)) whole = true;
    }
    if (whole) addHook(state, file, { tool: "Antigravity", event, matcher: "", hook: text, runs: true, text: "its hooks, read whole", commands: [NO_KIT], setting: true });
  }
}

function readDefinition(context, name, definition, index) {
  if (!object(definition)) return false;
  // Hold the position and full definition (enabled, timeouts and order included) without
  // copying a long list into each handler's id. A different name has its own baseline.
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
  context.remaining -= (at.length + matcher.length) * handlers.length;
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
