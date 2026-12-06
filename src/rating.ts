// The AI Claim Rating: one number for how well an announcement defines its
// AI numbers. Computed by code from the checked verdicts, with the points and
// bands taken from the rubric file so anyone can see and dispute them.

import type { Receipt, ReceiptClaim, Rubric, Tone } from "./types.ts";

export interface Rating {
  /** 0 to 100, or null when no AI claim has a result that can be scored. */
  score: number | null;
  band: string;
  bandTone: Tone;
  /** Claims the model labelled as about AI. */
  aiClaims: number;
  /** Of those, the ones with at least one result that could be scored. */
  scoredClaims: number;
  /** All claims on the receipt. */
  totalClaims: number;
  /** Test results on AI claims, by tone. */
  counts: Record<Tone, number>;
  /** Share of AI test results that could be scored (not "Can't verify"), 0 to 100. */
  coverage: number;
}

/** A claim's score from 0 to 1, or null when every result is "Can't verify". */
export function claimScore(claim: ReceiptClaim, rubric: Rubric): number | null {
  const p = rubric.rating.points;
  let sum = 0;
  let n = 0;
  for (const t of claim.tests) {
    if (t.tone === "unverified") continue;
    sum += p[t.tone];
    n += 1;
  }
  return n === 0 ? null : sum / n;
}

export function rate(receipt: Receipt, rubric: Rubric): Rating {
  const ai = receipt.claims.filter((c) => c.aboutAi);
  const counts: Record<Tone, number> = { stated: 0, partial: 0, absent: 0, unverified: 0 };
  for (const c of ai) for (const t of c.tests) counts[t.tone] += 1;
  const scores = ai.map((c) => claimScore(c, rubric)).filter((s): s is number => s !== null);
  const results = counts.stated + counts.partial + counts.absent + counts.unverified;
  const base = {
    aiClaims: ai.length,
    scoredClaims: scores.length,
    totalClaims: receipt.claims.length,
    counts,
    coverage: results === 0 ? 0 : Math.round(((results - counts.unverified) / results) * 100),
  };
  if (scores.length === 0) {
    return { ...base, score: null, band: "Not rated", bandTone: "unverified" };
  }
  const score = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100);
  const band = rubric.rating.bands.find((b) => score >= b.min);
  return {
    ...base,
    score,
    band: band?.label ?? "Not rated",
    bandTone: band?.tone ?? "unverified",
  };
}

/** "AI Claim Rating 47 of 100 · Mixed", for text exports. */
export function ratingLine(r: Rating): string {
  if (r.score === null) {
    return r.aiClaims === 0
      ? "AI Claim Rating: not rated (no claim was labelled as about AI)"
      : "AI Claim Rating: not rated (no AI claim could be scored from the text)";
  }
  return `AI Claim Rating: ${r.score} of 100 · ${r.band} · from ${r.scoredClaims} AI ${r.scoredClaims === 1 ? "claim" : "claims"} of ${r.totalClaims} listed · ${r.coverage}% of results could be scored`;
}
