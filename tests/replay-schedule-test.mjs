// Synthetic assignments for the receiver's six-task block (#692 point 13).
import assert from "node:assert/strict";
import { replaySchedule, scheduleFromJson } from "../reports/2026-12-16-the-further-reading-trial-schedule.mjs";

const seed = "synthetic schedule";
const configurations = [
  { name: "small", tool: "test", model: "one", effort: "low" },
  { name: "medium", tool: "test", model: "one", effort: "medium" },
  { name: "large", tool: "test", model: "two", effort: "high" },
];
const pools = [["900101", "900102", "900103"], ["900104", "900105", "900106"], ["900107", "900108", "900109"]];
const slots = ["small", "medium", "large", "small", "medium", "large"].map((configuration, index) => ({
  configuration, eligible: pools[Math.floor(index / 2)],
}));
const input = { configurations, slots };
const expected = [
  { id: "900101", configuration: "small", repeat: true, launchOrder: ["R", "A2", "A"] },
  { id: "900102", configuration: "medium", repeat: false, launchOrder: ["R", "A"] },
  { id: "900105", configuration: "large", repeat: true, launchOrder: ["A", "R", "A2"] },
  { id: "900104", configuration: "small", repeat: false, launchOrder: ["A", "R"] },
  { id: "900109", configuration: "medium", repeat: true, launchOrder: ["A", "R", "A2"] },
  { id: "900107", configuration: "large", repeat: false, launchOrder: ["A", "R"] },
];
assert.deepEqual(replaySchedule(seed, input), expected);
const json = JSON.stringify({ schedule: seed, ...input });
assert.deepEqual(scheduleFromJson(json), expected);
assert.throws(() => scheduleFromJson(json.replace('"schedule":', '"schedule":"duplicate","schedule":')), /key once/u);
assert.throws(() => scheduleFromJson(json.replace('"eligible":', '"e\\u006cigible":[],"eligible":')), /key once/u);
assert.throws(() => scheduleFromJson("{{"), SyntaxError);
assert.deepEqual(replaySchedule(seed, {
  configurations: [...configurations].reverse(),
  slots: slots.map(slot => ({ ...slot, eligible: [slot.eligible[2], slot.eligible[0], slot.eligible[1]] })),
}), expected, "candidate order and configuration declaration order cannot change the draw");

const withConfiguration = (slot, configuration) => ({ ...slot, configuration });
const two = replaySchedule(seed, {
  configurations: configurations.slice(0, 2),
  slots: slots.map(slot => slot.configuration === "large" ? withConfiguration(slot, "small") : slot),
});
assert.deepEqual(two, expected.map(task => task.configuration === "large"
  ? { ...task, configuration: "small", repeat: false, launchOrder: ["A", "R"] } : task));
const one = replaySchedule(seed, {
  configurations: configurations.slice(0, 1),
  slots: slots.map(slot => withConfiguration(slot, "small")),
});
assert.deepEqual(one, expected.map(task => ({
  ...task,
  configuration: "small",
  repeat: task.id === "900109",
  launchOrder: task.id === "900101" ? ["R", "A"] : task.id === "900105" ? ["A", "R"] : task.launchOrder,
})));

const singletonSlots = Array.from({ length: 6 }, (_, index) => ({
  configuration: "small", eligible: [String(900001 + index)],
}));
const danish = new Intl.Collator("da-DK");
const localeCompare = String.prototype.localeCompare;
try {
  // Danish collation treats "aa" as a letter after "f", unlike ordinal digest order.
  String.prototype.localeCompare = function (other) { return danish.compare(this, other); };
  const [first] = replaySchedule("seed24", { configurations: configurations.slice(0, 1), slots: singletonSlots });
  assert.deepEqual(first, { id: "900001", configuration: "small", repeat: false, launchOrder: ["A", "R"] });
} finally {
  String.prototype.localeCompare = localeCompare;
}

const withSlot = (patch, index = 0) => ({
  ...input, slots: slots.map((slot, i) => i === index ? { ...slot, ...patch } : slot),
});
const refuse = (record, message) => assert.throws(() => replaySchedule(seed, record), message);
for (const invalid of [undefined, "", " ", 12, "one\0two"]) {
  assert.throws(() => replaySchedule(invalid, input), /scheduling seed/u);
}
for (const eligible of [undefined, "900101", ["900101", "900101"], Array(1)]) {
  refuse(withSlot({ eligible }), /distinct decimal PR ids/u);
}
for (const id of [undefined, 900101, "", "0", "0900101", "1e3", "900101\n", "1234567890", "line-900101", "<pr>", "../900101"]) {
  refuse(withSlot({ eligible: [id] }), /distinct decimal PR ids/u);
}
refuse(withSlot({ eligible: [] }), /Slot 1 needs an unused eligible PR/u);
refuse(withSlot({ eligible: ["900101"] }, 1), /Slot 2 needs an unused eligible PR/u);
refuse(withSlot({ configuration: "unknown" }), /declared configuration/u);
refuse({ ...input, slots: slots.slice(1) }, /six sampling slots/u);
refuse(withSlot({ configuration: "large" }), /two each/u);
refuse({ configurations: configurations.slice(0, 2), slots: slots.map(slot => withConfiguration(slot, "small")) }, /Assign each configuration/u);
refuse({ ...input, configurations: [] }, /one to three configurations/u);
refuse({ ...input, configurations: [...configurations, { ...configurations[0], name: "four", model: "three" }] }, /one to three configurations/u);
refuse({ ...input, configurations: [configurations[0], { ...configurations[0], name: "medium" }, configurations[2]] }, /distinct configurations/u);
refuse({ ...input, configurations: [configurations[0], { ...configurations[1], name: "small" }, configurations[2]] }, /distinct configurations/u);
refuse({ ...input, configurations: [{ ...configurations[0], effort: undefined }, ...configurations.slice(1)] }, /name, tool, model and effort/u);
console.log("Replay schedule checked.");
