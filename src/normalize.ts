// Text normalization for the quote check and the input hash.
//
// Copying text between a web page, a chat window and this tool changes
// invisible details: curly quotes become straight, line breaks move, a
// non-breaking space turns into a space. None of that changes what was said,
// so both sides are normalized the same way before comparing. Letters, digits
// and punctuation other than quote marks and dashes are left alone, and the
// comparison stays case-sensitive.

export function normalizeText(input: string): string {
  return (
    input
      .normalize("NFKC")
      // single quote marks, apostrophes, primes, backtick
      .replace(/[‘’‚‛′´`]/g, "'")
      // double quote marks, guillemets, double prime
      .replace(/[“”„‟″«»]/g, '"')
      // hyphens and dashes of every width, minus sign
      .replace(/[‐-―−]/g, "-")
      .replace(/…/g, "...")
      // zero-width characters and soft hyphen
      .replace(/[​-‍⁠﻿­]/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** The source text, normalized, with the start of each paragraph recorded. */
export interface SourceIndex {
  text: string;
  /** Offset in `text` where each paragraph begins. */
  starts: number[];
}

/**
 * Normalizes the text paragraph by paragraph. A paragraph is a non-empty
 * line; that matches how announcements paste out of web pages and filings.
 */
export function indexSource(raw: string): SourceIndex {
  const paragraphs = raw
    .split(/\r\n|\r|\n/)
    .map(normalizeText)
    .filter((p) => p.length > 0);
  const starts: number[] = [];
  let offset = 0;
  for (const p of paragraphs) {
    starts.push(offset);
    offset += p.length + 1; // the joining space
  }
  return { text: paragraphs.join(" "), starts };
}

function paragraphAt(index: SourceIndex, offset: number): number {
  let n = 0;
  for (let i = 0; i < index.starts.length; i++) {
    if ((index.starts[i] ?? 0) <= offset) n = i + 1;
    else break;
  }
  return Math.max(n, 1);
}

/**
 * Finds `quote` in the source. Returns the first and last paragraph it sits
 * in (counted from 1), or null when the quote is not in the text.
 */
export function locateQuote(quote: string, index: SourceIndex): [number, number] | null {
  let q = normalizeText(quote);
  if (q.length === 0) return null;
  let at = index.text.indexOf(q);
  if (at === -1) {
    // A model sometimes wraps a quote in its own quote marks. Accept the inside.
    const first = q[0];
    if (q.length > 2 && (first === '"' || first === "'") && q[q.length - 1] === first) {
      q = q.slice(1, -1).trim();
      at = q.length > 0 ? index.text.indexOf(q) : -1;
    }
  }
  if (at === -1) return null;
  return [paragraphAt(index, at), paragraphAt(index, at + q.length - 1)];
}

/**
 * True when `quote` appears in the source text. `normalizedSource` must
 * already be the output of normalizeText.
 */
export function quoteAppears(quote: string, normalizedSource: string): boolean {
  const q = normalizeText(quote);
  if (q.length === 0) return false;
  if (normalizedSource.includes(q)) return true;
  // A model sometimes wraps a quote in its own quote marks. Accept the inside.
  const first = q[0];
  const last = q[q.length - 1];
  if (q.length > 2 && (first === '"' || first === "'") && last === first) {
    const inner = q.slice(1, -1).trim();
    return inner.length > 0 && normalizedSource.includes(inner);
  }
  return false;
}
