// Weekly, in the core alone (#2649). A difference warrants inspection. It establishes neither a
// material change nor access. Never forward publisher text or use a location from a response.
import { createHash } from "node:crypto";
import { parseBounded } from "../scripts/guards.mjs";

export const sources = Object.freeze({
  codex: "https://learn.chatgpt.com/docs/changelog/rss.xml",
  models: "https://learn.chatgpt.com/docs/models.md",
  persistent: "https://learn.chatgpt.com/docs/long-running-work.md",
  skydive: "https://learn.chatgpt.com/docs/features/skydive.md",
  claude: "https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md",
  chrome: "https://code.claude.com/docs/en/chrome.md",
  copilot: "https://api.github.com/repos/github/copilot-cli/releases/latest",
  kiro: "https://kiro.dev/changelog/feed.rss",
  antigravity: "https://antigravity.google/docs/changelog.md",
  remote: "https://antigravity.google/docs/remote-agents.md",
});
const headings = { models: "Models", persistent: "Long-running work", skydive: "Skydive",
  chrome: "Use Claude Code with Chrome", claude: "Changelog", antigravity: "Changelog", remote: "Remote Agents" };

// Compare opaque feed items, excluding channel clocks. Never expand markup or follow links.
function content(name, text) {
  if (name === "copilot") {
    const release = parseBounded(text);
    if (typeof release?.tag_name === "string" && release.tag_name.trim() &&
        typeof release.body === "string" && release.body.trim()) return JSON.stringify([release.tag_name, release.body]);
  } else if (name === "codex" || name === "kiro") {
    const first = text.indexOf("<item>");
    // Accept the two publishers' RSS 2.0 profiles only. A changed envelope needs a fresh look.
    const root = text.replace(/^<\?xml version="1\.0" encoding="UTF-8"\?>\s*/u, "").split(">", 1)[0];
    if (/^<rss version="2\.0"(?: xmlns:[a-z]+="[^"<>]+")*$/u.test(root) &&
        first > 0 && text.includes("</item>", first) && text.endsWith("</rss>"))
      return text.slice(first);
  } else {
    const at = text.indexOf("# " + headings[name] + "\n");
    if (at >= 0 && (at === 0 || text[at - 1] === "\n") && text.includes("\n## ", at)) return text.slice(at);
  }
  return null;
}

async function fingerprint(name, get) {
  const response = await get(sources[name], { signal: AbortSignal.timeout(4500), redirect: "error", credentials: "omit" });
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    return null;
  }
  // Bound decoded bytes even if compressed or sent without Content-Length.
  const limit = (name === "codex" ? 8 : name === "claude" || name === "antigravity" ? 3 : 1) * 1024 * 1024;
  const decoder = new TextDecoder("utf8", { fatal: true });
  let bytes = 0, text = "";
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > limit) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  const payload = content(name, (text + decoder.decode()).replaceAll("\r\n", "\n").trim());
  return payload && createHash("sha256").update(payload).digest("hex");
}

export async function readSources(get = fetch) {
  const entries = await Promise.all(Object.keys(sources).map(async name => {
    const digest = await fingerprint(name, get).catch(() => null);
    return digest ? [[name, digest]] : [];
  }));
  return Object.fromEntries(entries.flat());
}
