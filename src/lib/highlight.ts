export interface TextSegment {
  text: string;
  mark: boolean;
}

const PHRASES = [
  "where (?:can i|to) (?:buy|get|find)",
  "looking (?:for|to buy)",
  "want(?:s|ed)? to buy",
  "i need",
  "need (?:a|an|some)",
  "anyone sell(?:s|ing)?",
  "any recommendations?",
  "recommend(?: me)?",
  "price (?:kya|kia) (?:hai|he)",
  "(?:what(?:'s| is) the )?price\\??",
  "kitne (?:ka|ki|mein)",
  "kahan (?:se )?(?:milega|milegi|milay ga|mile ga)",
  "koi (?:\\w+ ){0,3}(?:batao|bataye|batayen|bata do|hai)",
  "chahiye",
  "chaiye",
  "lena hai",
  "(?:budget|under|around)(?: of| is)? (?:rs\\.?|pkr)? ?\\d[\\d,.]*(?: ?(?:k|lakh|lac))?\\b",
];

const PATTERN = new RegExp(`\\b(?:${PHRASES.join("|")})`, "gi");

/** Split a post into plain and buying-intent segments, for highlighting. */
export function highlightIntent(text: string): TextSegment[] {
  const out: TextSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(PATTERN)) {
    const value = m[0].replace(/\?$/, "");
    if (m.index > last) out.push({ text: text.slice(last, m.index), mark: false });
    out.push({ text: value, mark: true });
    last = m.index + value.length;
  }
  if (last < text.length) out.push({ text: text.slice(last), mark: false });
  return out;
}
