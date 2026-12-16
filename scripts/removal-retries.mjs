// How a removal of a folder a started program worked in waits (#2608). On Windows such a folder stays held (EPERM) a
// moment after the program exits, so the removal tries again. Use `{ recursive: true, force: true, ...RETRIED }`
// for ordinary scratch files. `removeOwnedScratch` uses the same settings but checks ownership before each attempt.
export const RETRIED = { maxRetries: 5, retryDelay: 200 };
