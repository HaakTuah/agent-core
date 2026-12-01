// Checks that each fetch of a pinned release from github.com, and of GitHub's signing key, tries again on a passing fault
// of the host's, whatever the answer (#1881, #1884): the curl of each such fetch, read from scripts/test-downloads.sh,
// scripts/workflow-tools.sh, scripts/lychee.sh and the steps "Fetch Betterleaks" and "Look for personal addresses in
// commits" of .github/workflows/personal-terms.yml, is run with its own options
// against a server on this machine's loopback that stands in for github.com. An answer 618 once and the file after is
// fetched; the file at once is fetched; an answer 618 every time still fails, after the tries its options give, which
// end inside 300 s, a stalled try among them. The
// SHA-256 each fetch then checks is the scripts' own and not tested here. Then pip's downloads, as said below. On Linux
// (tests/parts.json), with curl, OpenSSL, which makes the server's certificate as the test runs, and Python's pip; no
// other network is reached.
//
//   node tests/pinned-fetch-test.mjs
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scratchDir } from "../scripts/scratch-core.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0;
const ok = (cond, what, detail = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${what}${cond || !detail ? "" : `\n     ${String(detail).slice(0, 1200)}`}`); if (!cond) failed++; };

// (each curl that fetches a release from github.com, its options those written before its `-o`; an option that is not
// a plain flag, number or `=https` is refused, so the test runs nothing but curl's own options)
const FILES = ["scripts/test-downloads.sh", "scripts/workflow-tools.sh", "scripts/lychee.sh", ".github/workflows/personal-terms.yml"];
const fetches = FILES.flatMap(file => [...fs.readFileSync(path.join(root, file), "utf8").matchAll(/\bcurl ([^\n]*?) -o \S+[ \\\n]+"https:\/\/github\.com\/(?:[^"]*\/releases\/download\/|web-flow\.gpg")/gu)]
  .map(m => ({ file, options: m[1].trim().split(/\s+/u) })));
ok(fetches.length === 6, "six fetches from github.com are found: Betterleaks' in the tests' set-up and in the personal-terms check, actionlint's, ShellCheck's, lychee's, and GitHub's signing key's in the personal-terms check (#1884)",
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

// pip's downloads of the wheels .packages/requirements.txt pins (#1884): pip tries again on a few answers alone, so each
// script that runs it, scripts/test-downloads.sh (wheels) and scripts/workflow-tools.sh (zizmor), runs it once more where
// it fails. Each script, copied beside a requirements file of its own, is run against a package index on the loopback
// that answers 618 to its first request and the wheel after, the wheel at once, or 618 every time; the wheel is one the
// test makes, named zizmor, its SHA-256 required as the core's is. workflow-tools.sh's curl, which fetches actionlint
// and ShellCheck, is a stand-in that fails at once, so nothing else is reached.
const python = ["python3", "-I"];
const WHEEL = "zizmor-1.0-py3-none-any.whl", wheel = path.join(tmp, WHEEL);
execFileSync(python[0], [...python.slice(1), "-c", `import sys, zipfile
files = {"zizmor-1.0.dist-info/METADATA": "Metadata-Version: 2.1\\nName: zizmor\\nVersion: 1.0\\n",
  "zizmor-1.0.dist-info/WHEEL": "Wheel-Version: 1.0\\nGenerator: a test\\nRoot-Is-Purelib: true\\nTag: py3-none-any\\n",
  "zizmor-1.0.data/scripts/zizmor": "#!/bin/sh\\n"}
files["zizmor-1.0.dist-info/RECORD"] = "".join(name + ",,\\n" for name in [*files, "zizmor-1.0.dist-info/RECORD"])
with zipfile.ZipFile(sys.argv[1], "w") as z:
  for name, text in files.items(): z.writestr(name, text)`, wheel], { stdio: "ignore" });
const wheelBytes = fs.readFileSync(wheel), wheelSum = createHash("sha256").update(wheelBytes).digest("hex");
const stub = path.join(tmp, "bin");
fs.mkdirSync(stub);
fs.writeFileSync(path.join(stub, "curl"), "#!/bin/sh\nexit 7\n", { mode: 0o755 });

// (what the index answers, by the path's first part as above; each run's requests for the package's page counted)
const pages = new Map();
const pypi = http.createServer((req, res) => {
  const [, kind, id] = req.url.split("/"), at = `/${kind}/${id}`, page = req.url === `${at}/simple/zizmor/`;
  const n = (pages.get(at) ?? 0) + (page ? 1 : 0);
  pages.set(at, n);
  if (kind === "never" || (kind === "once" && n === 1)) { res.writeHead(618); res.end(); return; }
  // (the link is relative to the page, so nothing of the request is written into it)
  if (page) { res.writeHead(200, { "content-type": "text/html" }); res.end(`<a href="../../files/${WHEEL}#sha256=${wheelSum}">${WHEEL}</a>\n`); return; }
  if (req.url === `${at}/files/${WHEEL}`) { res.writeHead(200, { "content-type": "application/octet-stream" }); res.end(wheelBytes); return; }
  res.writeHead(404); res.end();
});
await new Promise(resolve => pypi.listen(0, "127.0.0.1", resolve));
const pypiPort = pypi.address().port;

const SCRIPTS = [{ script: "test-downloads.sh", args: ["wheels"], line: "CORE_WHEELS", got: dir => path.join(dir, WHEEL) },
  { script: "workflow-tools.sh", args: [], line: "ZIZMOR", got: bin => bin }];
const pip = (s, i, kind) => new Promise(resolve => {
  const at = path.join(tmp, `pip-${i}-${kind}`), url = `/${kind}/pip-${i}`;
  fs.mkdirSync(path.join(at, "scripts"), { recursive: true }); fs.mkdirSync(path.join(at, ".packages"));
  for (const file of [s.script, "unnamed.sh"]) fs.copyFileSync(path.join(root, "scripts", file), path.join(at, "scripts", file));
  fs.writeFileSync(path.join(at, ".packages", "requirements.txt"), `zizmor==1.0 \\\n    --hash=sha256:${wheelSum}\n`);
  execFile("bash", [path.join(at, "scripts", s.script), ...s.args], { cwd: at, env: { PATH: `${stub}${path.delimiter}${process.env.PATH}`, HOME: at, RUNNER_TEMP: at,
    PIP_INDEX_URL: `http://127.0.0.1:${pypiPort}${url}/simple`, PIP_TRUSTED_HOST: "127.0.0.1", PIP_CONFIG_FILE: os.devnull } }, (error, stdout, stderr) => {
    const line = stdout.match(new RegExp(`^${s.line}=(.+)$`, "mu"));
    resolve({ s, kind, code: error ? error.code : 0, stderr, got: Boolean(line) && fs.existsSync(s.got(line[1])), tries: pages.get(url) ?? 0 });
  });
});
const pipResults = await Promise.all(SCRIPTS.flatMap((s, i) => ["once", "at-once", "never"].map(kind => pip(s, i, kind))));
pypi.close();

for (const r of pipResults) {
  const detail = `exit ${r.code}, ${r.tries} requests for the package's page\n${r.stderr.split("\n").slice(-12).join("\n")}`;
  if (r.kind === "never") ok(!r.got && r.tries === 2, `an answer 618 every time still leaves pip's download unfetched, after one try more and no more: scripts/${r.s.script}`, detail);
  else ok(r.got && r.tries === (r.kind === "once" ? 2 : 1), `${r.kind === "once" ? "an answer 618 once, then the wheel," : "the wheel at once"} is fetched by pip, its SHA-256 required: scripts/${r.s.script}`,
    `${detail}\nMend: where pip's download fails, have the script run it once more, the hashes still required (#1884)`);
}

process.exit(failed ? 1 : 0);
