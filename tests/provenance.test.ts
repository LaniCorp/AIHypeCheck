// Where a quote came from: which paragraph, which product, whose document.

import { describe, expect, it } from "vitest";
import { receiptToMarkdown } from "../src/markdown.ts";
import { indexSource, locateQuote, normalizeText } from "../src/normalize.ts";
import { rubric } from "../src/rubric.ts";
import { validateReply } from "../src/validate.ts";
import { buildReceipt, paragraphLabel, sourceLine } from "../src/verify.ts";
import type { ModelReply } from "../src/types.ts";
import { META, TEXT, goodReply } from "./fixtures.ts";

function reply(mutate?: (r: ModelReply) => void): ModelReply {
  const v = validateReply(goodReply());
  if (!v.ok) throw new Error("fixture is invalid");
  mutate?.(v.value);
  return v.value;
}

describe("paragraph locations", () => {
  const index = indexSource(TEXT);

  it("counts non-empty lines as paragraphs", () => {
    expect(index.starts).toHaveLength(5);
    expect(index.text).toBe(normalizeText(TEXT));
  });

  it("finds the paragraph a quote sits in", () => {
    expect(locateQuote("Brightwell AI ships Lumen 2", index)).toEqual([1, 1]);
    expect(locateQuote("50 million weekly users", index)).toEqual([2, 2]);
    expect(locateQuote("$90 million", index)).toEqual([5, 5]);
  });

  it("reports a range when a quote runs across paragraphs", () => {
    expect(locateQuote("since spring. The assistant is turned on", index)).toEqual([2, 3]);
  });

  it("returns null for a quote that is not in the text", () => {
    expect(locateQuote("60 million weekly users", index)).toBeNull();
    expect(locateQuote("   ", index)).toBeNull();
  });

  it("accepts a quote the model wrapped in quote marks", () => {
    expect(locateQuote('"up 4x since spring"', index)).toEqual([2, 2]);
  });

  it("labels a paragraph or a range", () => {
    expect(paragraphLabel([3, 3])).toBe("¶ 3");
    expect(paragraphLabel([3, 4])).toBe("¶ 3–4");
    expect(paragraphLabel(undefined)).toBe("");
  });
});

describe("receipt provenance", () => {
  it("records where each claim and each found quote is", () => {
    const { receipt } = buildReceipt(TEXT, reply(), rubric, META);
    expect(receipt.source.paragraphCount).toBe(5);
    expect(receipt.claims[0]!.paragraphs).toEqual([2, 2]);
    expect(receipt.claims[0]!.tests[0]!.evidence[0]!.paragraphs).toEqual([3, 3]);
  });

  it("gives no location to a quote that was not found", () => {
    const { receipt } = buildReceipt(
      TEXT,
      reply((r) => {
        r.claims[0]!.tests[0]!.evidence = ["switched on for a few accounts"];
      }),
      rubric,
      META,
    );
    const e = receipt.claims[0]!.tests[0]!.evidence[0]!;
    expect(e.found).toBe(false);
    expect(e.paragraphs).toBeUndefined();
  });

  it("keeps a subject the text names and drops one it does not", () => {
    const kept = buildReceipt(TEXT, reply(), rubric, META).receipt;
    expect(kept.claims[0]!.subject).toBe("Lumen 2");
    expect(kept.claims[1]!.subject).toBe("");

    const dropped = buildReceipt(
      TEXT,
      reply((r) => {
        r.claims[0]!.subject = "Lumen 3 Pro";
      }),
      rubric,
      META,
    ).receipt;
    expect(dropped.claims[0]!.subject).toBe("");
    // The subject is a label, not evidence: it does not change the quote counts.
    expect(dropped.checks).toEqual(kept.checks);
  });

  it("carries the source details onto the receipt and its exports", () => {
    const { receipt } = buildReceipt(TEXT, reply(), rubric, META);
    expect(receipt.source.publisher).toBe("Brightwell AI");
    expect(receipt.source.product).toBe("Lumen 2");
    expect(receipt.source.kind).toBe("Press release");
    expect(sourceLine(receipt)).toBe(
      "Brightwell AI · Lumen 2 · Press release · published 2026-07-15 · 5 paragraphs",
    );
    const md = receiptToMarkdown(receipt);
    expect(md).toContain("From: Brightwell AI · Lumen 2 · Press release");
    expect(md).toContain("About: Lumen 2 · AI claim · Type: adoption");
    expect(md).toContain("AI Claim Rating:");
    expect(md).toContain("Where: ¶ 2");
    expect(md).toContain("Quote (¶ 3):");
  });

  it("accepts a reply with no subject field", () => {
    const raw = goodReply() as { claims: Record<string, unknown>[] };
    delete raw.claims[0]!["subject"];
    const v = validateReply(raw);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.value.claims[0]!.subject).toBe("");
  });
});

describe("neutral wording, ordinary business terms", () => {
  it("does not flag words that only start like a denied word", async () => {
    const { compileDenyList, findDenied } = await import("../src/neutral.ts");
    const m = compileDenyList(rubric.neutral.denyList);
    expect(findDenied("What are the counts for the other hyperscalers?", m)).toEqual([]);
    expect(findDenied("Is the growth figure adjusted for inflation?", m)).toEqual([]);
    expect(findDenied("Is this hype, or an inflated number?", m)).toEqual(["hype", "inflated"]);
  });
});
