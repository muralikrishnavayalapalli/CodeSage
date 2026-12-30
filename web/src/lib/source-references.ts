const LINES = String.raw`(\d+)(?:\s*[-\u2010-\u2013]\s*L?(\d+))?`;
const REFERENCE = new RegExp(
  String.raw`([\w@./-]+\.(?:tsx?|jsx?|mjs|py|java|json|ya?ml|md|css))[\x60*]*(?::\s*L?|#L|,?\s*\(?lines?\s+)${LINES}`,
  "gi",
);

/** Finds "a.py:12-14" and also "a.py (lines 12-14)", because models write both. */
export function findReferences(answer: string): string[] {
  const found = Array.from(answer.matchAll(REFERENCE), ([, path, first, last]) =>
    `${path}:${first}${last ? `-${last}` : ""}`,
  );
  return [...new Set(found)];
}
