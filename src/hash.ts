import { normalizeText } from "./normalize.ts";

/**
 * SHA-256 of the normalized text, as lowercase hex. Hashing the normalized
 * form means two people who copied the same announcement get the same hash
 * even if their line breaks or quote marks differ.
 */
export async function inputHash(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalizeText(text));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
