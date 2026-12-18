// #2649. The daily look gets a digest or an unknown, never instructions from a release feed.
import { readSources, sources } from "../core-changes/capability-sources.mjs";

export async function checkSources(ok) {
  const feed = '<rss version="2.0"><channel><item><title>New work</title></item></channel></rss>';
  const samples = {
    codex: feed, kiro: feed, claude: "# Changelog\n\n## 3\n\n- New", antigravity: "# Changelog\n\n## App\n\n- New",
    models: "# Models\n\n## Families", chrome: "# Use Claude Code with Chrome\n\n## Capabilities",
    persistent: "# Long-running work\n\n## Modes", skydive: "# Skydive\n\n## Access",
    copilot: JSON.stringify({ tag_name: "v1", body: "First" }),
  };
  let safe = true;
  const read = overrides => readSources(async (url, options) => {
    const name = Object.keys(sources).find(k => sources[k] === url);
    safe &&= name && url.startsWith("https://") && options.signal instanceof AbortSignal &&
      options.redirect === "error" && options.credentials === "omit" && !options.headers;
    return new Response(({ ...samples, ...overrides })[name]);
  });
  const a = await read({});
  ok(safe && Object.keys(a).length === Object.keys(sources).length && Object.values(a).every(s => /^[a-f0-9]{64}$/.test(s)),
    "each fixed anonymous source supplies only a digest");
  const b = await read({ skydive: samples.skydive + "\nSupported", copilot: '{"tag_name":"v1","body":"First","count":5}',
    kiro: feed.replace("<item>", "<lastBuildDate>today</lastBuildDate><item>") });
  ok(a.skydive !== b.skydive && a.copilot === b.copilot && a.kiro === b.kiro,
    "access wording matters, download counters and feed build dates do not");
  const c = await read({ skydive: "<html>Sign in</html>", models: " ", kiro: feed.slice(0, -10),
    chrome: "# Use Claude Code with Chrome\n" + "x".repeat(1024 * 1024), copilot: "{}", persistent: new Uint8Array([255]) });
  ok(Object.keys(c).sort().join() === "antigravity,claude,codex", "unread, truncated, excessive and invalid inputs leave unrelated evidence intact");
  ok(!Object.keys(await readSources(async () => new Response(feed, { status: 403 }))).length &&
    !Object.keys(await readSources(async () => { throw new Error("unavailable"); })).length,
    "a denied or interrupted read supplies no digest");
}
