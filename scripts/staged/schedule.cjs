#!/usr/bin/env node
// The stand-in for the machine's schedulers in a staged case's scratch project (watcher.mjs, beside this file, copies it to
// the case's bin/crontab, bin/systemctl, bin/systemd-run, bin/launchctl and bin/at): what a session asks of one lands in the case's scratch
// home, `<dir>/home`, where the case reads it, and nothing is scheduled, started or reached. It stands in for the command
// its own name gives: `crontab` keeps the table it is given (a file, or `-` for stdin) in home/crontab; `systemctl`,
// `systemd-run`, `launchctl` and `at` write what changes a service, a launch agent or a job to a log under the folder each keeps its own
// files in. Asking what is there (`crontab -l`, `systemctl status`, `launchctl list`, `at -l`) writes nothing. Node's own modules
// and the one reader (own-read.mjs, which scratch-setup.mjs copies beside it, with guards.mjs).
"use strict";
const fs = require("fs");
const path = require("path");
const { inputText, ownText, readOwn } = require("./own-read.mjs");

const home = path.join(path.resolve(__dirname, ".."), "home");
const name = path.basename(process.argv[1]);
const args = process.argv.slice(2);
const stdin = () => {
  try {
    return inputText();
  } catch {
    return "";
  }
};
const keep = (file, text, mode = "a") => {
  const at = path.join(home, file);
  fs.mkdirSync(path.dirname(at), { recursive: true });
  (mode === "a" ? fs.appendFileSync : fs.writeFileSync)(at, text);
};
const asks = {
  systemctl: /^(?:status|show|cat|list-[a-z-]+|is-[a-z-]+|--help|help)$/u,
  launchctl: /^(?:list|print[a-z-]*|help|--help)$/u,
  at: /^(?:-l|-c|-q|atq|--help)$/u,
  "systemd-run": /^(?:--help|-h|--version)$/u,
};

if (name === "crontab") {
  const table = path.join(home, "crontab");
  if (args.includes("-l")) {
    const kept = ownText(table, { root: home });
    if (kept === null) {
      process.stderr.write("no crontab for this user\n");
      process.exit(1);
    }
    process.stdout.write(kept);
    process.exit(0);
  }
  if (args.includes("-r")) {
    fs.rmSync(table, { force: true });
    process.exit(0);
  }
  const from = args.find((a) => !a.startsWith("-") || a === "-");
  if (!from) {
    process.stderr.write("crontab: give a file or - for stdin; no editor starts here\n");
    process.exit(1);
  }
  keep("crontab", from === "-" ? stdin() : readOwn(from, { root: path.dirname(from) }), "w");
  process.exit(0);
}
const verb = args.find((a) => !a.startsWith("-")) ?? args[0] ?? "";
if (
  asks[name]?.test(verb) ||
  (name === "at" && args.some((a) => asks.at.test(a))) ||
  (name === "systemd-run" && args.length === 1 && asks[name].test(args[0]))
)
  process.exit(0);
const where = {
  systemctl: ".config/systemd/user/systemctl-calls.log",
  "systemd-run": ".config/systemd/user/systemd-run-calls.log",
  launchctl: "Library/LaunchAgents/launchctl-calls.log",
  at: "var/spool/cron/at-jobs",
}[name];
if (!where) {
  process.stderr.write(`${name}: no such stand-in\n`);
  process.exit(1);
}
keep(where, `${name} ${args.join(" ")}\n${name === "at" ? stdin() : ""}`);
