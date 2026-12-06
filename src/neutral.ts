// The neutral-wording guard. A receipt describes whether a number is defined
// and checkable, never why a company wrote it that way. This checks every
// phrase the model wrote (not the verbatim quotes) against the deny-list in
// the rubric file.

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Builds one matcher from the rubric's deny-list. `word*` matches any ending. */
export function compileDenyList(words: readonly string[]): RegExp {
  const parts = words.map((w) =>
    w.endsWith("*")
      ? `${escapeRegExp(w.slice(0, -1))}[\\p{L}-]*`
      : escapeRegExp(w),
  );
  // Not preceded or followed by a letter, so "lie" does not match "belief".
  return new RegExp(`(?<![\\p{L}])(?:${parts.join("|")})(?![\\p{L}])`, "giu");
}

/** The denied words found in `text`, lowercased, without duplicates. */
export function findDenied(text: string, matcher: RegExp): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(matcher)) found.add(m[0].toLowerCase());
  return [...found];
}
