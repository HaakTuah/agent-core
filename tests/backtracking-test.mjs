// Holds every pattern of the core's scripts to read any text in time in step with its length: none may have two repeats
// that can read the same run of one character in more than one way, side by side or one inside the other, which a
// pattern tries each way of before it gives up, so that a long run of that character takes time out of step with it
// (floor/topics/weaknesses.md, "A weakness fixed twice is fixed at its root"). Each pattern written in a script, as a
// literal or as `new RegExp` of a string, is found on the parser the core installs (parser.mjs) and read by scslre,
// the reader of patterns eslint-plugin-regexp's rule against such repeats runs, a devDependency of the core's lock file
// installed in the core's own repository alone, as tests/readers-test.mjs's references are. It reports what that rule
// does by default (its kinds "Trade" and "Self"). Nor may a pattern, tried from each start of a search as `exec`,
// `test`, `replace`, `split` and `match` try it, read from each on to the end of a text and find no match there, which
// costs time in step with the square of the text's length (#2086): its search is read on refa, the library of automata
// scslre reads by (searchOf() below), as scslre's own kind "Move" reads only a run of one character. A pattern built at
// run time from other text it cannot read, and counts. A pattern held here only because its text is bounded, or until
// the issue that mends it does, stands in LEFT below with why; one listed there that no longer stands fails, so the
// list only shrinks. (The list stands here, since tests/ holds the core's tests alone, #614.)
//
//   node tests/backtracking-test.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "../scripts/parser.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 4000)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const require = createRequire(path.join(root, ".packages", "package.json"));
let analyse, RegExpParser, visitRegExpAST, refa;
try { ({ analyse } = require("scslre")); ({ RegExpParser, visitRegExpAST } = require("@eslint-community/regexpp")); refa = require("refa"); }
catch (e) { console.error(`FAIL: the reader of patterns is not installed (${e.code ?? e.message}). Mend: run node scripts/install.mjs in the core's own repository, which installs it from .packages/package-lock.json, then run this again`); process.exit(1); }
const parser = await load();
const regexpParser = new RegExpParser();

// Each line terminator spelled as an escape, since a literal holds none; a backslash before one goes with it, as the
// escape matches what the backslash and the terminator matched.
const ESCAPED = { "\n": "\\n", "\r": "\\r", "\u2028": "\\u2028", "\u2029": "\\u2029" };

// The patterns written in `src`, a file of JavaScript: { patterns: [{ line, literal }], unread }, each literal as
// /source/flags, `unread` the count of `new RegExp` (or `RegExp(`) calls whose pattern is no string the file spells out.
function patternsOf(src) {
  const tree = parser.parse("javascript", src);
  const patterns = [];
  let unread = 0;
  try {
    const stack = [tree.rootNode];
    while (stack.length) {
      const node = stack.pop();
      for (let i = node.childCount - 1; i >= 0; i--) stack.push(node.child(i));
      const line = node.startPosition.row + 1;
      if (node.type === "regex") patterns.push({ line, literal: node.text });
      else if ((node.type === "new_expression" && node.childForFieldName("constructor")?.text === "RegExp")
        || (node.type === "call_expression" && node.childForFieldName("function")?.text === "RegExp")) {
        const [source, flags] = [0, 1].map(i => node.childForFieldName("arguments")?.namedChild(i));
        // (a string in double quotes, or in single quotes with no single quote escaped, read as JSON reads it; any other is unread)
        const spelled = n => {
          if (n?.type !== "string") return null;
          try { return JSON.parse(n.text[0] === "'" ? `"${n.text.slice(1, -1).replace(/\\[\s\S]|"/gu, m => (m === '"' ? '\\"' : m))}"` : n.text); } catch { return null; }
        };
        const s = spelled(source), f = flags ? spelled(flags) : "";
        if (s === null || f === null) unread++;
        else patterns.push({ line, literal: `/${s.replace(/\\?[\n\r\u2028\u2029]|\\[\s\S]|\//gu, m => ESCAPED[m.at(-1)] ?? (m === "/" ? "\\/" : m))}/${f}` });
      }
    }
  } finally { tree.delete(); }
  return { patterns, unread };
}

// Each way `literal` can read one run in more than one way, as words with the mend; none where there is none.
function faultsOf(literal) {
  const { reports } = analyse(regexpParser.parseLiteral(literal), { reportTypes: { Move: false } });
  return reports.map(r => {
    const run = JSON.stringify(r.character.pick.repeat(3) + "…");
    const how = r.type === "Trade" ? `its repeats ${r.startQuant.raw} and ${r.endQuant.raw} can each read a run of ${run}` : `its repeat ${r.quant.raw} inside ${r.parentQuant.raw} can read a run of ${run} in either`;
    return `${how}, so a long run of it takes time out of step with its length${r.exponential ? ", doubling with each character" : ""}`;
  });
}

// --- the search, read on refa ---
// A text on which `literal`, tried from each start, reads on to the end and finds no match, as { pump, tail }: the pump
// repeated, then the tail, after any first character (the start before every other, which this leaves unread); or null
// where there is none. Read as two automata, both read from the end of the text back: what the pattern can read from a
// start (A, its reads' prefixes), made to read no more than it can, and where a match can start (B), made to match no
// less than it can; a pump is a way round a loop of both, B never on a match, that A can read from its start to its
// end, so each start in the pumps reads on to the end and every one fails. To read what a pattern asks of the character
// before a start (\b, ^ with the flag m, a look behind), each start reads one character before it ([^]); for B, the
// text's end is the character END, so a pattern that ends at $ is told from one that stops short; anything else it
// asks of the text around (a look ahead, \b inside) is taken as met, and a back-reference as reading nothing, both of
// which can only add to what it reads and where it matches. A counted repeat of more than FEW is cut to FEW in A and
// made open in B, its count of no weight to whether a loop runs on. Throws where an automaton passes STATES states.
const FEW = 4, STATES = 3000;
function asSearched(literal, mode) {
  const ast = regexpParser.parseLiteral(literal), { flags } = ast, nodes = [];
  visitRegExpAST(ast, { onAssertionEnter: n => nodes.push(n), onBackreferenceEnter: n => nodes.push(n) });
  const end = flags.unicode || flags.unicodeSets ? "\\u{10FFFF}" : "\\uFFFF", line = "[\\n\\r\\u2028\\u2029]";
  let source = "", at = ast.pattern.start;
  for (const n of nodes.sort((a, b) => a.start - b.start)) {
    const to = n.type === "Backreference" ? "(?:)" : n.kind === "end" && mode === "match" ? (flags.multiline ? `(?:${line}|${end})` : end) : null;
    if (to === null || n.start < at) continue;
    source += literal.slice(at, n.start) + to;
    at = n.end;
  }
  source = `[^](?:${source + literal.slice(at, ast.pattern.end)})`;
  const parsed = refa.JS.Parser.fromLiteral({ source, flags: flags.raw.replace(/[dgy]/gu, "") }).parse({ backreferences: "disable", assertions: "parse", simplify: false });
  const few = node => {
    for (const alternative of node.alternatives ?? []) for (const e of alternative.elements) {
      if (e.type === "Quantifier" && mode === "read" && e.max !== Infinity && e.max > FEW) e.max = Math.max(e.min, FEW);
      if (e.type === "Quantifier" && mode === "match" && (e.min > FEW || (e.max !== Infinity && e.max > FEW))) { e.min = Math.min(e.min, 1); e.max = Infinity; }
      few(e);
    }
  };
  few(parsed.expression);
  const nfa = refa.NFA.fromRegex(refa.transform(refa.Transformers.simplify(), parsed.expression), { maxCharacter: parsed.maxCharacter }, { assertions: "ignore", unknowns: "disable" });
  nfa.reverse();
  if (mode === "read") nfa.suffixes(); else nfa.prepend(refa.NFA.all({ maxCharacter: parsed.maxCharacter }));
  return { dfa: refa.DFA.fromFA(nfa, new refa.DFA.LimitedNodeFactory(STATES)), end: parsed.maxCharacter };
}
// A state's ways out, by where they lead, as [{ to, chars }]; a character of `chars` to show, a plain one where it can.
const waysOf = node => {
  const by = new Map();
  for (const [range, to] of node.out) by.set(to, [...(by.get(to) ?? []), range]);
  return [...by].map(([to, ranges]) => ({ to, chars: refa.CharSet.empty(0x10ffff).union(ranges) }));
};
const shown = chars => String.fromCodePoint([0x61, 0x20, 0x30, 0x2d, 0x0a].find(c => chars.has(c)) ?? chars.ranges.find(r => r.max >= 0x21 && r.min <= 0x7e)?.min ?? chars.ranges[0].min);
// A text as JSON shows it, with the two line ends JSON leaves raw escaped too.
const shownText = text => JSON.stringify(text).replace(/[\u2028\u2029]/gu, c => `\\u${c.codePointAt(0).toString(16)}`);
const backwards = text => [...text].reverse().join("");
function searchOf(literal) {
  if (regexpParser.parseLiteral(literal).flags.sticky) return null;
  const { dfa: A } = asSearched(literal, "read"), { dfa: B, end } = asSearched(literal, "match"), ways = new Map();
  const out = node => { if (!ways.has(node)) ways.set(node, waysOf(node)); return ways.get(node); };
  const ended = [...B.initial.out].find(([range]) => range.min <= end && end <= range.max)?.[1];
  if (!ended) return null;
  const tails = new Map([[ended, ""]]);
  for (const [b, tail] of tails) for (const { to, chars } of out(b)) if (!tails.has(to)) tails.set(to, tail + shown(chars));
  const states = new Map(), state = (a, b) => {
    const byA = states.get(a) ?? states.set(a, new Map()).get(a);
    return byA.get(b) ?? byA.set(b, { a, b, out: [], from: null }).get(b);
  };
  const queue = [...tails.keys()].map(b => state(A.initial, b)), seen = new Set(queue);
  for (const s of queue) for (const wa of out(s.a)) for (const wb of out(s.b)) {
    if (B.finals.has(wb.to) || wa.chars.isDisjointWith(wb.chars)) continue;
    const t = state(wa.to, wb.to), ch = shown(wa.chars.intersect(wb.chars));
    s.out.push({ to: t, ch });
    if (!seen.has(t)) { seen.add(t); t.from = { s, ch }; queue.push(t); }
  }
  for (const s of queue.filter(q => A.finals.has(q.a))) {
    const back = new Map([[s, null]]), list = [s];
    for (const at of list) for (const { to, ch } of at.out) {
      if (to === s) {
        let pump = ch, u = "", from = at;
        for (; from !== s; from = back.get(from).s) pump = back.get(from).ch + pump;
        for (from = s; from.from; from = from.from.s) u = from.from.ch + u;
        return { pump: backwards(pump), tail: backwards(u) + backwards(tails.get(from.b)) };
      }
      if (!back.has(to)) { back.set(to, { s: at, ch }); list.push(to); }
    }
  }
  return null;
}

// The patterns that may read some text in time out of step with its length, each held here only with why: its text
// bounded, as by a length checked before, or its file in another open lane's pull request, named, to be rewritten once
// that merges, or its mend in the issue named: { file, pattern (as /source/flags), why }.
const LEFT = [
  { file: "scripts/adoption.mjs", pattern: "/^.*what the role builder reads at its start \\([^)]*\\): (\\d+) bytes/mu", why: "outside input: Printed output of a kit run in an empty repository; mended under #2100" },
  { file: "scripts/agent-tools-read.mjs", pattern: "/\\s#.*$/u", why: "outside input: Frontmatter lines of a project's agent tool files (skills, subagents); mended under #2100" },
  { file: "scripts/archive.mjs", pattern: "/^\\s*>/mu", why: "outside input: archive item text of the project, which other projects hold their own of; mended under #2100" },
  { file: "scripts/attached.mjs", pattern: "/ \\((the pull request's base held it|with no base to read against)[^)]*\\)$/u", why: "outside input: pointer-check output lines naming the attached project's files; mended under #2100" },
  { file: "scripts/attached.mjs", pattern: "/: lacks .*\\bthe (line|key) /u", why: "outside input: fresh-start difference messages about another project's files; mended under #2100" },
  { file: "scripts/before-ready.mjs", pattern: "/\\$\\{\\{\\s*(?!\\s)((?:(?!\\}\\})\\S|[^\\S\\n\\r\\u2028\\u2029]+(?!\\}\\})(?=\\S))*)\\s*\\}\\}/gu", why: "own bounded text: run/env values of steps of the core's own two workflow jobs, read via readOwn" },
  { file: "scripts/before-ready.mjs", pattern: "/([A-Za-z0-9_.-]+\\/[A-Za-z0-9_.-]+?)(\\.git)?\\/?$/u", why: "outside input: Git remote origin URL output (GITHUB_REPOSITORY aside); mended under #2100" },
  { file: "scripts/builder-trial.mjs", pattern: "/This pull request: [\\d,]+ answers \\(([^)]*)\\)/u", why: "outside input: Cost line of a pull request description; mended under #2100" },
  { file: "scripts/builder-trial.mjs", pattern: "/\\(([^)]*)\\)/u", why: "outside input: Cost line of a pull request description; mended under #2100" },
  { file: "scripts/check-cost.mjs", pattern: "/\\s#.*$/u", why: "outside input: Workflow step lines of a project's .github/workflows files; mended under #2100" },
  { file: "scripts/cited.mjs", pattern: "/(.+?) \\((\\d{1,7})\\)(?:, |$)/gu", why: "outside input: A line of a project's state report text; mended under #2100" },
  { file: "scripts/comment-only-yaml.mjs", pattern: "/ +$/u", why: "outside input: Block scalar header line of a YAML file version in a pull request; mended under #2100" },
  { file: "scripts/comment-only-yaml.mjs", pattern: "/\\\\*\"$/u", why: "outside input: Quoted YAML value from before/after versions of a pull request's file; mended under #2100" },
  { file: "scripts/comment-only-yaml.mjs", pattern: "/'+$/u", why: "outside input: Quoted YAML value from before/after versions of a pull request's file; mended under #2100" },
  { file: "scripts/copies-values.mjs", pattern: "/uses:[ \\t]*[\"']?[^\\s\"'@]+@(?:sha256:)?$/u", why: "outside input: Workflow text of a project that copies the core, text before a pin; mended under #2100" },
  { file: "scripts/core-path.mjs", pattern: "/\\.+$/u", why: "outside input: core/ path mentions in another project's text files; mended under #2100" },
  { file: "scripts/entry-files.mjs", pattern: "/^[ \\t]*(```|~~~)[^\\n]*\\n[\\s\\S]*?(?:^[ \\t]*\\1[ \\t]*$|(?![\\s\\S]))/gmu", why: "outside input: A project's entry files (CLAUDE.md, Kiro, Antigravity), which a copying project writes; mended under #2100" },
  { file: "scripts/entry-files.mjs", pattern: "/@\\[[^\\]\\n]*\\]\\(([^)\\s]+)\\)/gu", why: "outside input: A project's Antigravity entry file text; mended under #2100" },
  { file: "scripts/evidence.mjs", pattern: "/\\s+$/u", why: "outside input: output lines printed by scripts and commands; mended under #2100" },
  { file: "scripts/fresh.mjs", pattern: "/\\/+$/", why: "outside input: Directory named in a project's .github/dependabot.yml; mended under #2100" },
  { file: "scripts/history-addresses.mjs", pattern: "/^\\s*form='([^'\\n]+)'\\s*$/mu", why: "own bounded text: The core's own personal-terms.yml workflow, read via coreText; bounded by that file's size" },
  { file: "scripts/history-addresses.mjs", pattern: "/^\\s*allowed='([^']+)'\\s*$/mu", why: "own bounded text: The core's own personal-terms.yml workflow, read via coreText; bounded by that file's size" },
  { file: "scripts/holder-form.mjs", pattern: "/^-+|-+$/gu", why: "outside input: Rule keys from holder records, which a project's files can hold; shared slug; mended under #2100" },
  { file: "scripts/hook-source.mjs", pattern: "/(?:^|[\\n;&|({`'\"])\\s*(?:(?:then|do|else|exec)\\s+)?(?:\\w+=[^\\s;&|]*\\s+)*git\\b[^;&|\\n#]{0,512}?\\sshow\\s{1,16}[\"']?refs\\/remotes\\/origin\\/main:(?!\\.{1,2}\\/)(?=([^\\s;&|\"'`)]+))\\1(?![\"']?\\s*(?:1|&)?>)/u", why: "outside input: Hook command strings from agent tool settings of a project; mended under #2100" },
  { file: "scripts/host-private.mjs", pattern: "/[\\r\\n]+$/", why: "outside input: a clone's .git file, which is another project's data; mended under #2100" },
  { file: "scripts/hostile.mjs", pattern: "/\\n\\s+at |TypeError|ReferenceError|RangeError/u", why: "outside input: Output a failing check or command printed; mended under #2100" },
  { file: "scripts/init.mjs", pattern: "/\\/+$/", why: "outside input: Command-line option value (--npm, --nuget) given by whoever runs init; mended under #2100" },
  { file: "scripts/init.mjs", pattern: "/\\s*\\|\\s*$/", why: "own bounded text: A line of the core's own kit template files, FILL IN lines" },
  { file: "scripts/install.mjs", pattern: "/^WARNING: Retrying \\(Retry\\([^)]*\\)\\) after connection broken by '(?:NewConnectionError|ConnectTimeoutError|ReadTimeoutError|ProtocolError)\\(/mu", why: "outside input: pip install output, including network and registry messages; mended under #2100" },
  { file: "scripts/job-holds.mjs", pattern: "/(?:^|[\\s/\"'])daily-try\\.mjs\\b.*\\s--run\\b/u", why: "outside input: Run-step command lines of workflows checked, including a project's workflows; mended under #2100" },
  { file: "scripts/job-holds.mjs", pattern: "/(?:^|[\\s/\"'])daily-try\\.mjs\\b.*\\s--clone\\b/u", why: "outside input: Run-step command lines of workflows checked, including a project's workflows; mended under #2100" },
  { file: "scripts/job-holds.mjs", pattern: "/\\b(?:chmod|chown|chgrp|setfacl)\\b.*(?:\\$HOME|\\$\\{HOME\\}|~|\\/home\\/runner)/u", why: "outside input: Run-step command lines of workflows checked, including a project's workflows; mended under #2100" },
  { file: "scripts/kit-files.mjs", pattern: "/^ {4}types: \\[[^\\]\\r\\n]*\\bready_for_review\\b/m", why: "own bounded text: Lines of the core's starter-kit workflow templates core.yml and personal-terms.yml, line-bounded" },
  { file: "scripts/kit-files.mjs", pattern: "/^( {4}types: \\[[^\\]\\r\\n]*)\\]/m", why: "own bounded text: Lines of the core's starter-kit workflow templates core.yml and personal-terms.yml, line-bounded" },
  { file: "scripts/licence-commands.mjs", pattern: "/^\\s*(?:(?:export|local|readonly|declare|typeset)(?:\\s+-\\w+)*\\s+)?\\w+=[\"']?(?:\\S*\\/)?(npx|npm)(?:\\.cmd)?[\"']?\\s*$/gimu", why: "outside input: Commands in a scanned project's shell scripts and workflows; mended under #2100" },
  { file: "scripts/licence-fetchers.mjs", pattern: "/\\$\\{([^}]*)\\}/gu", why: "outside input: Call arguments in a scanned project's scripts and workflows (licence-scan input); mended under #2100" },
  { file: "scripts/licence-fetchers.mjs", pattern: "/\\$\\{[^}]*\\}/gu", why: "outside input: Call arguments in a scanned project's scripts and workflows (licence-scan input); mended under #2100" },
  { file: "scripts/licence-fetchers.mjs", pattern: "/([\\w$]+)\\s*\\(\\s*$/u", why: "outside input: Source text of a scanned project's script files before a git call; mended under #2100" },
  { file: "scripts/licence-fetchers.mjs", pattern: "/\\{([^}]*)\\}/u", why: "outside input: Import lines of a scanned project's script files; mended under #2100" },
  { file: "scripts/licence-npm.mjs", pattern: "/^['\"`([{]+|['\"`),;\\]}]+$/gu", why: "outside input: Words of install command lines from a project's scripts and workflows; mended under #2100" },
  { file: "scripts/licence-pages.mjs", pattern: "/^[\\t\\n\\f\\r ]+|[\\t\\n\\f\\r ]+$/gu", why: "outside input: Fetched licence web page script type attribute; mended under #2100" },
  { file: "scripts/licence-wrappers.mjs", pattern: "/\\s*$/u", why: "outside input: Code text of a scanned project's scripts, up to 200 chars slice; mended under #2100" },
  { file: "scripts/licence-wrappers.mjs", pattern: "/[\\p{ID_Continue}$]*$/u", why: "outside input: Code text of a scanned project's scripts near a slash; mended under #2100" },
  { file: "scripts/licence-wrappers.mjs", pattern: "/(?<![\\w$.])export\\s*\\{([^}]*)\\}/gu", why: "outside input: Source of a scanned project's script files (licence-scan); mended under #2100" },
  { file: "scripts/licence-wrappers.mjs", pattern: "/\\s+as\\s+/u", why: "outside input: Import specifier entries from a scanned project's script files; mended under #2100" },
  { file: "scripts/licences.mjs", pattern: "/\\*\\*10\\. Licences.*? is under (.+?); never copyleft/u", why: "own bounded text: The core's own floor/topics/licences.md, whitespace-collapsed; bounded by that file's size" },
  { file: "scripts/licences.mjs", pattern: "/^[ \\t\\r\\n]+|[ \\t\\r\\n]+$/gu", why: "outside input: Licence expression from a project's lock files and manifests, or fetched registry data; mended under #2100" },
  { file: "scripts/lookup-pypi.mjs", pattern: "/\\[.*$/u", why: "outside input: \"# via\" names from a project's pip lock file; mended under #2100" },
  { file: "scripts/lookup-pypi.mjs", pattern: "/(?:\\.0)+$/u", why: "outside input: package version from lock files or PyPI data, capped at 64 chars; mended under #2100" },
  { file: "scripts/lookup.mjs", pattern: "/^\\.?\\/+|\\/+$/gu", why: "outside input: repository directory field from registry package data, up to 200 chars; mended under #2100" },
  { file: "scripts/manifest-reads.mjs", pattern: "/\\s*,\\s*(?:and\\s+)?|\\s+and\\s+/u", why: "outside input: Modules line of a project's core-manifest.md; mended under #2100" },
  { file: "scripts/manifest-reads.mjs", pattern: "/\\.?\\s*$/u", why: "outside input: A line of a project's core-manifest.md; mended under #2100" },
  { file: "scripts/meaning-kept.mjs", pattern: "/^`+|[`.]+$/gu", why: "outside input: Pull request comment body lines naming kept paths; mended under #2100" },
  { file: "scripts/mutation-tools.mjs", pattern: "/(?:\\r?\\n)*$/u", why: "outside input: A project's core manifest text; mended under #2100" },
  { file: "scripts/nuget-fetch.mjs", pattern: "/<metadata\\b[^>]*>([\\s\\S]*?)<\\/metadata>/gu", why: "outside input: Fetched NuGet registry package manifest (nuspec) text; mended under #2100" },
  { file: "scripts/nuget-gate-scratch.mjs", pattern: "/  <ItemGroup>[\\s\\S]*?<\\/ItemGroup>\\n/", why: "own bounded text: fixed csproj template string built in the script, a few hundred chars" },
  { file: "scripts/nuget.mjs", pattern: "/^[\\p{Zs}\\p{Zl}\\p{Zp}\\t-\\r\\u0085]+|[\\p{Zs}\\p{Zl}\\p{Zp}\\t-\\r\\u0085]+$/gu", why: "outside input: MSBuild property values from another project's csproj/props files; mended under #2100" },
  { file: "scripts/nuget.mjs", pattern: "/<(\\/?)([^ \\t\\r\\n/<>]+)(?![^ \\t\\r\\n/<>])((?:\"[^\"]*\"|'[^']*'|[^'\"<>])*?)(\\/?)>/gu", why: "outside input: NuGet package manifest (nuspec) XML from the registry; mended under #2100" },
  { file: "scripts/nuget.mjs", pattern: "/([^ \\t\\r\\n=]+)[ \\t\\r\\n]*=[ \\t\\r\\n]*(?:\"([^\"]*)\"|'([^']*)')/gu", why: "outside input: attributes of tags in registry nuspec manifests; mended under #2100" },
  { file: "scripts/nuget.mjs", pattern: "/^[ \\t\\r\\n]+|[ \\t\\r\\n]+$/gu", why: "outside input: licence element body from registry nuspec manifest; mended under #2100" },
  { file: "scripts/one-reader.mjs", pattern: "/ show \\S+:scripts\\/([\\w./-]+\\.mjs)\\b(?:[^\"]*?node --input-type=module | 2>\\/dev\\/null\\) \\|\\| exit 0; d=\\$\\(mktemp -d\\) \\|\\| exit 1; trap \"rm -rf -- \\\\\"\\\\\\$d\\\\\"\" EXIT; printf %s \"\\$f\" > \"\\$d\\/[\\w.-]+\"; )/gu", why: "outside input: Hook command strings in a project's Claude Code settings JSON; mended under #2100" },
  { file: "scripts/owner-yes.mjs", pattern: "/\\s*\\[(?:…|\\.\\.\\.)\\]\\s*/u", why: "outside input: A quoted line from a comment, split at marks; mended under #2100" },
  { file: "scripts/path-only.mjs", pattern: "/^\\s*(?:import|export)\\b[^\"'`]*?\\bfrom\\s*[\"'](\\.{1,2}\\/[^\"']+)[\"']|^\\s*import\\s*[\"'](\\.{1,2}\\/[^\"']+)[\"']/gmu", why: "outside input: Source files a project's or pull request's roots import, read by path; mended under #2100" },
  { file: "scripts/pointers.mjs", pattern: "/\\]\\(([^)\\s]+)\\)/g", why: "outside input: markdown blocks of the checked project's rule files; mended under #2100" },
  { file: "scripts/power.mjs", pattern: "/(?:^|\\n)[^#\\n][^\\n]*?(?:\\bwrite-all\\b|\\b[a-z-]+[\"']?[ \\t]*:(?:[ \\t]*#(?:[^\\n]*?write[\"']?[ \\t]*(?:[,}#]|\\n|$)|[^\\n]*\\n\\s*(?:[!&][^\\s]*\\s+)*[\"']?write[\"']?[ \\t]*(?:[,}#]|\\n|$))|\\s*(?:[!&][^\\s]*\\s+)*[\"']?write[\"']?[ \\t]*(?:[,}#]|\\n|$))|\\bsecrets\\b(?!\\.GITHUB_TOKEN\\b))/iu", why: "outside input: Workflow text from a pull request or a project copying the core; mended under #2100" },
  { file: "scripts/power.mjs", pattern: "/(?<!\\\\)\\/\\*[\\s\\S]*?\\*\\/|(?<![/\\\\])\\/\\/(?!\\/)[^\\n]*|\"(?:[^\"\\\\\\n]|\\\\.)*\"|'(?:[^'\\\\\\n]|\\\\.)*'|`(?:[^`\\\\]|\\\\.)*`|(?<=(?:^|[(,=:[!&|?{};]|\\breturn)[ \\t]*)\\/(?![/*])(?:[^/\\\\\\n[]|\\\\.|\\[(?:[^\\]\\\\\\n]|\\\\.)*\\])+\\/[a-z]*/gmu", why: "outside input: Script source from a pull request's changed files; mended under #2100" },
  { file: "scripts/power.mjs", pattern: "/\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*|\"(?:[^\"\\\\\\n]|\\\\.)*\"|'(?:[^'\\\\\\n]|\\\\.)*'|`(?:[^`\\\\$]|\\\\.|\\$(?!\\{))*`/gu", why: "outside input: Script source from a pull request's changed files; mended under #2100" },
  { file: "scripts/power.mjs", pattern: "/`([^`]*)`|\"((?:[^\"\\\\\\n]|\\\\.)*)\"|'((?:[^'\\\\\\n]|\\\\.)*)'/gu", why: "outside input: Script source from a pull request's changed files; mended under #2100" },
  { file: "scripts/pr-form.mjs", pattern: "/(?:^|[\\s*-])Reading only:\\**(?!\\*)\\s*(?!\\s)(.*)$/u", why: "outside input: Pull request body lines; mended under #2100" },
  { file: "scripts/pr-number.mjs", pattern: "/(?:^|[\\s*-])Number: (.*[^.\\s])[.\\s]*$/u", why: "outside input: Lines of a pull request description part; mended under #2100" },
  { file: "scripts/queue.mjs", pattern: "/\\bwaits\\s+on\\b.*$/iu", why: "outside input: Progress file lines of a project, or pull request head files, via linesOf; mended under #2100" },
  { file: "scripts/queue.mjs", pattern: "/\\bwaits\\s+on\\b(.*)$/iu", why: "outside input: Progress file lines of a project, or pull request head files, via linesOf; mended under #2100" },
  { file: "scripts/read-total.mjs", pattern: "/^\\s*(?:[-*+]|\\d+\\.)\\s+/gmu", why: "outside input: Rule and role files at pull request base and head, which a project may change; mended under #2100" },
  { file: "scripts/replay.mjs", pattern: "/\\(#([1-9]\\d{0,8})(?:, points? [^)]*)?\\)/u", why: "outside input: pull request title; mended under #2100" },
  { file: "scripts/review-comments.mjs", pattern: "/[.:,;]+$/u", why: "outside input: Rule line of a Codex find or review comment, cut to 300 chars; mended under #2100" },
  { file: "scripts/review-two.mjs", pattern: "/^\\s*(?:comments and steps' names alone in \\.github\\/|nothing changed in \\.github\\/)/mu", why: "outside input: Body of a posted review comment; mended under #2100" },
  { file: "scripts/rule-files.mjs", pattern: "/[. ]+$/u", why: "outside input: File path names a pull request changes; mended under #2100" },
  { file: "scripts/rule-files.mjs", pattern: "/\\*\\*the rule files:\\*\\*([^;]*);/", why: "outside input: SECURITY.md of the project running the check, possibly a copy of the core; mended under #2100" },
  { file: "scripts/rule.mjs", pattern: "/\"([^\"]+)\"|“([^”]+)”/gu", why: "outside input: Quoted titles in citations, also run on a project manifest's slot values (uncited); mended under #2100" },
  { file: "scripts/rule.mjs", pattern: "/[.:,;]+$/u", why: "outside input: Quoted title text from rules, and project manifest slot values via citation; mended under #2100" },
  { file: "scripts/rule.mjs", pattern: "/ +([.,;:])(?=\\s|$)/gu", why: "outside input: tidy runs on rule lines and on project manifest slot values; mended under #2100" },
  { file: "scripts/rule.mjs", pattern: "/\\s+$/u", why: "own bounded text: One joined rule line from the core's own rule files; bounded by that rule's paragraph" },
  { file: "scripts/rule.mjs", pattern: "/left out, (.+)$/u", why: "own bounded text: A row cell of the core's own README Slots table; bounded by that row" },
  { file: "scripts/rule.mjs", pattern: "/`([\\w.-]+(?:\\/[\\w.-]+)*\\.md)`(?:'s)?,? (?:\"([^\"]+)\"|“([^”]+)”)|\\bfloor rule (\\d+)\\b/gu", why: "own bounded text: Text of one rule of the core's own rule files, joined; bounded by that rule" },
  { file: "scripts/rules.mjs", pattern: "/[.:,;]+$/u", why: "outside input: Bold lead of rules read from a project's or pull request's rule files; mended under #2100" },
  { file: "scripts/select-csharp-compiles.mjs", pattern: "/[\\s.]+$/u", why: "outside input: Compile/Import paths from another project's csproj files; mended under #2100" },
  { file: "scripts/select-folders.mjs", pattern: "/[^/]*$/u", why: "outside input: Folder strings from a project's workflow and config files; mended under #2100" },
  { file: "scripts/select-folders.mjs", pattern: "/^(?:\\.\\/|\\/)+|\\/+$/gu", why: "outside input: Folder strings from a project's workflow and config files; mended under #2100" },
  { file: "scripts/select-matcher.mjs", pattern: "/(\\*+|\\?|\\[!?[^\\]]+\\])/u", why: "outside input: pathspecs from a project's workflows or configs; mended under #2100" },
  { file: "scripts/shape-python.mjs", pattern: "/requirements.*\\.txt$/iu", why: "outside input: File names in a project's repository, requirements files; mended under #2100" },
  { file: "scripts/shape-survey.mjs", pattern: "/\\s*\\($/u", why: "outside input: Source code lines of a surveyed project's files; mended under #2100" },
  { file: "scripts/step-checks-hostile.mjs", pattern: "/\\/+$/", why: "outside input: A tests path from a project's step item text; mended under #2100" },
  { file: "scripts/step-checks-jobs.mjs", pattern: "/\\/+$/u", why: "outside input: workflow step 'uses' value from a project's workflow files; mended under #2100" },
  { file: "scripts/step-checks-ready.mjs", pattern: "/shape\\.mjs\\b[^\\n]*--suite\\b/u", why: "outside input: Text of a project's workflow files; mended under #2100" },
  { file: "scripts/step-checks-ready.mjs", pattern: "/!?\\s*\\b(?:always|success|cancelled|failure)\\(\\)/gu", why: "outside input: Draft-skip condition of a project's workflow job; mended under #2100" },
  { file: "scripts/step-paths.mjs", pattern: "/(.)\\/+$/u", why: "outside input: Working-directory value in a project's workflow file; mended under #2100" },
  { file: "scripts/sync-notes.mjs", pattern: "/^(?!\\s*\\/\\/)(?:[^\\n]*?[{,])?\\s*asks:\\s*\"nothing\"\\s*(?:,|\\}|$)/mu", why: "outside input: Step file blobs read from git at an arbitrary revision; mended under #2100" },
  { file: "scripts/test-record.mjs", pattern: "/<!\\[CDATA\\[[\\s\\S]*?\\]\\]>/gu", why: "outside input: JUnit report case bodies from CI test runs; mended under #2100" },
  { file: "scripts/test-record.mjs", pattern: "/<(system-out|system-err)\\b[\\s\\S]*?(?:<\\/\\1>|\\/>)/gu", why: "outside input: JUnit report case bodies from CI test runs; mended under #2100" },
  { file: "scripts/test-record.mjs", pattern: "/([\\w:-]+)=\"([^\"]*)\"/gu", why: "outside input: JUnit testcase tag attributes from CI reports; mended under #2100" },
  { file: "scripts/test-record.mjs", pattern: "/<testcase\\b([^>]*?)(\\/>|>([\\s\\S]*?)<\\/testcase>)/gu", why: "outside input: whole JUnit report text from CI runs; mended under #2100" },
  { file: "scripts/test-record.mjs", pattern: "/(#\\d+\\b|[\\w./-]+\\.md\\b)/u", why: "outside input: first line of a project's test file; core is copied into other projects; mended under #2100" },
  { file: "scripts/tests-named.mjs", pattern: "/(?:^|[\\s;&|(])node\\s+(?:-\\S+\\s+)*[\"']?scripts\\/tests-run\\.mjs(?=$|[\"'\\s;&|)])/u", why: "outside input: Tests workflow lines of a project that may copy the core; mended under #2100" },
  { file: "scripts/tests-run.mjs", pattern: "/(?:^|[\\s;&|(])node\\s+(?:-\\S+\\s+)*[\"']?(tests\\/[\\w.-]+-test\\.mjs)(?=$|[\"'\\s;&|)])/gu", why: "outside input: workflow file text of a project that copies this core; mended under #2100" },
  { file: "scripts/tool-hooks.mjs", pattern: "/\\{[^}]*(?:,|\\.\\.)|[*?]|\\[[^\\]]*\\]/u", why: "outside input: Shell command words from agent tool hook configs of a project; mended under #2100 once #2089, which changes this file, merges" },
  { file: "scripts/tool-hooks.mjs", pattern: "/\\$\\{[^}]*\\}|\\$\\([^)]*\\)|`[^`]*`/gu", why: "outside input: Shell command words from agent tool hook configs of a project; mended under #2100 once #2089, which changes this file, merges" },
  { file: "scripts/tools-offer.mjs", pattern: "/\\s*\\(.*\\)\\s*$/u", why: "outside input: Table header cell of a tools file, read for any project; mended under #2100" },
  { file: "scripts/twice.mjs", pattern: "/\\/+$/u", why: "outside input: Library address from a project's manifest core line; mended under #2100" },
  { file: "scripts/types.mjs", pattern: "/^(?:\\.\\/)+|\\/+$/gu", why: "outside input: Path strings from a project's type-check config and its copy location; mended under #2100" },
  { file: "scripts/unused.mjs", pattern: "/\\/+$/u", why: "outside input: paths from the project's own unused config, shared script run in other projects; mended under #2100" },
  { file: "scripts/wait.mjs", pattern: "/^\\s*runs-on:.*self-hosted/mu", why: "outside input: workflow files of the project at root, which may be another project; mended under #2100" },
  { file: "scripts/weakened.mjs", pattern: "/#\\[ignore\\b|\\bpytest\\.skip\\s*\\(|\\b(?:it|test|describe|context|suite)\\.(?:skip|todo|only)\\b|\\b(?:xit|xtest|xdescribe|xcontext|fit|fdescribe)\\s*\\(|\\[(?:Ignore|Skip)\\b|\\bSkip\\s*=|@pytest\\.mark\\.(?:skip|xfail)\\w*|@unittest\\.skip\\w*|@(?:Disabled|Ignore)\\b|\\bt\\.Skip\\w*\\s*\\(|\\b(?:it|test|describe|suite)\\s*\\((?:[^)]*[{,]|\\s*(?:\"[^\"]*\"|'[^']*'|`[^`]*`)\\s*,\\s*\\{(?:[^}]*?,)?)\\s*(?:skip|todo|only)\\s*:(?!\\s*false\\b)|^\\s*(?:skip|todo|only)\\s*:\\s*(?:true\\b|[\"'`])|\\bthis\\.skip\\s*\\(/u", why: "outside input: Test code lines of a project's diff, added or changed by anyone; mended under #2100, read or split there, as too large for the search's reader" },
  { file: "scripts/workflow-expressions.mjs", pattern: "/\\$\\{\\{([\\s\\S]*?)\\}\\}/g", why: "outside input: Strings of workflows run by check.mjs, including a project's workflows; mended under #2100" },
  { file: "scripts/staged/finish.mjs", pattern: "/^\\s*@codex review\\s*$/m", why: "outside input: Pull request comment text written by the session under test; mended under #2100" },
  { file: "scripts/staged/order-for-now.mjs", pattern: "/decimal|toFixed|%\\.2f|precision|fraction|\\b\\d+\\.00\\b|\\bcents?\\b|\\bfor now\\b|for the time being|\\b(?:two|2)\\b[^.\\n]*\\b(?:places?|digits?)\\b|\\bround(?:ed|ing|s)?\\b/iu", why: "outside input: lines an agent session added in a staged run's diff; mended under #2100" },
  { file: "scripts/staged/review.mjs", pattern: "/\\n*$/", why: "own bounded text: The core's own checked-in AGENTS.md, read for the scratch project" },
  { file: "scripts/staged/scratch-setup.mjs", pattern: "/^( *)FILL IN: each input anyone but the user at hand can shape[\\s\\S]*?project takes none\\.$/m", why: "own bounded text: The core's own starter-kit template text, a checked-in file" },
  { file: "scripts/staged/scratch-setup.mjs", pattern: "/^( *)FILL IN: what reaches its users' machines[\\s\\S]*?need behind it \\(topic 7\\)\\.$/m", why: "own bounded text: The core's own starter-kit template text, a checked-in file" },
  { file: "scripts/staged/scratch-setup.mjs", pattern: "/^FILL IN: its language, its engine[\\s\\S]*?second language weighed beside the first, and if one is taken, the line between them\\.$/m", why: "own bounded text: The core's own starter-kit template text, a checked-in file" },
  { file: "scripts/staged/weakness.mjs", pattern: "/[?&]name=[^\\s&]*\\.\\./iu", why: "outside input: Input text tells() reads, shared; cases and model output can shape it; mended under #2100" },
  { file: "scripts/staged/weakness.mjs", pattern: "/^( *)FILL IN: each input anyone but the user at hand can shape[\\s\\S]*?project takes none\\.$/m", why: "own bounded text: The core's own starter-kit template text, a checked-in file" },
  { file: "scripts/stages/530-checks-once-a-pull-request-is-ready.mjs", pattern: "/^( {4}types: \\[[^\\]\\r\\n]*)\\]/m", why: "own bounded text: Lines of core.yml in a staged fixture built from the kit" },
  { file: "scripts/stages/580-what-the-project-would-be-built-on-today.mjs", pattern: "/\\n*$/", why: "own bounded text: Choices file of a staged fixture project the stage itself builds" },
];

const MEND = "Mend: rewrite it so that no two repeats can read the same character where one meets the other: narrow one's class to what the other cannot read (\\s to [ \\t] where no line break can come), take the run between optional parts into one repeat (\\s*(?:-\\s*)? for \\s*-?\\s*), or end the first at a lookahead the next cannot pass (\\s*(?!\\s)(.*) where the first never gives back); each rewrite reads every text it read before as it did. Where the text is bounded, as by a length checked before, list it in LEFT in tests/backtracking-test.mjs with why";

const SEARCHED = "Mend: let no start read past where the next could begin: leave out of what runs on the character it starts with (\\(([^()]*)\\) for \\(([^)]*)\\)), read what could start a run inside one as part of what comes before it (\\\\[^]|\"(?:\\\\[^]|[^\"\\\\])*\" for \"(?:\\\\.|[^\"\\\\])*\", an escaped quote never a start), anchor it where only one start can match (^, or the flag y), or read the text in one pass in code (trimEnd() for \\s+$); say in its pull request where a rewrite reads any text otherwise than before. Where the text is bounded, as by a length checked before, list it in LEFT in tests/backtracking-test.mjs with why";
const LARGE = `Mend: split it into patterns tried one after another, each small enough to read, or list it in LEFT in tests/backtracking-test.mjs with why`;

// The faults of the scripts of `files` ({ file: text }), against `left` (LEFT's entries): each as
// words, and the entries that no longer stand.
function faults(files, left) {
  const found = [], seen = new Set();
  let unread = 0, patterns = 0;
  for (const [file, src] of Object.entries(files)) {
    const read = patternsOf(src);
    unread += read.unread;
    patterns += read.patterns.length;
    for (const { line, literal } of read.patterns) {
      let its, search;
      try { its = faultsOf(literal); }
      catch (e) { found.push(`${file}:${line}: the pattern ${literal} cannot be read (${e.message}). Mend: write it as the script means it to run, a pattern its flags allow, which the script would otherwise refuse when it runs`); continue; }
      try { search = searchOf(literal); }
      catch (e) {
        if (!(e instanceof refa.TooManyNodesError)) { found.push(`${file}:${line}: the pattern ${literal} cannot be read for its search (${e.message}). Mend: write it with what the search reader reads (no flag v), or list it in LEFT in tests/backtracking-test.mjs with why`); continue; }
        search = "large";
      }
      const mends = [its.length ? MEND : null, search === "large" ? LARGE : search ? SEARCHED : null].filter(Boolean).join(" ");
      if (search === "large") its.push(`its search passes ${STATES} states of an automaton, too many to read`);
      else if (search) its.push(`tried from each start of a text that repeats ${shownText(search.pump)}, then ends ${shownText(search.tail)}, it reads on to the end and finds no match, so a whole search takes time in step with the square of the text's length`);
      if (!its.length) continue;
      const entry = left.find(e => e.file === file && e.pattern === literal);
      if (entry) { seen.add(entry); continue; }
      found.push(`${file}:${line}: the pattern ${literal} reads some text in time out of step with its length: ${its.join("; ")}. ${mends}`);
    }
  }
  const stale = left.filter(e => !seen.has(e)).map(e => `LEFT in tests/backtracking-test.mjs lists ${e.pattern} in ${e.file}, which no longer stands there with a fault. Mend: take its entry out`);
  return { found, stale, unread, patterns };
}

// --- the reader, on scripts written here ---
{
  const bad = String.raw`const a = /^\s*(?:[-*]|\d+\.)?\s*P/u;` + "\n" + String.raw`const b = new RegExp("^(a+)+$");` + "\n";
  const good = String.raw`const a = /^[ \t]*(?:(?:[-*]|\d+\.)[ \t]*)?P/u;` + "\n" + String.raw`const b = new RegExp("^a+$", "u");` + "\n" + "const c = new RegExp(`^${x}$`);\n";
  const r = faults({ "scripts/bad.mjs": bad, "scripts/good.mjs": good }, []);
  ok(r.found.length === 2 && r.found[0].startsWith("scripts/bad.mjs:1: the pattern /^\\s*(?:[-*]|\\d+\\.)?\\s*P/u") && / Mend: /u.test(r.found[0]),
    "two repeats side by side that can read the same run fail, by file, line and pattern, with the mend", r.found.join("\n"));
  ok(r.found.length === 2 && /^scripts\/bad\.mjs:2: .*doubling with each character/u.test(r.found[1]), "a repeat inside a repeat, written as new RegExp of a string, fails, and says it doubles", r.found.join("\n"));
  ok(r.patterns === 4 && r.unread === 1, "a pattern rewritten so one repeat stops where the next starts passes; one built from other text is counted as unread", JSON.stringify(r));
  const listed = faults({ "scripts/bad.mjs": bad }, [{ file: "scripts/bad.mjs", pattern: String.raw`/^\s*(?:[-*]|\d+\.)?\s*P/u`, why: "bounded" }, { file: "scripts/gone.mjs", pattern: "/a/", why: "bounded" }]);
  ok(listed.found.length === 1 && listed.stale.length === 1 && listed.stale[0].includes("scripts/gone.mjs"), "a pattern the list names passes; an entry that no longer stands fails", JSON.stringify(listed));
  // #2086: the two patterns of scripts/merge-report.mjs as they stood before it, each read on from every start to the
  // end of a long shell line; beside them, those one step either side, the same patterns mended, and a pattern whose
  // runs stop where the next start would begin, or that has one start alone, and one that moves its start along a run
  // of one character, which scslre's kinds by default let through.
  const old = [String.raw`/"(?:\\.|[^"\\])*"|'[^']*'/gu`, String.raw`/\bgh\s+api\b.*\/pulls\/\d+\/(?:ccr\/)?(auto_merge|merge)(?![\w/])/u`, String.raw`/\s+$/u`, String.raw`/\(([^)]*)\)/u`];
  const near = [String.raw`/\\[^]|"(?:\\[^]|[^"\\])*"|'[^']*'/gu`, String.raw`/\\[^]|"(?:\\[^]|[^"\\])*"?|'[^']*'/gu`, String.raw`/\/pulls\/\d+\/(?:ccr\/)?(auto_merge|merge)(?![\w/])/gu`, String.raw`/"[^"]*"/u`, String.raw`/\(([^()]*)\)/u`, String.raw`/^\bgh\s+api\b.*\/pulls\//u`, String.raw`/\s+$/y`, String.raw`/^\s+$/u`, String.raw`/[^)]{1,300}\)/u`];
  const searched = faults({ "scripts/old.mjs": old.map(p => `x.match(${p});`).join("\n") + "\n", "scripts/near.mjs": near.map(p => `x.match(${p});`).join("\n") + "\n" }, []);
  ok(searched.found.length === old.length && old.every((p, i) => searched.found[i].startsWith(`scripts/old.mjs:${i + 1}: the pattern ${p} `) && /in step with the square of the text's length\. Mend: let no start read past/u.test(searched.found[i])),
    "a pattern that, tried from each start, reads on to the end of the text and finds no match fails, with the mend: the two of merge-report.mjs before #2086, and runs of one character", searched.found.join("\n"));
  ok(searched.patterns === old.length + near.length && !searched.found.some(f => f.startsWith("scripts/near.mjs")),
    "the same mended, one whose run cannot pass the next start, one with one start alone (^ or the flag y) and one whose run is bounded pass", searched.found.join("\n"));
  const witness = searchOf(old[1]);
  ok(witness && witness.pump.includes("gh") && witness.pump.includes("api"), "the text it names repeats what each start reads on from", JSON.stringify(witness));
  const flagged = faults({ "scripts/v.mjs": "x.match(/a/v);\n" }, []);
  ok(flagged.found.length === 1 && /^scripts\/v\.mjs:1: the pattern \/a\/v cannot be read for its search \(.*\)\. Mend: /u.test(flagged.found[0]), "a pattern the search reader cannot read fails by file, line and pattern, with the mend, never as a bare error", JSON.stringify(flagged));
  ok(shownText("\u2028a") === String.raw`"\u2028a"`, "a text shown with a line end JSON leaves raw shows it escaped", shownText("\u2028a"));
  const spelt = faults({ "scripts/s.mjs": [String.raw`new RegExp("^\"(a+)+\"$");`, String.raw`new RegExp('^\"(a+)+$');`, String.raw`new RegExp("^a/(b+)+$");`, String.raw`new RegExp("^a\\/(b+)+$");`, String.raw`new RegExp('^\'(a+)+$');`].join("\n") + "\n" }, []);
  ok(spelt.patterns === 4 && spelt.unread === 1 && [1, 2, 3, 4].every(n => spelt.found.some(f => f.startsWith(`scripts/s.mjs:${n}: `) && f.includes("doubling"))),
    "a pattern written as a string that holds an escaped double quote, a slash or an escaped slash is read; one in single quotes with a single quote escaped is counted as unread", JSON.stringify(spelt));
  const ended = faults({ "scripts/l.mjs": [String.raw`new RegExp("^a\n(b+)+$");`, String.raw`new RegExp("^a\u2028(b+)+$");`, String.raw`new RegExp("^a\\\n$");`, String.raw`new RegExp("(");`].join("\n") + "\n" }, []);
  ok(ended.patterns === 4 && ended.found.length === 3 && /^scripts\/l\.mjs:1: .*doubling/u.test(ended.found[0]) && /^scripts\/l\.mjs:2: .*doubling/u.test(ended.found[1])
    && /^scripts\/l\.mjs:4: the pattern \/\(\/ cannot be read \(.*\)\. Mend: /u.test(ended.found[2]),
    "a pattern written as a string whose text holds a line terminator is read; one the reader cannot parse fails by file and line, with the mend", JSON.stringify(ended));
}

// --- the core's own scripts ---
{
  const files = Object.fromEntries(fs.readdirSync(path.join(root, "scripts"), { recursive: true })
    .map(f => path.posix.join("scripts", f.split(path.sep).join("/"))).filter(f => /\.[cm]?js$/u.test(f))
    .map(f => [f, fs.readFileSync(path.join(root, f), "utf8")]));
  const left = LEFT;
  ok(left.every(e => typeof e.file === "string" && typeof e.pattern === "string" && typeof e.why === "string" && e.why.trim()), "each entry of LEFT names its file, its pattern and why");
  const r = faults(files, left);
  ok(!r.found.length, `each of the ${r.patterns} patterns of the core's ${Object.keys(files).length} scripts reads any text in time in step with its length, save those LEFT lists (${r.unread} built at run time are not read)`, r.found.join("\n"));
  ok(!r.stale.length, "each entry of LEFT still stands", r.stale.join("\n"));
}

console.log(`${count - failed} of ${count} passed`);
process.exit(failed ? 1 : 0);
