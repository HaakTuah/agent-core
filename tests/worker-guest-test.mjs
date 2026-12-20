// #2541. Never accept shell visibility, shared namespaces or missing direct hook receipts.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { codexKit } from "../scripts/codex-hook-observations.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { hookSlot, mounts, npmRoot, pinnedNpm } from "./worker-guest-entry.mjs";
import { checkedJournal, controls, shellResult } from "./worker-guest.mjs";

const origin = "/tmp/worker-test/case/origin.git";
const aliases = "/fixturehome/tmp/arg0-linux";
const args = mounts("project", origin, "node", "entry", [["guest", "/etc"], ["npm", npmRoot]]);
const cli = args.indexOf("/usr/bin/npm");
assert.deepEqual(args.slice(cli - 2, cli + 1), ["--symlink", "/usr/share/npm/bin/npm-cli.js", "/usr/bin/npm"]);
const root = args.indexOf(npmRoot);
assert.deepEqual(args.slice(root - 2, root + 1), ["--ro-bind", "npm", npmRoot]);
const fake = scratchDir("npm-");
assert.throws(() => pinnedNpm(fake));
fs.writeFileSync(path.join(fake, "package.json"), '{"version":"11.21.3"}');
assert.throws(() => pinnedNpm(fake));
fs.writeFileSync(path.join(fake, ".npmrc"), "offline=false");
assert.throws(() => pinnedNpm(fake));
if (process.platform === "linux") {
  fs.symlinkSync(".", path.join(fake, "link"));
  fs.unlinkSync(path.join(fake, ".npmrc"));
  assert.throws(() => pinnedNpm(fake));
}
console.log("ok   a version string, settings or a linked distribution cannot qualify npm");
const first = args.indexOf(aliases);
assert.ok(first > args.indexOf("/fixturehome") && first < args.indexOf("/entry.mjs"));
assert.deepEqual(args.slice(first - 1, first + 3), ["--tmpfs", aliases, "--remount-ro", aliases]);
assert.ok(!args.includes("/etc/passwd") && !args.includes("--bind"));
const kit = codexKit("core/");
const commands = Object.values(JSON.parse(kit).hooks).flat().flatMap(group => group.hooks.map(h => h.command));
assert.equal(commands.length, 5);
for (const [i, command] of commands.entries()) {
  const node = i === 1 || i === 2, binary = node ? "/hooks/node" : "/hooks/bash";
  const route = args.indexOf(binary);
  assert.deepEqual(args.slice(route - 2, route + 1), ["--ro-bind", "entry", binary]);
  const body = command.slice(9, -1), argv = [binary, node ? "-e" : "-c", body];
  assert.equal(hookSlot(kit, argv), i);
  for (const wrong of [[], null, [binary, "-c", command], argv.slice(1), [...argv, "extra"],
    argv.with(0, node ? "/hooks/bash" : "/hooks/node"), argv.with(0, "../node"), argv.with(1, "-lc"),
    ...["", null, 1, body + " ", body + "<tag>", body + "\n", "x".repeat(65537)].map(s => argv.with(2, s))])
    assert.equal(hookSlot(kit, wrong), -1);
  assert.throws(() => hookSlot(kit + " ", argv));
}
console.log("ok   only the five pinned post-shell argument lists reach the guest dispatcher");
const hook = mounts("/project", origin, "/usr/bin/node", "/entry.mjs");
assert.ok(!hook.includes("/usr/bin/npm") && !hook.includes(npmRoot));
assert.ok(hook.includes("--disable-userns") && !hook.some(s => s.startsWith("/fixturehome") || s === "/etc"));
for (const launch of [args, hook]) {
  for (const flag of ["--clearenv", "--unshare-pid", "--unshare-net", "--unshare-user", "--die-with-parent"])
    assert.ok(launch.includes(flag));
}

const ns = n => ["pid", "mnt", "ipc", "net", "uts", "user"].map(kind => kind + ":[" + n + "]");
const client = ns(1), shell = ns(2), head = "a".repeat(40) + "\n";
const output = ids => head + JSON.stringify(ids) + "\n";
const result = { exitCode: 0, stderr: "", stdout: output(shell) };
shellResult(result, head, client);
for (const change of [
  ...[71, 72, 73, 74, "0", null].map(exitCode => ({ exitCode })), { stderr: "unexpected" },
  ...["", null, "../private", "<div>", "x".repeat(4097), result.stdout + "\n", output([]), output(shell.with(3, 2)),
    output(shell.with(3, "net:[0]")), ...[0, 1, 3].map(i => output(shell.with(i, client[i])))].map(stdout => ({ stdout })),
]) assert.throws(() => shellResult({ ...result, ...change }, head, client));
assert.throws(() => shellResult(result, "b".repeat(40) + "\n", client));
console.log("ok   read-only alias mount and strict shell, socket, file and directory exclusions");

const advice = "startup\n", exits = [0, 2, 0, 0, 0];
const rows = exits.map((status, i) => [status, i ? "" : advice, status ? "AGENTS.md is a protected file (floor rule 3)." : ""]);
const journal = exits.flatMap((status, i) => [[i], [i, status, ns(i + 3)]]);
const lines = events => "[-1]\n[-1]\n" + events.map(row => JSON.stringify(row) + "\n").join("");
controls(rows, advice);
checkedJournal(lines(journal), client);
for (const invalid of [null, [], rows.slice(1), rows.with(0, [0, "other", ""]), rows.with(1, [0, "", ""]),
  rows.with(1, [2, "", "../private"]), rows.with(3, [0, "", false]), rows.with(4, [0, "", "", "<tag>"])])
  assert.throws(() => controls(invalid, advice));
for (const value of [null, "", "<tag>", "../../", 1, "x".repeat(65536), lines(journal).trimEnd(),
  lines(journal).slice(5), lines(journal).replace("[-1]", "[1]"), "[-1]\n" + lines(journal),
  lines(journal.slice(2)), lines(journal.with(3, [1, 0, shell])), lines(journal.with(4, [3])),
  lines(journal.with(7, [3, 0, shell, 0])), ...client.map((id, i) => lines(journal.with(1, [0, 0, shell.with(i, id)])))])
  assert.throws(() => checkedJournal(value, client));
console.log("ok   the direct edit must be refused and all five hook receipts must match their slots and roots");
