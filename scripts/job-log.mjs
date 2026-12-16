// A job's log through `gh` (ghApi's form) (#1549). Every log holds the runner's colour codes, which a gh from 2.97.0 on
// refuses to print without ESCAPES; an older one takes no such flag, so its refusal of the flag alone is asked again
// without it. Safe only while what it returns reaches no terminal, issue or write: daily-try-file.mjs and test-job-log.mjs
// read only their own results, held to form.
const ESCAPES = "--allow-escape-sequences";
export function jobLog(gh, route) {
  try { return String(gh(route, ESCAPES)); } catch (e) {
    if (!String(e?.message).includes(`unknown flag: ${ESCAPES}`)) throw e;
    return String(gh(route));
  }
}

export const LOG_MAX = 16 << 20;
