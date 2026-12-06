// Turns a model's reply into a receipt. This is the step the model does not
// control: every quote is looked up in the source text, and a verdict that is
// not backed by quotes found there becomes "Can't verify".

import { compileDenyList, findDenied } from "./neutral.ts";
import { indexSource, locateQuote, normalizeText } from "./normalize.ts";
import type {
  DowngradeReason,
  ModelReply,
  ParagraphRange,
  Receipt,
  ReceiptClaim,
  ReceiptEvidence,
  ReceiptTest,
  Rubric,
  Tone,
} from "./types.ts";

export interface ReceiptMeta {
  publisher: string;
  product: string;
  kind: string;
  publishedAt: string;
  title: string;
  url: string;
  capturedAt: string;
  model: string;
  via: string;
  promptVersion: string;
  createdAt: string;
  /** From inputHash(text). Passed in because hashing is asynchronous. */
  inputSha256: string;
  tool: string;
}

export interface BuildResult {
  receipt: Receipt;
  /** Denied words the model used, for the optional follow-up prompt. */
  deniedWords: string[];
}

function sameLabel(a: string, b: string): boolean {
  return (
    normalizeText(a).toLowerCase().replace(/\.$/, "") ===
    normalizeText(b).toLowerCase().replace(/\.$/, "")
  );
}

export function buildReceipt(
  text: string,
  reply: ModelReply,
  rubric: Rubric,
  meta: ReceiptMeta,
): BuildResult {
  const source = indexSource(text);
  const matcher = compileDenyList(rubric.neutral.denyList);
  const denied = new Set<string>();
  const checks = {
    quotesChecked: 0,
    quotesNotFound: 0,
    verdictsDowngraded: 0,
    claimsDiscarded: 0,
    wordingReplaced: 0,
  };

  const check = (quote: string): ParagraphRange | null => {
    checks.quotesChecked += 1;
    const where = locateQuote(quote, source);
    if (!where) checks.quotesNotFound += 1;
    return where;
  };

  const neutralize = (phrase: string, fallback: string): string => {
    const hits = findDenied(phrase, matcher);
    if (hits.length === 0) return phrase.trim();
    hits.forEach((h) => denied.add(h));
    checks.wordingReplaced += 1;
    return fallback;
  };

  const claims: ReceiptClaim[] = [];
  for (const claim of reply.claims) {
    // A claim that is not in the text is not a claim the announcement made.
    const claimAt = check(claim.quote);
    if (!claimAt) {
      checks.claimsDiscarded += 1;
      continue;
    }

    const tests: ReceiptTest[] = [];
    for (const t of claim.tests) {
      const def = rubric.tests.find((d) => d.id === t.test);
      if (!def) continue; // not a test in this rubric

      const evidence = t.evidence.map((quote): ReceiptEvidence => {
        const where = check(quote);
        return where ? { quote, found: true, paragraphs: where } : { quote, found: false };
      });
      const known = def.verdicts.find((v) => sameLabel(v.label, t.verdict));
      const saidCannot = sameLabel(t.verdict, rubric.cannotVerify);

      let verdict = rubric.cannotVerify;
      let tone: Tone = "unverified";
      let reason: DowngradeReason | undefined;

      if (saidCannot) {
        // already the weakest verdict; nothing to downgrade
      } else if (!known) {
        reason = "unknown_verdict";
      } else if (evidence.length === 0) {
        reason = "no_evidence";
      } else if (evidence.some((e) => !e.found)) {
        reason = "quote_not_found";
      } else {
        verdict = known.label;
        tone = known.tone;
      }

      if (reason) checks.verdictsDowngraded += 1;
      const entry: ReceiptTest = {
        test: def.id,
        name: def.name,
        verdict,
        tone,
        modelVerdict: t.verdict,
        downgraded: reason !== undefined,
        evidence,
        missing: t.missing.map((m) =>
          neutralize(m, rubric.neutral.fallbackMissing),
        ),
      };
      if (reason) entry.reason = reason;
      tests.push(entry);
    }

    // The subject is printed only if the text really uses that name.
    const subject = claim.subject.trim();
    claims.push({
      quote: claim.quote.trim(),
      paragraphs: claimAt,
      type: claim.type,
      unit: claim.unit.trim(),
      subject: subject && locateQuote(subject, source) ? subject : "",
      aboutAi: claim.aboutAi,
      tests,
      questions: claim.questions.map((q) =>
        neutralize(q, rubric.neutral.fallbackQuestion),
      ),
    });
  }

  const receipt: Receipt = {
    format: "ai-hype-check/1",
    source: {
      publisher: meta.publisher.trim(),
      product: meta.product.trim(),
      kind: meta.kind.trim(),
      publishedAt: meta.publishedAt.trim(),
      paragraphCount: source.starts.length,
      title: meta.title.trim(),
      url: meta.url.trim(),
      capturedAt: meta.capturedAt.trim(),
      sha256: meta.inputSha256,
      chars: normalizeText(text).length,
    },
    claims,
    checks,
    stamp: {
      model: meta.model.trim() || "not stated",
      modelSelfReported: true,
      via: meta.via,
      rubricVersion: rubric.version,
      promptVersion: meta.promptVersion,
      createdAt: meta.createdAt,
      inputSha256: meta.inputSha256,
      tool: meta.tool,
    },
  };
  return { receipt, deniedWords: [...denied].sort() };
}

export const DOWNGRADE_TEXT: Record<DowngradeReason, string> = {
  no_evidence: "the model gave no quote",
  quote_not_found: "a quote was not found in the text",
  unknown_verdict: "the verdict is not one this test allows",
};

/** "¶ 3" or "¶ 3–4". */
export function paragraphLabel(range: ParagraphRange | undefined): string {
  if (!range) return "";
  return range[0] === range[1] ? `¶ ${range[0]}` : `¶ ${range[0]}–${range[1]}`;
}

/** One line saying who published what, for the top of a receipt. */
export function sourceLine(receipt: Receipt): string {
  const s = receipt.source;
  return [
    s.publisher,
    s.product,
    s.kind,
    s.publishedAt ? `published ${s.publishedAt}` : "",
    s.capturedAt ? `text copied ${s.capturedAt}` : "",
    `${s.paragraphCount} ${s.paragraphCount === 1 ? "paragraph" : "paragraphs"}`,
  ]
    .filter((x) => x.length > 0)
    .join(" · ");
}

/** How many test results fall under each tone, for the summary line. */
export function toneCounts(receipt: Receipt): Record<Tone, number> {
  const counts: Record<Tone, number> = {
    stated: 0,
    partial: 0,
    absent: 0,
    unverified: 0,
  };
  for (const c of receipt.claims) for (const t of c.tests) counts[t.tone] += 1;
  return counts;
}
