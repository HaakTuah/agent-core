// Last line: yes
// Done: Refuse redirects, non-200 responses, invalid UTF-8 and bodies beyond the caller's byte limit.
// For fixed publisher addresses only. Never follow a redirect or forward credentials.
export async function publicText(url, limit, get) {
  const response = await get(url, { signal: AbortSignal.timeout(4500), redirect: "error", credentials: "omit" });
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    return null;
  }
  // Bound decoded bytes even if compressed or sent without Content-Length.
  const decoder = new TextDecoder("utf8", { fatal: true });
  let bytes = 0, text = "";
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > limit) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}
