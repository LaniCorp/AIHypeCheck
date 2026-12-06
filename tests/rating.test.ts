import { describe, expect, it } from "vitest";
import { claimScore, rate, ratingLine } from "../src/rating.ts";
import { rubric } from "../src/rubric.ts";
import { validateReply } from "../src/validate.ts";
import type { Receipt, ReceiptClaim, Tone } from "../src/types.ts";
import { goodReply } from "./fixtures.ts";

function claim(aboutAi: boolean, tones: Tone[]): ReceiptClaim {
  return {
    quote: "q",
    paragraphs: [1, 1],
    type: "adoption",
    unit: "",
    subject: "",
    aboutAi,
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
const receipt = (claims: ReceiptClaim[]): Receipt => ({ claims }) as unknown as Receipt;

describe("AI Claim Rating", () => {
  it("scores a claim as the average of its results, leaving out can't-verify", () => {
    expect(claimScore(claim(true, ["stated", "absent"]), rubric)).toBe(0.5);
    expect(claimScore(claim(true, ["partial", "unverified"]), rubric)).toBe(0.5);
    expect(claimScore(claim(true, ["unverified"]), rubric)).toBeNull();
  });

  it("averages claims, so a claim with many tests does not count more", () => {
    const r = rate(
      receipt([claim(true, ["stated"]), claim(true, ["absent", "absent", "absent", "absent"])]),
      rubric,
    );
    expect(r.score).toBe(50);
    expect(r.band).toBe("Mixed");
  });

  it("counts only claims labelled as about AI", () => {
    const r = rate(
      receipt([claim(true, ["stated"]), claim(false, ["absent"]), claim(false, ["absent"])]),
      rubric,
    );
    expect(r.score).toBe(100);
    expect(r.aiClaims).toBe(1);
    expect(r.totalClaims).toBe(3);
    expect(r.band).toBe("Mostly defined");
  });

  it("reports how much could be scored", () => {
    const r = rate(receipt([claim(true, ["absent", "unverified", "unverified", "partial"])]), rubric);
    expect(r.score).toBe(25);
    expect(r.band).toBe("Mostly undefined");
    expect(r.coverage).toBe(50);
    expect(r.counts).toEqual({ stated: 0, partial: 1, absent: 1, unverified: 2 });
  });

  it("gives no rating when there is nothing to score", () => {
    const none = rate(receipt([claim(false, ["stated"])]), rubric);
    expect(none.score).toBeNull();
    expect(ratingLine(none)).toContain("no claim was labelled as about AI");
    const blank = rate(receipt([claim(true, ["unverified"])]), rubric);
    expect(blank.score).toBeNull();
    expect(ratingLine(blank)).toContain("could be scored");
  });

  it("has bands that cover 0 to 100, highest first", () => {
    const mins = rubric.rating.bands.map((b) => b.min);
    expect(mins).toEqual([...mins].sort((a, b) => b - a));
    expect(mins[mins.length - 1]).toBe(0);
  });

  it("treats a claim with no AI label as not about AI", () => {
    const raw = goodReply() as { claims: Record<string, unknown>[] };
    const v = validateReply(raw);
    expect(v.ok && v.value.claims.map((c) => c.aboutAi)).toEqual([true, false]);
    raw.claims[0]!["about_ai"] = "yes";
    expect(validateReply(raw).ok).toBe(false);
  });
});
