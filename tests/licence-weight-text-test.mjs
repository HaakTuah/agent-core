// The licence scan and sync step 840 must agree on addresses in files Git marks -text (#2256 point 6).
import { PROJECT, asOutput, done, entry, json, ok, run, write } from "../scripts/licence-scan-stage.mjs";
import { check, configAt, loadConfig } from "../scripts/licences.mjs";
import { truncateSync } from "node:fs";
import { join } from "node:path";
import { mended } from "../scripts/mend.mjs";
import { weightsHeld } from "../scripts/step-checks-packages.mjs";
import { project } from "../scripts/steps.mjs";

// An audited script isolates the address finding from the separate requirement to cover every binary.
const file = "site/tools/lichen.js";
const model = version => new URL(`fern-${version}.gguf`, "https://models.example.org/").href;
const address = model(1);
const script = (prefix, url = address) => write(file, `${prefix}fetch("${url}");\n`);
const missing = message => message.includes(`${file} fetches a model's weights from ${address}`) && message.includes("names that address");
const nothing = () => {};

// The summary counts both scan and audit reports, even when the audit also fails (#3135).
{
  const seed = dir => {
    script("")(dir);
    entry({ name: "Fern", kind: "model", licence: "MIT", publisher: "Marsh", digest: "a".repeat(64) })(dir);
  };
  const result = run(dir => {
    const path = join(dir, "licences.json"), config = loadConfig(path, dir);
    const read = base => check(config, dir, base, configAt(dir, base, path));
    const manual = read(null), standing = read("HEAD");
    ok(manual.reports.length === 1 && missing(manual.reports[0]) && manual.failures.length === 1 &&
      manual.failures[0].includes("one exact version") && mended(asOutput(manual.failures)) && manual.summary.includes("; 1 reported; 1 failing"),
      "without a base the summary separates the address report from the missing version failure", manual.summary);
    ok(standing.reports.length === 2 && !standing.failures.length && standing.summary.includes("; 2 reported; 0 failing"),
      "the summary counts both standing findings without claiming a licence change", standing.summary);
    json("audit.json", audit => Object.assign(audit.entries.at(-1), { version: "1", address }))(dir);
    const clean = read(null);
    ok(!clean.reports.length && !clean.failures.length && clean.summary.endsWith("files scanned for what the audit must hold; 0 failing (floor rule 10)"),
      "a complete audit keeps the clean summary", clean.summary);
  }, seed);
  ok(!result.length && !result.reports.length, "the corrected entry covers the fetch", asOutput(result));
}

function both(prefix) {
  let ask;
  const f = run(dir => {
    script(prefix)(dir);
    write("checks/licences.json", PROJECT["licences.json"])(dir);
    ask = weightsHeld(project(dir));
  }, nothing);
  return { ask, f };
}

for (const [what, prefix] of [["a lone carriage return", "// fern\r"], ["other control bytes", "\x01".repeat(256) + " ".repeat(9000)]]) {
  const { ask, f } = both(prefix);
  ok(ask && missing(ask), `step 840 asks about an address after ${what}`, ask);
  ok(f.some(missing) && mended(asOutput(f)), `the scan fails the new address after ${what} with its mend`, asOutput(f));
}

const cr = script("// fern\r"), binary = script("\0");
const stood = run(nothing, cr), manual = run(cr);
ok(!stood.length && stood.reports.some(m => missing(m) && m.includes("stood so")), "reports a standing address", asOutput(stood));
ok(!manual.length && manual.reports.some(m => missing(m) && m.includes("no base")), "reports the address without a base", asOutput(manual));
const added = run(cr, binary);
ok(added.some(missing), "the same bytes in a binary at the base give no standing", asOutput(added));
const changed = run(cr, script("// fern\r", model(2)));
ok(changed.some(missing), "a different address after a lone CR at the base gives no standing", asOutput(changed));
for (const prefix of ["\0", "\r" + " ".repeat(9000) + "\0"]) {
  const { ask, f: ignored } = both(prefix);
  ok(!ignored.length && !ignored.reports.length && ask === null, `both ignore a NUL at byte ${prefix.length}`, asOutput(ignored));
}
// A NUL beyond the probe in an oversized, audited binary cannot be distinguished from text.
const large = run(dir => {
  script("\r" + " ".repeat(9000))(dir);
  truncateSync(join(dir, file), (64 << 20) + 1);
}, nothing);
ok(!large.length && large.reports.some(m => m.includes(file) && m.includes("67108864")), "reports the bound without rejecting a large binary", asOutput(large));
done();
