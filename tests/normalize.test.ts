import { describe, expect, it } from "vitest";
import { inputHash } from "../src/hash.ts";
import { normalizeText, quoteAppears } from "../src/normalize.ts";
import { TEXT } from "./fixtures.ts";

const source = normalizeText(TEXT);

describe("quote check", () => {
  it("finds an exact quote", () => {
    expect(quoteAppears("50 million weekly users", source)).toBe(true);
  });

  it("ignores differences in whitespace and line breaks", () => {
    expect(quoteAppears("50 million\n   weekly\tusers", source)).toBe(true);
    expect(quoteAppears("spring. The assistant is turned on", source)).toBe(true);
  });

  it("treats curly and straight quote marks as the same", () => {
    expect(quoteAppears('Lumen 2 is "30% faster" than Lumen 1', source)).toBe(true);
  });

  it("treats dashes of different widths as the same", () => {
    const s = normalizeText("growth of 10–12% year over year");
    expect(quoteAppears("10-12%", s)).toBe(true);
    expect(quoteAppears("10—12%", s)).toBe(true);
  });

  it("treats a non-breaking space as a space", () => {
    expect(quoteAppears("$90 million", source)).toBe(true);
  });

  it("accepts a quote the model wrapped in its own quote marks", () => {
    expect(quoteAppears('"up 4x since spring"', source)).toBe(true);
  });

  it("rejects a changed number", () => {
    expect(quoteAppears("60 million weekly users", source)).toBe(false);
  });

  it("rejects a paraphrase", () => {
    expect(quoteAppears("fifty million people use it weekly", source)).toBe(false);
  });

  it("rejects text stitched together from two places", () => {
    expect(quoteAppears("50 million weekly users cannot be switched off", source)).toBe(false);
  });

  it("rejects a quote that skips words with an ellipsis", () => {
    expect(quoteAppears("turned on ... cannot be switched off", source)).toBe(false);
  });

  it("is case-sensitive", () => {
    expect(quoteAppears("50 MILLION WEEKLY USERS", source)).toBe(false);
  });

  it("rejects an empty quote", () => {
    expect(quoteAppears("", source)).toBe(false);
    expect(quoteAppears("   ", source)).toBe(false);
  });
});

describe("input hash", () => {
  it("is the same for texts that differ only in whitespace and quote style", async () => {
    const a = await inputHash('He said "up 4x"\nsince spring.');
    const b = await inputHash("He said “up 4x”   since spring. ");
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it("changes when a number changes", async () => {
    expect(await inputHash("up 4x")).not.toBe(await inputHash("up 5x"));
  });
});
