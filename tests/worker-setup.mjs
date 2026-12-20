// #2541. Select the access instructions before setup.
// Last line: yes
// Done: Withhold the assignment on failed setup, altered output, or controller diagnostics or signal.
import { brief } from "../scripts/staged.mjs";
import { started } from "../scripts/started.mjs";

export function fixtureSetup(c, dir, access) {
  // The child attests the host path. Only the controller selects a guest
  // mount and shell, before setup and without rewriting the child's output.
  const native = access === "native" && brief(c, dir, access);
  const expected = brief(c, dir, native ? "fixture" : access) + "\n";
  const args = access ? ["tests/worker-setup.mjs", dir] : ["scripts/pruning.mjs", "--set", c.name, dir];
  function assignment({ status, error, signal, stdout, stderr }) {
    if (status !== 0 || error || stdout !== expected || access && (signal !== null || stderr !== ""))
      throw new Error("Unverified fixture setup");
    const text = stdout.slice(0, -1);
    return access ? { controller: native || text } : { brief: text };
  }
  return { args, assignment };
}

if (started(import.meta.url)) {
  const { setAdviserFixture } = await import("../scripts/pruning.mjs");
  await setAdviserFixture(process.argv[2]);
}
