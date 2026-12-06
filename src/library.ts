// The results library: every JSON file in /library is bundled into the page
// at build time, so viewing it needs no network request.

import type { LibraryEntry } from "./types.ts";

const files = import.meta.glob<LibraryEntry>("../library/*.json", {
  eager: true,
  import: "default",
});

export interface LibraryGroup {
  sha256: string;
  title: string;
  publisher: string;
  product: string;
  kind: string;
  publishedAt: string;
  paragraphCount: number;
  fictional: boolean;
  /** A made-up announcement written to show what a pass looks like. */
  reference: boolean;
  url: string;
  capturedAt: string;
  /** Full text, when a run in the group includes it. */
  text?: string;
  runs: LibraryEntry[];
}

export const libraryEntries: LibraryEntry[] = Object.values(files).filter(
  (e) => e.format === "ai-hype-check-library/1",
);

/** Runs grouped by input text, so one announcement shows all its models. */
export function libraryGroups(entries: LibraryEntry[] = libraryEntries): LibraryGroup[] {
  const groups = new Map<string, LibraryGroup>();
  for (const e of entries) {
    const key = e.receipt.stamp.inputSha256;
    let g = groups.get(key);
    if (!g) {
      g = {
        sha256: key,
        title: e.receipt.source.title,
        publisher: e.receipt.source.publisher,
        product: e.receipt.source.product,
        kind: e.receipt.source.kind,
        publishedAt: e.receipt.source.publishedAt,
        paragraphCount: e.receipt.source.paragraphCount,
        fictional: e.fictional,
        reference: e.reference === true,
        url: e.receipt.source.url,
        capturedAt: e.receipt.source.capturedAt,
        runs: [],
      };
      groups.set(key, g);
    }
    if (e.text !== undefined && g.text === undefined) g.text = e.text;
    g.runs.push(e);
  }
  const list = [...groups.values()];
  for (const g of list) {
    g.runs.sort((a, b) => a.receipt.stamp.model.localeCompare(b.receipt.stamp.model));
  }
  // Real announcements first, newest first; made-up examples last.
  return list.sort(
    (a, b) =>
      Number(a.fictional) - Number(b.fictional) ||
      b.publishedAt.localeCompare(a.publishedAt) ||
      a.title.localeCompare(b.title),
  );
}
