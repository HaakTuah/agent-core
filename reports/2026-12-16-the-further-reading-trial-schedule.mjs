// Receiver-side calculation for "Freeze the six assignments" in the amendment beside this file.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { parseBounded } from "../scripts/guards.mjs";
import { duplicateKeys } from "../scripts/json-keys.mjs";
import { readOwn } from "../scripts/own-read.mjs";
import { lettersFor, rank } from "../scripts/replay-judge.mjs";
import { ID, NOISE, WORD } from "../scripts/replay-record.mjs";
import { started } from "../scripts/started.mjs";

const word = value => typeof value === "string" && WORD.test(value);
const prId = id => ID.test(id) && !id.startsWith("line-");

function lowestRanked(seed, prefix, ids) {
  let lowestId, lowestRank;
  for (const id of ids) {
    const order = rank(seed, prefix + id);
    if (lowestRank === undefined || order < lowestRank) {
      lowestId = id;
      lowestRank = order;
    }
  }
  return lowestId;
}

function taskGroups(configurations) {
  if (!Array.isArray(configurations) || !configurations.length || configurations.length > 3) {
    throw new Error("Declare one to three configurations.");
  }
  const tasksByConfiguration = new Map(), configurationsSeen = new Set();
  for (const configuration of configurations) {
    const { name, tool, model, effort } = configuration ?? {};
    if (![name, tool, model, effort].every(word)) throw new Error("Give each configuration a name, tool, model and effort.");
    const settings = JSON.stringify([tool, model, effort]);
    if (tasksByConfiguration.has(name) || configurationsSeen.has(settings)) throw new Error("Declare distinct configurations.");
    tasksByConfiguration.set(name, []);
    configurationsSeen.add(settings);
  }
  return tasksByConfiguration;
}

/** Calculate the assignments in slot order from the reviewed inputs and the receiver's scheduling seed. */
export function replaySchedule(seed, input) {
  if (typeof seed !== "string" || !seed.trim() || seed.includes("\0")) throw new Error("Provide a scheduling seed.");
  const { configurations, slots } = input ?? {};
  const tasksByConfiguration = taskGroups(configurations);
  if (!Array.isArray(slots) || slots.length !== 6) throw new Error("Declare six sampling slots.");
  const picked = new Set();
  const assignments = Array.from(slots, (slot, index) => {
    const { configuration, eligible } = slot ?? {};
    const tasks = tasksByConfiguration.get(configuration);
    if (!tasks) throw new Error(`Slot ${index + 1} needs a declared configuration.`);
    if (!Array.isArray(eligible) || !Array.from(eligible).every(prId) || new Set(eligible).size !== eligible.length) {
      throw new Error(`Slot ${index + 1} needs distinct decimal PR ids.`);
    }
    const id = lowestRanked(seed, "pick:", eligible.filter(candidate => !picked.has(candidate)));
    if (id === undefined) throw new Error(`Slot ${index + 1} needs an unused eligible PR.`);
    picked.add(id);
    tasks.push(id);
    return { id, configuration };
  });

  const repeats = new Set();
  for (const tasks of tasksByConfiguration.values()) {
    if (!tasks.length || (configurations.length === 3 && tasks.length !== 2)) {
      throw new Error("Assign each configuration tasks, two each with three configurations.");
    }
    repeats.add(lowestRanked(seed, "repeat:", tasks));
  }
  return assignments.map(({ id, configuration }) => {
    const repeat = repeats.has(id);
    const labels = repeat ? ["A", "R", NOISE] : ["A", "R"];
    return { id, configuration, repeat, launchOrder: Object.values(lettersFor(seed, id, labels)) };
  });
}

export function scheduleFromJson(text) {
  const record = parseBounded(text);
  if (duplicateKeys(text).length) throw new Error("Keep each schedule input key once.");
  return replaySchedule(record?.schedule, record);
}

if (started(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error("Provide the receiver's folder.");
    const root = path.resolve(process.argv[2]);
    const text = readOwn(path.join(root, "schedule.json"), { root, linked: false });
    const assignments = scheduleFromJson(text);
    writeFileSync(path.join(root, "assignments.json"), JSON.stringify(assignments, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  } catch {
    console.error("Schedule refused. Check the receiver's inputs and use a folder without assignments.json.");
    process.exitCode = 1;
  }
}
