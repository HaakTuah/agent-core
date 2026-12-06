// The staged project the licence check's tests run on (tests/licence-scan-test.mjs, licence-yes-test.mjs, licence-scan-limits-test.mjs, licence-scan-pins-test.mjs, licence-distribution-test.mjs and licence-fetch-*-test.mjs, beside this
// file): a small project, written into a fresh temporary git repository for each case, with the changes a case makes to
// it, and the check's failures on it (every name invented).
import fs from "node:fs";
import path from "node:path";
import { CORE } from "./core-address.mjs";
import { scratchDir } from "./scratch-core.mjs";
import { check, loadConfig } from "./licences.mjs";
import { parseBounded } from "./guards.mjs";
import { readOwn } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

let failed = 0;
export const ok = (cond, what, more = "") => {
  console.log(`${cond ? "ok  " : "FAIL"} ${what}`);
  if (!cond) {
    failed++;
    if (more) console.log(more);
  }
};
// (the check's failures as it prints them, one a config's fault throws too, for mend.mjs's `mended` to read: each says its mend)
export const asOutput = (failures) =>
  failures.map((m) => `FAIL: ${m.replace(/^threw: /u, "")}`).join("\n");
export const done = () => process.exit(failed ? 1 : 0);

export const PROJECT = {
  "licences.json": JSON.stringify({
    ships: [],
    audit: "audit.json",
    scan: { served: ["site/"], tools: ["site/tools/"], skip: ["docs/"] },
  }),
  "audit.json": JSON.stringify({
    entries: [
      { name: "actions/checkout", kind: "action", licence: "MIT" },
      { name: "mossgrip-cli", version: "1.2.3", licence: "MIT" },
      {
        name: "Mossface",
        kind: "font",
        licence: "OFL-1.1",
        ships: true,
        files: ["site/fonts/mossface.woff2"],
        notice: "Mossface, OFL 1.1.",
      },
      {
        name: "Bark sounds",
        kind: "asset",
        licence: "CC0-1.0",
        ships: true,
        files: ["site/audio/"],
        notice: "Bark sounds, CC0 1.0.",
      },
      {
        name: "The icons",
        kind: "own",
        licence: "LicenseRef-Owner",
        ships: true,
        files: ["site/icon.png"],
      },
      { name: "site/tools/lichen.js", licence: "GPL-3.0-only" },
    ],
  }),
  ".github/workflows/ci.yml": [
    "jobs:",
    "  a:",
    "    steps:",
    "      - uses: actions/checkout@v7",
    "      # - uses: mossgrip/setup-moss@v1, a comment",
    "  b:",
    `    uses: ${CORE}/.github/workflows/copies.yml@0123456789abcdef0123456789abcdef01234567`,
    "  c:",
    "    uses: ./.github/workflows/local.yml",
    "",
  ].join("\n"),
  "scripts/setup.sh":
    "npm install -g mossgrip-cli@1.2.3\nnpx --no-install vitest run\n# npm install mossgrip-widgets, a comment, fetches nothing\nnpm ci\n",
  "site/index.html": "<!doctype html><title>Bark</title>\n",
  "site/fonts/mossface.woff2": "",
  "site/audio/bark-1.m4a": "",
  "site/icon.png": "",
  "site/tools/lichen.js": "/*! lichen v1 | GPL-3.0 */\nexport const l = 1;\n",
  "docs/picture.png": "",
};

/** A fresh copy of the project, changed by `change(dir)`, and the check's failures on it (or the error it throws); with
 *  `before`, the project changed by it is committed first as the pull request's base. */
export function run(change = () => {}, before = null) {
  // (the project is a folder inside the scratch folder, which holds the owner file beside it, so the check reads none)
  const scratch = scratchDir("licences-test-"),
    dir = path.join(scratch, "project");
  fs.mkdirSync(dir);
  try {
    for (const [f, text] of Object.entries(PROJECT)) {
      fs.mkdirSync(path.join(dir, path.dirname(f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), text);
    }
    gitExec(["init", "-q"], { cwd: dir });
    if (before) {
      before(dir);
      gitExec(["add", "-A"], { cwd: dir });
      gitExec(
        [
          "-c",
          "user.name=Moss",
          "-c",
          "user.email=moss@example.invalid",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-qm",
          "base",
        ],
        { cwd: dir },
      );
    }
    change(dir);
    gitExec(["add", "-A"], { cwd: dir });
    const { failures, reports } = check(
      loadConfig(path.join(dir, "licences.json")),
      dir,
      before ? "HEAD" : null,
    );
    return Object.assign(failures, { reports }); // (the reports ride on the list, for a test that reads them)
  } catch (e) {
    return [`threw: ${e.message}`];
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
export const write = (f, text) => (dir) => {
  fs.mkdirSync(path.join(dir, path.dirname(f)), { recursive: true });
  fs.writeFileSync(path.join(dir, f), text);
};
export const append = (f, text) => (dir) => fs.appendFileSync(path.join(dir, f), text);
export const json = (f, edit) => (dir) => {
  const p = path.join(dir, f),
    j = parseBounded(readOwn(p, { root: dir }));
  edit(j);
  fs.writeFileSync(p, JSON.stringify(j));
};
export const entry = (e) => json("audit.json", (j) => j.entries.push(e));
export const LOCK = (license) => (dir) => {
  write(
    "package.json",
    JSON.stringify({ name: "bark", dependencies: { "mossgrip-lib": "1.0.0" } }),
  )(dir);
  write(
    "package-lock.json",
    JSON.stringify({
      name: "bark",
      lockfileVersion: 3,
      packages: {
        "": { name: "bark", dependencies: { "mossgrip-lib": "1.0.0" } },
        "node_modules/mossgrip-lib": {
          version: "1.0.0",
          resolved: "https://registry.npmjs.org/mossgrip-lib/-/mossgrip-lib-1.0.0.tgz",
          license,
        },
      },
    }),
  )(dir);
  json("licences.json", (j) => {
    j.lockfiles = ["package-lock.json"];
  })(dir);
};
export const handAudited = (f) => entry({ name: "Moss tools", licence: "MIT", files: [f] });
