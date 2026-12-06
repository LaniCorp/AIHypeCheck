// The whole check in one call: parse the pasted reply, validate its shape,
// verify it against the text, and stamp it.

import { inputHash } from "./hash.ts";
import { extractJson } from "./parse.ts";
import { PROMPT_VERSION, TOOL, rubric } from "./rubric.ts";
import { validateReply } from "./validate.ts";
import { buildReceipt } from "./verify.ts";
import type { LibraryEntry, Receipt } from "./types.ts";

export interface RunInfo {
  publisher?: string;
  product?: string;
  kind?: string;
  publishedAt?: string;
  title: string;
  url: string;
  capturedAt: string;
  model: string;
  via: string;
  /** ISO timestamp; defaults to now. */
  createdAt?: string;
}

export type MakeResult =
  | { ok: true; receipt: Receipt; deniedWords: string[]; replyJson: unknown }
  | { ok: false; errors: string[] };

export async function makeReceipt(
  text: string,
  rawReply: string,
  info: RunInfo,
): Promise<MakeResult> {
  if (text.trim().length === 0) {
    return { ok: false, errors: ["There is no announcement text to check against."] };
  }
  const parsed = extractJson(rawReply);
  if (!parsed.ok) return { ok: false, errors: [parsed.error] };
  const valid = validateReply(parsed.value);
  if (!valid.ok) return { ok: false, errors: valid.errors };

  const { receipt, deniedWords } = buildReceipt(text, valid.value, rubric, {
    publisher: info.publisher ?? "",
    product: info.product ?? "",
    kind: info.kind ?? "",
    publishedAt: info.publishedAt ?? "",
    title: info.title,
    url: info.url,
    capturedAt: info.capturedAt,
    model: info.model,
    via: info.via,
    promptVersion: PROMPT_VERSION,
    createdAt: info.createdAt ?? new Date().toISOString(),
    inputSha256: await inputHash(text),
    tool: TOOL,
  });
  return { ok: true, receipt, deniedWords, replyJson: parsed.value };
}

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "untitled"
  );
}

/**
 * Packages one run as a library file. Pass `text` only for announcements that
 * are fictional or that the contributor wrote; real announcements are stored
 * as link + hash.
 */
export function toLibraryEntry(
  receipt: Receipt,
  replyJson: unknown,
  options: { fictional: boolean; reference?: boolean; text?: string },
): LibraryEntry {
  const entry: LibraryEntry = {
    format: "ai-hype-check-library/1",
    id: `${slugify(receipt.source.title)}--${slugify(receipt.stamp.model)}`,
    fictional: options.fictional,
    reply: replyJson,
    receipt,
  };
  if (options.reference) entry.reference = true;
  if (options.text !== undefined) entry.text = options.text;
  return entry;
}
