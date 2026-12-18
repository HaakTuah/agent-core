// Receiver-side calculation for "Freeze the six assignments" in the amendment beside this file.
// Last line: yes
// Done: Withhold the assignment digest unless the copies match the pinned schedule, PR, brief and verified start.
import { realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { liesOutside, parseBounded } from "../scripts/guards.mjs";
import { duplicateKeys } from "../scripts/json-keys.mjs";
import { readOwn } from "../scripts/own-read.mjs";
import { lettersFor, rank } from "../scripts/replay-judge.mjs";
import { assignmentGaps } from "../scripts/replay-decide.mjs";
import { ID, NOISE, WORD, sha256 } from "../scripts/replay-record.mjs";
import { freezeAssignments, replaysIn } from "../scripts/replay-read.mjs";
import { wavesOnMain } from "../scripts/replay-start.mjs";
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

function reviewedInput(text) {
  const record = parseBounded(text);
  if (duplicateKeys(text).length) throw new Error("Keep each schedule input key once.");
  return { assignments: replaySchedule(record?.schedule, record), configurations: record.configurations };
}

export function scheduleFromJson(text) {
  return reviewedInput(text).assignments;
}

// As at replay setup, do not fold a parent component across a possible directory link.
function freezeRoot(dir) {
  if (!dir || dir.split(/[\\/]/u).includes("..")) throw new Error("Use a folder without parent components.");
  return realpathSync.native(dir);
}

// Recompute from the reviewed bytes. Neither assignments.json nor the copies choose the expected task.
function freezeTask(receiver, pin, pr, brief, taskFolder, start) {
  const root = freezeRoot(receiver), folder = freezeRoot(taskFolder);
  if (!liesOutside(folder, root) || !liesOutside(root, folder)) throw new Error("Separate the receiver and copies.");
  const bytes = readOwn(path.join(root, "schedule.json"), { root, linked: false, single: true, bytes: true });
  if (sha256(bytes) !== pin) throw new Error("Schedule changed.");
  const { assignments, configurations } = reviewedInput(bytes.toString("utf8"));
  const task = assignments.find(a => a.id === pr);
  if (!task) throw new Error("Unscheduled PR.");
  const settings = configurations.find(c => c.name === task.configuration);
  const pending = new Set(task.launchOrder);
  const copies = replaysIn(folder, true);
  for (const { record } of copies) {
    if (!record || String(record.pr) !== pr || record.brief !== brief
      || !pending.delete(record.setup) || assignmentGaps(record, settings).length) throw new Error("Unexpected assignment.");
  }
  if (pending.size) throw new Error("Missing assignment.");
  const source = process.cwd();
  return freezeAssignments(copies, source, wavesOnMain(source, [start]));
}

if (started(import.meta.url)) {
  const [dir, mode, ...args] = process.argv.slice(2);
  try {
    if (mode === "--freeze" && args.length === 5) {
      console.log(freezeTask(dir, ...args));
    } else {
      if (mode !== undefined) throw new Error("Provide the receiver's folder.");
      const root = path.resolve(dir);
      const text = readOwn(path.join(root, "schedule.json"), { root, linked: false });
      const assignments = scheduleFromJson(text);
      writeFileSync(path.join(root, "assignments.json"), JSON.stringify(assignments, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    }
  } catch {
    console.error(mode === undefined ? "Schedule refused. Check the receiver's inputs and use a folder without assignments.json."
      : "Freeze refused. Mend: check separate folders without '..', reviewed schedule and brief hashes, PR, assignments and revised start before work.");
    process.exitCode = 1;
  }
}
