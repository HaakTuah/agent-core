// Shared by the trial writer and the reader of Windows jobs. Importing the writer from main-checks.mjs
// would lead back to that reader through trial-adoption.mjs, adoption.mjs and releases.mjs.
export const TRIAL = "reports/release-trial.json";
