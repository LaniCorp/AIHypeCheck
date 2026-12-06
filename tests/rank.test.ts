import { describe, expect, it } from "vitest";
import { allClaims, openScore, topClaims } from "../src/rank.ts";
import type { Receipt, ReceiptClaim, Tone } from "../src/types.ts";

function claim(quote: string, tones: Tone[]): ReceiptClaim {
  return {
    quote,
    paragraphs: [1, 1],
    type: "adoption",
    unit: "",
    subject: "",
    aboutAi: true,
    questions: [],
    tests: tones.map((tone, i) => ({
      test: i + 1,
      name: `t${i + 1}`,
      verdict: tone,
      tone,
      modelVerdict: tone,
      downgraded: false,
      evidence: [],
      missing: [],
    })),
  };
}

const receipt = {
  claims: [
    claim("a", ["stated"]),
    claim("b", ["absent", "partial"]),
    claim("c", ["unverified"]),
    claim("d", ["absent", "absent"]),
    claim("e", ["partial"]),
  ],
} as unknown as Receipt;

describe("claim order on a long receipt", () => {
  it("scores what is left open", () => {
    expect(receipt.claims.map(openScore)).toEqual([0, 3, 1, 4, 1]);
  });

  it("puts the claims with the most left open first and keeps their numbers", () => {
    expect(topClaims(receipt, 3).map((r) => [r.number, r.claim.quote])).toEqual([
      [4, "d"],
      [2, "b"],
      [3, "c"],
    ]);
  });

  it("breaks ties by the order of the announcement", () => {
    expect(topClaims(receipt, 5).map((r) => r.number)).toEqual([4, 2, 3, 5, 1]);
  });

  it("lists every claim in order when asked for all", () => {
    expect(allClaims(receipt).map((r) => r.number)).toEqual([1, 2, 3, 4, 5]);
  });
});
