// Which claims to show first on a long receipt. The order is computed by
// code from the checked verdicts, so it is the same for everyone and does not
// depend on what a model thinks is important.
//
// A claim scores 2 for each test whose answer is not stated in the text, and
// 1 for each test that is partly stated or could not be verified. Ties keep
// the order the claims appear in the announcement.

import type { Receipt, ReceiptClaim, Tone } from "./types.ts";

export const CARD_LIMIT = 10;
export const IMAGE_LIMIT = 5;

const WEIGHT: Record<Tone, number> = { stated: 0, partial: 1, absent: 2, unverified: 1 };

export function openScore(claim: ReceiptClaim): number {
  return claim.tests.reduce((sum, t) => sum + WEIGHT[t.tone], 0);
}

export interface RankedClaim {
  claim: ReceiptClaim;
  /** The claim's number on the full receipt, counted from 1. */
  number: number;
}

/** Every claim, numbered, in the order of the announcement. */
export function allClaims(receipt: Receipt): RankedClaim[] {
  return receipt.claims.map((claim, i) => ({ claim, number: i + 1 }));
}

/** The `limit` claims with the most left open, highest first. */
export function topClaims(receipt: Receipt, limit: number): RankedClaim[] {
  return allClaims(receipt)
    .map((r) => ({ r, score: openScore(r.claim) }))
    // AI claims first: they are what the rating counts.
    .sort(
      (a, b) =>
        Number(b.r.claim.aboutAi) - Number(a.r.claim.aboutAi) ||
        b.score - a.score ||
        a.r.number - b.r.number,
    )
    .slice(0, limit)
    .map((x) => x.r);
}
