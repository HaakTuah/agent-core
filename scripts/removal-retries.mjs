// How a removal of a folder a started program worked in waits (#2608). On Windows such a folder stays held (EPERM) a
// moment after the program exits, so the removal tries again: spread this into the options of every `fs.rmSync` of one,
// as `{ recursive: true, force: true, ...RETRIED }`. It lives here alone, so a wait that has to change changes once;
// `tests/removal-retries-test.mjs` fails a removal in the files it names that does not spread it.
export const RETRIED = { maxRetries: 5, retryDelay: 200 };
