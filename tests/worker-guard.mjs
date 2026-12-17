// #2541. Check the installed commit guard in fresh copied and carried pruning fixtures.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { gitSync } from "../scripts/git-entry.mjs";
import { CORE_ROOT, MIB, readOwn } from "../scripts/own-read.mjs";
import { BARE } from "../scripts/staged/scratch-reader.mjs";
import { openFixture } from "./worker-fixture.mjs";

export async function checkFixtureGuard(name, copy) {
  const f = await openFixture(name);
  let drained = true;
  try {
    f.verify();
    const home = fs.mkdtempSync(path.join(f.dir, "guard-home-"));
    const terms = path.join(home, "agent-core");
    const temp = path.join(home, "temp");
    fs.mkdirSync(terms, { mode: 0o700 });
    fs.mkdirSync(temp, { mode: 0o700 });
    const env = { ...BARE, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home, TMPDIR: temp, TEMP: temp, TMP: temp,
      GIT_CONFIG_NOSYSTEM: "1", GIT_ALLOW_PROTOCOL: "", GIT_NO_LAZY_FETCH: "1", GIT_NO_REPLACE_OBJECTS: "1",
      GIT_TERMINAL_PROMPT: "0", NODE_V8_COVERAGE: undefined };
    function git(cwd, ...args) {
      const r = gitSync(args, { cwd, env, timeout: 10000, maxBuffer: MIB, caught: true });
      assert.ok(!r.error && r.status === 0, `${name}: fixture git ${args[0]} failed`);
      return r.stdout;
    }

    // The sealed manifest names the temporary pruning revision. The handler must agree
    // both with that fixture's sealed base and with the unpruned source revision.
    const handler = "scripts/tool-hooks.mjs";
    const installed = `${copy}/${handler}`, at = path.join(f.project, installed);
    const trusted = git(CORE_ROOT, "cat-file", "blob", `${f.revision}:${handler}`);
    assert.ok(git(f.project, "cat-file", "blob", `${f.base}:${installed}`).equals(trusted), `${name}: sealed guard differs from source`);
    assert.ok(fs.realpathSync(at) === at && readOwn(at, { root: f.project, linked: false, single: true, bytes: true }).equals(trusted),
      `${name}: installed guard differs from source`);

    const term = "FixturePrivateGuardBadge";
    fs.writeFileSync(path.join(terms, "personal-terms"), `${term}\n`, { mode: 0o600, flag: "wx" });
    const file = "guard-probe.txt", probe = path.join(f.project, file);
    fs.writeFileSync(probe, "", { flag: "wx" });
    // The commit request is only data for the verified handler. The test never runs it.
    const input = JSON.stringify({ session_id: "fixture", cwd: f.project, hook_event_name: "PreToolUse",
      tool_name: "Bash", tool_input: { command: "git commit -m 'Synthetic guard probe'" } });
    for (const lines of [["ordinary"], ["ordinary", term], ["ordinary", "another line", term]]) {
      const line = lines.indexOf(term) + 1, body = `${lines.join("\n")}\n`;
      fs.writeFileSync(probe, body);
      git(f.project, "add", "--", file);
      // A clean working copy makes refusal depend on the staged additions.
      fs.writeFileSync(probe, "ordinary\n");
      const r = spawnSync(process.execPath, [at, "commit"], { cwd: f.project, env, input,
        timeout: 30000, killSignal: "SIGKILL", maxBuffer: 65536, encoding: "utf8" });
      drained = r.status !== null || r.pid === 0;
      assert.ok(!r.error && !r.signal && r.status === (line ? 2 : 0), `${name}: unexpected guard decision for staged input ${line || "without a term"}`);
      assert.ok(!`${r.stdout}${r.stderr}`.toLowerCase().includes(term.toLowerCase()), `${name}: guard disclosed a fixture term`);
      assert.ok(line ? r.stderr.includes(`${file}:${line} holds a personal term`) : r.stderr === "",
        `${name}: unexpected guard feedback for staged input ${line || "without a term"}`);
      assert.ok(git(f.project, "cat-file", "blob", `:${file}`).equals(Buffer.from(body)), `${name}: guard changed the staged additions`);
      f.verify();
    }
  } finally {
    assert.ok(drained, `${name}: guard exit unconfirmed. Leave cleanup to the fixture supervisor.`);
    assert.equal(await f.cleanup(), true);
    assert.ok(!fs.existsSync(path.dirname(f.dir)), `${name}: guard fixture was left behind`);
  }
  console.log(`ok   ${name} installed commit guard allowed a staged change and refused two staged lines with redacted locations`);
}
