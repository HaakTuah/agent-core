// Last line: yes
// Done: give local preflight children only runtime settings, Git guards and their own inputs (#1480).
// This reduces inheritance on the builder's own branch. It does not isolate code from the builder's account.
import { withoutMark } from "./guards.mjs";
import { gitEnv, guardedEnv } from "./revision.mjs";
import { foregroundMaintenance } from "./scratch-git.mjs";
import { withAbsolutePath } from "./workflow-run.mjs";

// Read by name so Windows' case-insensitive environment supplies Path, ComSpec and SystemRoot too.
const take = names => Object.fromEntries(names.filter(k => process.env[k] !== undefined).map(k => [k, process.env[k]]));
const runtime = ["PATH", "HOME", "TMPDIR", "TEMP", "TMP", "LANG", "LC_ALL", "GIT_ALLOW_PROTOCOL", "GIT_NO_LAZY_FETCH", "GIT_NO_REPLACE_OBJECTS"];
const windows = process.platform === "win32";

export function localEnv(inputs = {}) {
  // Node otherwise adds the parent's coverage path even to an explicit environment.
  const env = { NODE_V8_COVERAGE: undefined, ...take(runtime) };
  if (windows) Object.assign(env, take(["SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT", "USERPROFILE", "APPDATA", "LOCALAPPDATA"]), { NoDefaultCurrentDirectoryInExePath: "1" });
  // Rebuild Git's protections without carrying the caller's configuration into the worktree.
  return guardedEnv(gitEnv(withAbsolutePath(withoutMark({ ...env, ...inputs }))), foregroundMaintenance);
}

// The description reads the repository and ref even where gh uses its own sign-in.
export function hostEnv(repo, inputs) {
  const context = take(["GH_HOST", "GH_CONFIG_DIR", "GH_PROMPT_DISABLED"]);
  if ("PR_CREATED" in inputs) Object.assign(context, take(["GITHUB_REF"]));
  return { ...context, GITHUB_REPOSITORY: repo, ...inputs };
}

// Only in the combined project CLI. Before any child starts (including the copy's
// package setup), leave just the shared runtime in the process. Pass the saved
// inputs directly to the description check, never back through process.env.
export function reserveDescription({ fromCalls, description, parts }) {
  if (!fromCalls || description === undefined || parts.length !== 2 || !parts.includes("copies") || !parts.includes("description")) return undefined;
  const inputs = hostEnv(process.env.GITHUB_REPOSITORY, take(["GH_TOKEN", "PR_CREATED", "PR_HARDENING", "BASE_SHA"]));
  const { NODE_V8_COVERAGE: _coverage, ...shared } = localEnv();
  for (const key of Object.keys(process.env)) if (!Object.hasOwn(shared, key)) delete process.env[key];
  Object.assign(process.env, shared);
  return inputs;
}
