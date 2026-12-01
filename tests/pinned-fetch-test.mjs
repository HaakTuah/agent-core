// Checks that each fetch of a pinned release from github.com, of GitHub's signing key, and of Node's package from the npm
// registry, tries again on a passing fault of the host's, whatever the answer (#1881, #1884, #1893): the curl of each
// such fetch, read from scripts/test-downloads.sh, scripts/workflow-tools.sh, scripts/lychee.sh, scripts/node.sh and the
// steps "Fetch Betterleaks" and "Look for personal addresses in commits" of .github/workflows/personal-terms.yml, is run
// with its own options against a server on this machine's loopback that stands in for the host. An answer 618 once and
// the file after is fetched; the file at once is fetched; an answer 618 every time still fails, after the tries its
// options give, which end inside the time its file is given (BOUND), a stalled try among them. The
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

// (each curl that fetches a release from github.com, or Node's package from the npm registry, its options those written
// before its `-o`; an option that is not a plain flag, number or `=https` is refused, so the test runs nothing but curl's
// own options, node.sh's `$retry_all` read as the --retry-all-errors it holds where its curl knows it, as the curl here
// does (tests/hostile-packages-test.mjs holds the other side). BOUND is the seconds each file's fetch is given: the five
// minutes of the workflows' steps, and for node.sh, which a project's cloud set-up runs with no step around it, the 600
// its one try had before #1893)
const BOUND = { "scripts/test-downloads.sh": 300, "scripts/workflow-tools.sh": 300, "scripts/lychee.sh": 300, ".github/workflows/personal-terms.yml": 300, "scripts/node.sh": 600 };
const fetches = Object.keys(BOUND).flatMap(file => [...fs.readFileSync(path.join(root, file), "utf8").matchAll(/\bcurl ([^\n]*?) -o \S+[ \\\n]+"https:\/\/(github\.com|registry\.npmjs\.org)\/(?:[^"]*\/releases\/download\/|web-flow\.gpg"|node-linux-)/gu)]
  .map(m => ({ file, host: m[2], options: m[1].trim().split(/\s+/u).map(o => o === "$retry_all" ? "--retry-all-errors" : o) })));
ok(fetches.length === 7, "seven fetches are found: from github.com, Betterleaks' in the tests' set-up and in the personal-terms check, actionlint's, ShellCheck's, lychee's, and GitHub's signing key's in the personal-terms check (#1884); and Node's from the npm registry in node.sh (#1893)",
  `${JSON.stringify(fetches.map(f => f.file))}\nMend: where a fetch moved or was added, name its file in BOUND of tests/pinned-fetch-test.mjs and the count here`);
const plain = fetches.filter(f => f.options.every(o => /^(?:-[A-Za-z]+|--[a-z-]+|=https|\d+)$/u.test(o)));
ok(plain.length === fetches.length, "each fetch's options are curl's plain flags and numbers", JSON.stringify(fetches.map(f => f.options)));
// (a try lasts at most --max-time, and none starts once --retry-max-time has passed, so the two together bound the fetch;
// curl takes no other bound on its tries, and a fetch with neither keeps trying past its step's time. A first try that
// stalls until --max-time cuts it is tried again only where --retry-max-time is the longer: checked here from the
// options, since a live stall would cost a whole --max-time a fetch)
const option = (f, name) => Number(f.options[f.options.indexOf(name) + 1] || NaN);
for (const f of plain) {
  ok(option(f, "--max-time") + option(f, "--retry-max-time") < BOUND[f.file], `this fetch's tries end inside ${BOUND[f.file]} s: ${f.file} (${f.options.join(" ")})`,
    `Mend: give that fetch a --max-time and a --retry-max-time that add up to less than ${BOUND[f.file]} seconds (#1881)`);
  ok(option(f, "--retry-max-time") > option(f, "--max-time"), `a try of this fetch that stalls until its --max-time is still tried again: ${f.file} (${f.options.join(" ")})`,
    `Mend: give that fetch a --retry-max-time longer than its --max-time, the two still under ${BOUND[f.file]} seconds together (#1881)`);
}

const tools = ["curl", "openssl"].filter(t => { try { execFileSync(t, ["--version"], { stdio: "ignore" }); return false; } catch { try { execFileSync(t, ["version"], { stdio: "ignore" }); return false; } catch { return true; } } });
if (tools.length) {
  ok(false, "curl and OpenSSL are here to run the fetches", `missing: ${tools.join(", ")}\nMend: run this test where both are installed, as the Linux runners have them`);
  process.exit(1);
}

const tmp = scratchDir("pinned-fetch-");
const key = path.join(tmp, "key.pem"), cert = path.join(tmp, "cert.pem");
// (a certificate for the two hosts made for this run alone, trusted only by the curl this test starts, and removed with it)
execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", key, "-out", cert,
  "-days", "1", "-subj", "/CN=github.com", "-addext", "subjectAltName=DNS:github.com,DNS:registry.npmjs.org"], { stdio: "ignore" });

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
  execFile("curl", [...fetch.options, "--noproxy", "*", "--resolve", `${fetch.host}:${port}:127.0.0.1`, "--cacert", cert, "-o", out, `https://${fetch.host}:${port}${url}`],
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

// pip's downloads of the wheels .packages/requirements.txt pins (#1884, #1893): pip tries again on a few answers alone,
// so each script that runs it, scripts/test-downloads.sh (wheels), scripts/workflow-tools.sh (zizmor) and
// scripts/install.mjs (pypi, the code scan's install), runs it once more where it fails. Each script, copied beside a
// requirements file of its own (install.mjs with the scripts it imports), is run against a package index on the
// loopback that answers 618 to its first request and the wheel after, the wheel at once, 618 every time, or a wheel
// whose bytes differ from the SHA-256 its link and the requirements file name; the wheel is one the test makes, named
// zizmor, its SHA-256 required as the core's is. workflow-tools.sh's curl, which fetches actionlint and ShellCheck, is a
// stand-in that fails at once, noting each call, so nothing else is reached and its two fetches are seen to come before
// pip's.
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
// (the wheel with one byte more at its end, which its SHA-256 no longer names)
const wrongBytes = Buffer.concat([wheelBytes, Buffer.from("\n")]);
const stub = path.join(tmp, "bin");
fs.mkdirSync(stub);
fs.writeFileSync(path.join(stub, "curl"), "#!/bin/sh\necho >> \"$RUNNER_TEMP/curled\"\nexit 7\n", { mode: 0o755 });

// (what the index answers, by the path's first part as above, `wrong` the wheel that differs from its SHA-256, and `late`
// as `once`, to a shell script started with bash's SECONDS at 60, as though its step's first minute had passed, after
// which test-downloads.sh tries no more and workflow-tools.sh, nothing following zizmor, tries again, and `slow` the page a byte a second, never idle as long as pip's --timeout, to a shell script
// started with SECONDS at 260, its step's time all but spent, for a minute at most (#1893); each run's requests for the
// package's page counted, the curl calls noted before its first, and the bytes the slow page sent before pip let it go)
const pages = new Map(), curledFirst = new Map(), dripped = new Map(), folders = new Map();
const pypi = http.createServer((req, res) => {
  const [, kind, id] = req.url.split("/"), at = `/${kind}/${id}`, page = req.url === `${at}/simple/zizmor/`;
  const n = (pages.get(at) ?? 0) + (page ? 1 : 0);
  pages.set(at, n);
  // (the run's folder from the test's own map, never from the request's path)
  if (folders.has(at) && !curledFirst.has(at)) curledFirst.set(at, fs.readFileSync(path.join(folders.get(at), "curled"), { encoding: "utf8", flag: "a+" }).length);
  if (kind === "never" || ((kind === "once" || kind === "late") && n === 1)) { res.writeHead(618); res.end(); return; }
  if (kind === "slow") {
    res.writeHead(200, { "content-type": "text/html" });
    const drip = setInterval(() => { res.write(" "); dripped.set(at, (dripped.get(at) ?? 0) + 1); }, 1000), stop = () => { clearInterval(drip); res.end(); };
    res.on("close", stop); setTimeout(stop, 60_000); return;
  }
  // (the link is relative to the page, so nothing of the request is written into it)
  if (page) { res.writeHead(200, { "content-type": "text/html" }); res.end(`<a href="../../files/${WHEEL}#sha256=${wheelSum}">${WHEEL}</a>\n`); return; }
  if (req.url === `${at}/files/${WHEEL}`) { res.writeHead(200, { "content-type": "application/octet-stream" }); res.end(kind === "wrong" ? wrongBytes : wheelBytes); return; }
  res.writeHead(404); res.end();
});
await new Promise(resolve => pypi.listen(0, "127.0.0.1", resolve));
const pypiPort = pypi.address().port;

// (install.mjs is copied with the core's scripts it imports, found from its own import lines)
const imports = (file, seen = new Set()) => {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const m of fs.readFileSync(path.join(root, "scripts", file), "utf8").matchAll(/^import [^;]*?from "\.\/([\w.-]+\.mjs)";$/gmu)) imports(m[1], seen);
  return seen;
};
// (what each prints for the file it fetched, read from its standard output)
const printed = (stdout, name) => stdout.match(new RegExp(`^${name}=(.+)$`, "mu"))?.[1];
const SCRIPTS = [{ script: "test-downloads.sh", timed: ["late", "slow"], said: "were not fetched", files: ["test-downloads.sh", "unnamed.sh"], run: at => ["bash", [path.join(at, "scripts/test-downloads.sh"), "wheels"]],
  got: (at, stdout) => { const d = printed(stdout, "CORE_WHEELS"); return Boolean(d) && fs.existsSync(path.join(d, WHEEL)); } },
{ script: "workflow-tools.sh", timed: ["late", "slow", "spent"], said: "zizmor is not fetched", files: ["workflow-tools.sh", "unnamed.sh"], run: at => ["bash", [path.join(at, "scripts/workflow-tools.sh")]],
  got: (at, stdout) => { const z = printed(stdout, "ZIZMOR"); return Boolean(z) && fs.existsSync(z); } },
{ script: "install.mjs", files: [...imports("install.mjs")], run: at => [process.execPath, [path.join(at, "scripts/install.mjs"), "pypi"]],
  got: at => fs.existsSync(path.join(at, ".packages/pypi/bin/zizmor")) }];
// (bash's SECONDS at a timed case's start: `late` a minute gone, `slow` all but 20 s of the 280 its pip runs are given gone, and
// `spent` all of the 280 s its pip runs are given gone, as though the tools before zizmor had used them)
const STARTS = { late: "60", slow: "260", spent: "280" };
const pip = (s, i, kind) => new Promise(resolve => {
  const at = path.join(tmp, `pip-${i}-${kind}`), url = `/${kind}/pip-${i}`;
  folders.set(url, at);
  fs.mkdirSync(path.join(at, "scripts"), { recursive: true }); fs.mkdirSync(path.join(at, ".packages"));
  for (const file of s.files) fs.copyFileSync(path.join(root, "scripts", file), path.join(at, "scripts", file));
  fs.writeFileSync(path.join(at, ".packages", "requirements.txt"), `zizmor==1.0 \\\n    --hash=sha256:${wheelSum}\n`);
  const [command, args] = s.run(at);
  execFile(command, args, { cwd: at, env: { PATH: `${stub}${path.delimiter}${process.env.PATH}`, HOME: at, RUNNER_TEMP: at, ...(STARTS[kind] ? { SECONDS: STARTS[kind] } : {}),
    PIP_INDEX_URL: `http://127.0.0.1:${pypiPort}${url}/simple`, PIP_TRUSTED_HOST: "127.0.0.1", PIP_CONFIG_FILE: os.devnull } }, (error, stdout, stderr) =>
    resolve({ s, kind, code: error ? error.code : 0, stderr, got: s.got(at, stdout), tries: pages.get(url) ?? 0, curled: curledFirst.get(url),
      dripped: dripped.get(url) ?? 0 }));
});
// (the slow cases run once the rest have ended, so that the others' start-up does not spend their 20 s before pip's first
// request)
const pipCases = SCRIPTS.flatMap((s, i) => ["once", "at-once", "never", "wrong", ...(s.timed ?? [])].map(kind => ({ s, i, kind })));
const runAll = cases => Promise.all(cases.map(c => pip(c.s, c.i, c.kind)));
const pipResults = [...await runAll(pipCases.filter(c => c.kind !== "slow")), ...await runAll(pipCases.filter(c => c.kind === "slow"))];
pypi.close();

for (const r of pipResults) {
  const detail = `exit ${r.code}, ${r.tries} requests for the package's page\n${r.stderr.split("\n").slice(-12).join("\n")}`;
  if (r.kind === "never") ok(!r.got && r.tries === 2, `an answer 618 every time still leaves pip's download unfetched, after one try more and no more: scripts/${r.s.script}`, detail);
  else if (r.kind === "late" && r.s.script === "workflow-tools.sh") ok(r.got && r.tries === 2, "zizmor's install that fails once is tried again even where the tools before it took the step's first minute, nothing following it in the step: scripts/workflow-tools.sh",
    `${detail}\nMend: give zizmor's second try no mark of a minute in scripts/workflow-tools.sh, bash's SECONDS counting the tools' fetches before it (#1893)`);
  else if (r.kind === "spent") ok(!r.got && r.tries === 0 && r.stderr.includes("the step's time was spent on the tools before it"), "zizmor's install is not started, and the script says so, where the tools before it spent the step's time: scripts/workflow-tools.sh",
    `${detail}\nMend: where bash's SECONDS has reached 280, have scripts/workflow-tools.sh say the step's time was spent on the tools before zizmor, pip never run (#1893)`);
  else if (r.kind === "late") ok(!r.got && r.tries === 1, `pip's download that fails once the step's first minute has passed is not tried again, leaving the step's time to what follows: scripts/${r.s.script}`,
    `${detail}\nMend: run pip's second try only while bash's SECONDS is under 60 (#1893)`);
  else if (r.kind === "slow") ok(r.code === 0 && !r.got && r.tries === 1 && r.dripped < 40 && r.stderr.includes(r.s.said), `pip's download whose answer trickles is cut off within the step's time left, and the script still says so: scripts/${r.s.script}`,
    `${detail}, ${r.dripped} bytes of a byte a second\nMend: run pip within the step's five minutes less 20 s, less bash's SECONDS, by coreutils' timeout (#1893)`);
  else if (r.kind === "wrong") ok(!r.got && r.tries >= 1 && r.tries <= 2, `a wheel that differs from its SHA-256 is never taken, nor tried more than twice: scripts/${r.s.script}`,
    `${detail}\nMend: keep --require-hashes on that pip, with the requirements file's SHA-256 for each wheel (floor topic dependencies)`);
  else ok(r.got && r.tries === (r.kind === "once" ? 2 : 1), `${r.kind === "once" ? "an answer 618 once, then the wheel," : "the wheel at once"} is fetched by pip, its SHA-256 required: scripts/${r.s.script}`,
    `${detail}\nMend: where pip's download fails, have the script run it once more, the hashes still required (#1884)`);
  if (r.s.script === "workflow-tools.sh" && r.kind === "at-once") ok(r.curled === 2, "workflow-tools.sh fetches actionlint and ShellCheck before zizmor, so that a slow PyPI costs zizmor alone",
    `${r.curled} curl calls before pip's first request\nMend: keep zizmor's install last in scripts/workflow-tools.sh, and actionlint's and ShellCheck's blocks in subshells that a system with no pin ends alone (#1893)`);
}

process.exit(failed ? 1 : 0);
