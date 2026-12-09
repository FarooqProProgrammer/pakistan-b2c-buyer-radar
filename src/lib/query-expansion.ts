const INTENT_PHRASES = [
  "looking for",
  "need",
  "chahiye",
  "kahan se milega",
  "price kya hai",
  "recommend",
];

const WANTED_PHRASES = ["wanted", "required", "lena hai"];

export interface ExpandOptions {
  keywords: string[];
  cities: string[];
  competitors?: string[];
  maxQueries?: number;
}

/**
 * Builds query variants per keyword: intent phrasing, city variants, budget
 * hooks, and competitor "alternative" queries. Order is priority order, so
 * callers can slice to a budget.
 */
export function expandSearchTerms({
  keywords,
  cities,
  competitors = [],
  maxQueries = 8,
}: ExpandOptions): string[] {
  const kws = keywords.map((k) => k.trim()).filter(Boolean).slice(0, 4);
  const cts = cities.map((c) => c.trim()).filter(Boolean).slice(0, 3);
  const out: string[] = [];
  const push = (q: string) => {
    const s = q.replace(/\s+/g, " ").trim();
    if (s && !out.includes(s)) out.push(s);
  };

  for (const kw of kws) {
    push(`"${kw}" (${INTENT_PHRASES.slice(0, 4).join(" OR ")})`);
  }
  for (const kw of kws) {
    for (const city of cts.length ? cts : ["Pakistan"]) {
      push(`"${kw}" ${city} (${INTENT_PHRASES.join(" OR ")})`);
    }
  }
  for (const kw of kws) {
    push(`"${kw}" (under OR budget OR around) (k OR lakh OR rs)`);
    push(`"${kw}" (${WANTED_PHRASES.join(" OR ")})`);
  }
  for (const comp of competitors.map((c) => c.trim()).filter(Boolean).slice(0, 3)) {
    push(`"${comp}" (alternative OR "better than" OR "not delivered" OR scam OR complaint)`);
    push(`"${comp}" ka behtar option`);
  }
  return out.slice(0, maxQueries);
}
