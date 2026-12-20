// A job's log through `gh` (ghApi's form) (#1549). Every log holds the runner's colour codes, which a gh from 2.97.0 on
// refuses to print without ESCAPES; an older one takes no such flag, so its refusal of the flag alone is asked again
// without it. Only test-job-log.mjs reads this output. No raw text may reach a terminal, issue or write.
const ESCAPES = "--allow-escape-sequences";
export function jobLog(gh, route) {
  try { return gh(route, ESCAPES); } catch (e) {
    if (!String(e?.message).includes(`unknown flag: ${ESCAPES}`)) throw e;
    return gh(route);
  }
}

export const LOG_MAX = 16 << 20;
