// Finds the JSON object in a chat reply. Chat apps often wrap JSON in a code
// fence or add a sentence before it; this accepts those and nothing looser.

export type ParseResult =
  | { ok: true; value: unknown }
  | { ok: false; error: string };

function tryParse(text: string): ParseResult {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export function extractJson(reply: string): ParseResult {
  const trimmed = reply.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: "The reply is empty." };
  }

  const whole = tryParse(trimmed);
  if (whole.ok) return whole;

  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fence?.[1]) {
    const fenced = tryParse(fence[1].trim());
    if (fenced.ok) return fenced;
  }

  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) {
    const sliced = tryParse(trimmed.slice(start, end + 1));
    if (sliced.ok) return sliced;
    return {
      ok: false,
      error: `The reply contains something that looks like JSON but does not parse (${sliced.error}). It may have been cut off; ask the model to send the complete JSON again.`,
    };
  }

  return {
    ok: false,
    error:
      "No JSON object found in the reply. Copy the model's whole answer, including the opening { and closing }.",
  };
}
