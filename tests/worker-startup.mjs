// #2541. Controller advice for one sealed, single-writer fixture. No client hook claim.
// Last line: yes
// Done: Withhold the session without the pinned reader, clear local switch and exact advice.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { CORE_ROOT } from "../scripts/own-read.mjs";
import { HOOK, hookLine } from "../scripts/project-start.mjs";
import { confirmedExit } from "./worker-program.mjs";

// work-saved silently tolerates a skipped switch read and a failed reading.mjs.
// Check its actual answer and require its stdin reader to match the trusted
// source (command substitution drops final newlines) and finish successfully.
const observe = `expected=$2
set -- "$1"
node() {
  [[ "$*" == "--input-type=module - --hook" && "$(cat)" == "$expected" ]] &&
    printf %s "$expected" | /node "$@" && echo read
}
trap '[[ $switch_rc == 0 && -z $switch ]] || exit 1' EXIT
`;

export function cleanAdvice(result, expected) {
  assert.ok(expected && result.status === 0 && result.stderr === "" && result.stdout === "read\n" + expected);
  return result.stdout.slice(-expected.length);
}

const tools = ["bash", "cat", "cut", "env", "git", "git-upload-pack", "grep", "head", "mktemp",
  "rm", "sed", "sh", "sleep", "tr", "uname", "wc"];

// The controller already verified both repositories, routes and the clean checkout.
// Mount neither its home nor its PATH. Nothing here can install packages.
export function startupAdvice(f, batch, git, main) {
  const { project, origin, revision } = f;
  assert.ok(f.name === "adviser-remark" && batch.isolate && batch.drained && /^[0-9a-f]{40}$/u.test(revision));
  assert.ok(git(CORE_ROOT, "rev-parse", "HEAD").equals(Buffer.from(revision + "\n")));
  function pinned(file) {
    const trusted = git(CORE_ROOT, "cat-file", "blob", revision + ":" + file);
    assert.ok(trusted.length && main("core/" + file).equals(trusted));
    return trusted.toString();
  }
  const handler = pinned(HOOK), reader = pinned("scripts/reading.mjs").replace(/\n+$/u, "");
  const expected = hookLine(handler);
  assert.ok(expected && reader);
  batch.signal.throwIfAborted();
  batch.drained = false;
  const result = spawnSync("/usr/bin/bwrap", [
    "--json-status-fd", "3", "--unshare-net", "--unshare-pid", "--as-pid-1", "--unshare-ipc", "--unshare-uts",
    "--die-with-parent", "--new-session", "--cap-drop", "ALL", "--clearenv",
    "--setenv", "PATH", "/bin", "--setenv", "HOME", "/tmp", "--setenv", "GIT_ALLOW_PROTOCOL", "file",
    "--setenv", "GIT_NO_LAZY_FETCH", "1", "--setenv", "GIT_NO_REPLACE_OBJECTS", "1",
    "--ro-bind", "/usr/lib", "/usr/lib", "--ro-bind-try", "/usr/lib64", "/usr/lib64",
    "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64",
    ...tools.flatMap(tool => ["--ro-bind", "/usr/bin/" + tool, "/bin/" + tool]),
    "--ro-bind", process.execPath, "/node", "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp",
    "--ro-bind", project, project, "--ro-bind", origin, origin, "--chdir", project, "--remount-ro", "/",
    "/bin/bash", "-c", observe + handler, "work-saved", "start", reader,
  ], { cwd: "/", env: { NODE_V8_COVERAGE: undefined }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe", "pipe"],
    timeout: 30000, killSignal: "SIGKILL", maxBuffer: 65536 });
  batch.drained = confirmedExit(result);
  assert.ok(batch.drained);
  const advice = cleanAdvice(result, expected);
  batch.signal.throwIfAborted();
  f.verifyCheckout();
  return advice;
}
