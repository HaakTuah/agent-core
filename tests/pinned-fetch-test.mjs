// Checks that each fetch of a pinned release from github.com tries again on a passing fault of the host's, whatever the
// answer (#1881): the curl of each such fetch, read from scripts/test-downloads.sh, scripts/workflow-tools.sh,
// scripts/lychee.sh and the step "Fetch Betterleaks" of .github/workflows/personal-terms.yml, is run with its own options
// against a server on this machine's loopback that stands in for github.com. An answer 618 once and the file after is
// fetched; the file at once is fetched; an answer 618 every time still fails, after the tries its options give, which
// end inside 300 s, a stalled try among them. The
// SHA-256 each fetch then checks is the scripts' own and not tested here. On Linux (tests/parts.json), with curl and
// OpenSSL, which makes the server's certificate as the test runs; no other network is reached.
//
//   node tests/pinned-fetch-test.mjs
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scratchDir } from "../scripts/scratch-core.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0;
const ok = (cond, what, detail = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${what}${cond || !detail ? "" : `\n     ${String(detail).slice(0, 1200)}`}`); if (!cond) failed++; };

// (each curl that fetches a release from github.com, its options those written before its `-o`; an option that is not
// a plain flag, number or `=https` is refused, so the test runs nothing but curl's own options)
const FILES = ["scripts/test-downloads.sh", "scripts/workflow-tools.sh", "scripts/lychee.sh", ".github/workflows/personal-terms.yml"];
const fetches = FILES.flatMap(file => [...fs.readFileSync(path.join(root, file), "utf8").matchAll(/\bcurl ([^\n]*?) -o \S+[ \\\n]+"https:\/\/github\.com\/[^"]*\/releases\/download\//gu)]
  .map(m => ({ file, options: m[1].trim().split(/\s+/u) })));
ok(fetches.length === 5, "five fetches of a pinned release are found: Betterleaks' in the tests' set-up and in the personal-terms check, actionlint's, ShellCheck's and lychee's",
  `${JSON.stringify(fetches.map(f => f.file))}\nMend: where a fetch moved or was added, name its file in FILES of tests/pinned-fetch-test.mjs and the count here`);
const plain = fetches.filter(f => f.options.every(o => /^(?:-[A-Za-z]+|--[a-z-]+|=https|\d+)$/u.test(o)));
ok(plain.length === fetches.length, "each fetch's options are curl's plain flags and numbers", JSON.stringify(fetches.map(f => f.options)));
// (a try lasts at most --max-time, and none starts once --retry-max-time has passed, so the two together bound the fetch;
// curl takes no other bound on its tries, and a fetch with neither keeps trying past its step's time. A first try that
// stalls until --max-time cuts it is tried again only where --retry-max-time is the longer: checked here from the
// options, since a live stall would cost a whole --max-time a fetch)
const option = (f, name) => Number(f.options[f.options.indexOf(name) + 1] || NaN);
for (const f of plain) {
  ok(option(f, "--max-time") + option(f, "--retry-max-time") < 300, `this fetch's tries end inside 300 s: ${f.file} (${f.options.join(" ")})`,
    "Mend: give that fetch a --max-time and a --retry-max-time that add up to less than 300 seconds (#1881)");
  ok(option(f, "--retry-max-time") > option(f, "--max-time"), `a try of this fetch that stalls until its --max-time is still tried again: ${f.file} (${f.options.join(" ")})`,
    "Mend: give that fetch a --retry-max-time longer than its --max-time, the two still under 300 seconds together (#1881)");
}

const tools = ["curl", "openssl"].filter(t => { try { execFileSync(t, ["--version"], { stdio: "ignore" }); return false; } catch { try { execFileSync(t, ["version"], { stdio: "ignore" }); return false; } catch { return true; } } });
if (tools.length) {
  ok(false, "curl and OpenSSL are here to run the fetches", `missing: ${tools.join(", ")}\nMend: run this test where both are installed, as the Linux runners have them`);
  process.exit(1);
}

const tmp = scratchDir("pinned-fetch-");
const key = path.join(tmp, "key.pem"), cert = path.join(tmp, "cert.pem");
// (a certificate for github.com made for this run alone, trusted only by the curl this test starts, and removed with it)
execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", key, "-out", cert,
  "-days", "1", "-subj", "/CN=github.com", "-addext", "subjectAltName=DNS:github.com"], { stdio: "ignore" });

// (what the server answers, by the path's first part: `once` 618 to its first request and the file after, `never` 618
// every time, anything else the file at once; each path's requests counted)
const BODY = "the release's archive\n", asked = new Map();
const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
  const n = (asked.get(req.url) ?? 0) + 1, kind = req.url.split("/")[1];
  asked.set(req.url, n);
  if (kind === "never" || (kind === "once" && n === 1)) { res.writeHead(618); res.end(); return; }
  res.writeHead(200, { "content-type": "application/octet-stream" }); res.end(BODY);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;

const run = (fetch, i, kind) => new Promise(resolve => {
  const out = path.join(tmp, `${i}-${kind}`), url = `/${kind}/${i}/releases/download/v1/archive`;
  execFile("curl", [...fetch.options, "--noproxy", "*", "--resolve", `github.com:${port}:127.0.0.1`, "--cacert", cert, "-o", out, `https://github.com:${port}${url}`],
    { env: { PATH: process.env.PATH, HOME: tmp } }, (error, _stdout, stderr) =>
      resolve({ fetch, kind, code: error ? error.code : 0, stderr, got: fs.existsSync(out) ? fs.readFileSync(out, "utf8") : null, tries: asked.get(url) ?? 0 }));
});
const results = await Promise.all(plain.flatMap((f, i) => ["once", "at-once", "never"].map(kind => run(f, i, kind))));
server.close();

const where = r => `${r.fetch.file} (${r.fetch.options.join(" ")})`;
for (const r of results) {
  if (r.kind === "never") {
    const retries = Number(r.fetch.options[r.fetch.options.indexOf("--retry") + 1]);
    ok(r.code !== 0 && r.got !== BODY && r.tries === retries + 1, `an answer 618 every time still fails, after its ${retries} tries again and no more: ${where(r)}`,
      `exit ${r.code}, ${r.tries} requests\n${r.stderr}`);
  } else {
    ok(r.code === 0 && r.got === BODY, `${r.kind === "once" ? "an answer 618 once, then the file," : "the file at once"} is fetched: ${where(r)}`,
      `exit ${r.code}, ${r.tries} requests\n${r.stderr}\nMend: give that fetch --retry-all-errors beside --retry, so that any failed answer is tried again, bounded by --retry-max-time inside its step's time (#1881)`);
  }
}

process.exit(failed ? 1 : 0);
