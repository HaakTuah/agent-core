// #3392: the PR description must account for lost Rust assertion lines and new ignores in the base's test files.
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { mended } from "../scripts/mend.mjs";
import { ghStandIn, root, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { config } from "../scripts/shape-scratch.mjs";
import { write } from "../scripts/stage-helpers.mjs";
import { weakened } from "../scripts/weakened.mjs";

const { ok, done } = tally();
const changes = (file, ...lines) => weakened([`diff --git a/${file} b/${file}`, "@@ -1 +1 @@", ...lines].join("\n"));
const test = "tests/values.rs";
for (const call of ["assert![true];", "assert_eq! [a, b];", "assert_ne! { a, b }", "std::debug_assert ! (a);",
  "return/* result */assert/**/![false];",
  "core::debug_assert_eq!{a, b}", "debug_assert_ne![a, b];", "std::assert_matches!(x, None);", "std::debug_assert_matches![x, None];"]) {
  const [lost] = changes(test, `-${call}`);
  ok(lost?.weaker && lost.asserts[0] === call, `removing ${call} loses an assertion line`);
}
for (const mark of ["# [ignore]", "#[ ignore ]", '#\t[ r#ignore = "later" ]', "#![ignore]", "#! [ignore]", "#!/* later */[ignore]"]) {
  const [added] = changes(test, `+${mark}`);
  ok(added?.weaker && added.skips[0] === mark, `adding ${mark} asks why`);
}
const [changed] = changes(test, "-assert! [a];", "+assert!(a && b);");
ok(changed?.asserts.length === 1 && !changed.weaker, "a stronger assertion goes to review without demanding a reason");
for (const [gap, name] of [["\u0085", "NEXT LINE"], ["\u200e", "LEFT-TO-RIGHT MARK"], ["/* reason */", "a block comment"]]) {
  const [both] = changes(test, `-std::assert${gap}!${gap}[false];`, `+#${gap}[${gap}ignore]`);
  ok(both?.asserts.length === 1 && both.skips.length === 1, `${name} separates Rust tokens in both positions`);
}
ok(changes(test, '-let open = "/*"; std::r#assert_eq![1, 1];')[0]?.weaker, "a comment opener in a string cannot hide a later assertion");
const loss = 'let _ = "/*"; assert_eq/* values */![n, 3];', ignore = '#[doc = "/*"] #/* reason */[ignore]';
for (const line of [loss, 'let _ = "/*"; std::assert_eq/**/![1,1];', 'let _ = r#"/*"#; std::assert_ne!/* compare */{a, b}']) {
  const [removed] = changes(test, `-${line}`);
  ok(removed?.weaker && removed.asserts[0] === line, "a comment between macro tokens still leaves the original assertion for review");
}
const [ignored] = changes(test, `+${ignore}`);
ok(ignored?.weaker && ignored.skips[0] === ignore, "a doc attribute and an intervening comment can precede an ignore");
ok(!changes(test, `-${loss}`, `+  ${loss}`, '+#[doc = "/*"] #/**/[ignore_me]').length,
  "a moved assertion and a longer attribute name still need no explanation");
ok(!changes("tests/examples.py", `-# ${loss}`, `+# ${ignore}`).length, "commented Rust examples in Python remain outside the Rust check");
ok(!changes(test, "-let _ = 1 as/* type */sert![u8];").length, "a comment separates the cast from the type macro instead of making an assertion");
ok(!changes(test, "-std::assert/**/!/* [false]", "+#!/**/[/* ignore]").length, "an unfinished comment cannot supply the rest of a mark");
ok(!changes(test, "-assert_eq![a, b];", "+  assert_eq![a, b];", "+#[ ignore_me ]", "-my_assert!{true}", "-éassert![false];", "+# [ignoreé]").length,
  "indentation and longer names count as neither loss nor skip");
ok(!changes(test, `-${" ".repeat(1000)}assert_eq![a, b];`, `+${" ".repeat(1000)}# [ignore]`,
  `-${"assert/* ".repeat(1000)}![true]`, `+${"#/* ".repeat(1000)}[ignore]`).length, "long and unfinished fragments keep the line bound");
ok(!changes("tests/examples.py", "+# [ignore]", "-# assert![true]").length, "other languages keep their own matches");
const odd = "tests/diff --git a/one b/t\\303\\251st.rs";
const [unknown] = weakened([`diff --git "a/${odd}" "b/${odd}"`, "@@ -1 +0,0 @@", "-assert!(false);"].join("\n"));
ok(unknown?.weaker && unknown.file === null && unknown.asserts[0] === "assert!(false);",
  "without a literal name, header text inside a Git-quoted path cannot give an assertion the wrong file");

const { tmp, env, fresh, git, run } = scratchRepositories("rust-guards-"), dir = fresh("project");
const { env: offline, ghData } = ghStandIn(env, tmp, dir);
const put = (file, text) => write(dir, file, text);
const commit = why => { git(dir, "add", "-A"); git(dir, "commit", "-qm", why); };
const script = "scripts/pr-description.mjs", held = "export const CHANGED_SINCE", quoted = "tests/café.rs";
put("core-manifest.md", `Core: ${CORE} at ${"a".repeat(40)}, copied whole under core/\n`);
put("core/roles/builder.md", "Build.");
put("core/floor/security.md", "Keep the floor.");
put(`core/${script}`, held);
fs.copyFileSync(path.join(root, "scripts/weakened.mjs"), path.join(dir, "core/scripts/weakened.mjs"));
put("checks/shape.json", config({ tests: ["tests/"] }));
const before = "#[test] fn value() { assert_eq![1, 1]; }\n", after = "#[test] fn value() {}\n";
for (const file of [quoted, test, "src/lib.rs"]) put(file, before);
const checked = "tests/count.rs", device = "tests/device.rs";
put(checked, `#[test] fn count() { let n = 3; ${loss} }\n`);
put(device, before);
commit("a mixed source and test tree");
const base = git(dir, "rev-parse", "HEAD"), date = "2026-12-01T00:00:00Z";
put("checks/shape.json", config({ tests: ["src/"] }));
put(quoted, after);
put(test, "# [ignore]\n" + before);
put("src/lib.rs", after);
commit("lose a check, ignore another and change the test paths");
fs.writeFileSync(ghData, JSON.stringify({ "/commits": [{ sha: base, commit: { committer: { date } } }],
  "/contents/": { content: Buffer.from(held).toString("base64") } }));
Object.assign(env, offline, { BASE_SHA: base, GITHUB_REPOSITORY: "someone/project", PR_CREATED: date });
const check = line => {
  env.PR_BODY = `## What the owner can try\n\n## Readings taken\n${line}\n`;
  return run(dir, path.join(root, script));
};
const missing = check("");
ok(missing.status === 1 && mended(missing.out, { from: dir }) && missing.out.includes("Tests changed:") &&
  missing.out.includes(`\`${quoted}\` (1 assertion line taken out or changed)`) && missing.out.includes(`\`${test}\` (1 skip added)`),
  "the description check asks for both files, including the one Git quotes", missing.out.slice(-800));
const named = check(`Tests changed: \`${quoted}\` moved to another test, \`${test}\` needs a device.`);
ok(named.status === 0 && named.out.includes("skips a case (2)"), "naming the two configured tests suffices, even with an inline test elsewhere", named.out.slice(-800));
git(dir, "checkout", "-q", "-b", "comments", base);
put(checked, "#[test] fn count() {}\n");
put(device, `${ignore}\n${before}`);
commit("move the count check and defer the device case");
const omitted = check("");
ok(omitted.status === 1 && mended(omitted.out, { from: dir }) && omitted.out.includes(`\`${checked}\` (1 assertion line taken out or changed)`) &&
  omitted.out.includes(`\`${device}\` (1 skip added)`), "both files require an explanation even with comments between tokens", omitted.out.slice(-800));
const reason = `Tests changed: \`${checked}\` moved to a unit test`;
const partial = check(reason);
ok(partial.status === 1 && partial.out.includes(`\`${device}\` (1 skip added)`), "explaining only the lost assertion leaves the ignore outstanding", partial.out.slice(-800));
const explained = check(`${reason}, \`${device}\` needs a device.`);
ok(explained.status === 0 && explained.out.includes("skips a case (2)"), "explaining both files satisfies the description check", explained.out.slice(-800));
done("Rust test changes");
