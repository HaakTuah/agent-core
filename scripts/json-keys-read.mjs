// Duplicate key and depth checks for JSON source text. The launcher can import this without CLI setup.

// A string literal of valid JSON, as the text it stands for.
function decode(literal) {
  try { return JSON.parse(literal); } catch { return literal; }
}

// The index of the quote that closes the string opening at `at`.
function stringEnd(text, at) {
  let j = at + 1;
  while (text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
  return j;
}

// Scan valid JSON source. Where nesting exceeds the caller's bound, leave the whole source unread.
function scan(text, limit) {
  const found = [], stack = []; // (one { object, keys, key } for each open object or array: whether a key is next)
  let line = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], top = stack[stack.length - 1];
    if (c === "\n") line++;
    else if (c === "{" || c === "[") {
      if (stack.length >= limit) return null;
      stack.push({ object: c === "{", keys: new Map(), key: c === "{" });
    }
    else if (c === "}" || c === "]") stack.pop();
    else if (c === ",") { if (top?.object) top.key = true; }
    else if (c === '"') {
      const end = stringEnd(text, i);
      if (top?.object && top.key) {
        const key = decode(text.slice(i, end + 1)), first = top.keys.get(key);
        if (first === undefined) top.keys.set(key, line); else found.push({ key, first, again: line });
        top.key = false;
      }
      i = end;
    }
  }
  return found;
}

// The keys that stand twice in one object of `text`, with both line numbers. Invalid JSON gives no keys.
export function duplicateKeys(text) {
  try { JSON.parse(text); } catch { return []; }
  return scan(text, Infinity);
}

// Valid JSON with unique keys and at most `limit` nested containers, else null.
export function uniqueJson(text, limit) {
  try {
    const value = JSON.parse(text);
    return scan(text, limit)?.length === 0 ? value : null;
  } catch { return null; }
}
