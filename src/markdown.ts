import { DOWNGRADE_TEXT, paragraphLabel, sourceLine, toneCounts } from "./verify.ts";
import { rate, ratingLine } from "./rating.ts";
import { rubric } from "./rubric.ts";
import type { Receipt } from "./types.ts";

/** "1 claim", "2 claims". */
export function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

export function summaryLine(receipt: Receipt): string {
  const c = toneCounts(receipt);
  const n = receipt.claims.length;
  return [
    `${n} ${n === 1 ? "claim" : "claims"}`,
    `${c.stated} stated`,
    `${c.partial} partly`,
    `${c.absent} not stated`,
    `${c.unverified} can't verify`,
  ].join(" · ");
}

export function checksLine(receipt: Receipt): string {
  const k = receipt.checks;
  const parts = [
    `${k.quotesChecked - k.quotesNotFound} of ${k.quotesChecked} quotes found in the text`,
  ];
  if (k.verdictsDowngraded > 0) {
    parts.push(`${count(k.verdictsDowngraded, "verdict")} changed to "Can't verify"`);
  }
  if (k.claimsDiscarded > 0) {
    parts.push(`${count(k.claimsDiscarded, "claim")} left out (quote not in the text)`);
  }
  if (k.wordingReplaced > 0) {
    parts.push(`${count(k.wordingReplaced, "phrase")} replaced with neutral wording`);
  }
  return parts.join("; ") + ".";
}

export function receiptToMarkdown(receipt: Receipt): string {
  const s = receipt.stamp;
  const out: string[] = [];
  out.push(`# AI Hype Check: ${receipt.source.title || "Untitled announcement"}`, "");
  out.push(`From: ${sourceLine(receipt)}`, "");
  if (receipt.source.url) out.push(`Source: ${receipt.source.url}`, "");
  out.push(ratingLine(rate(receipt, rubric)), "", summaryLine(receipt), "");

  receipt.claims.forEach((claim, i) => {
    out.push(`## ${i + 1}. "${claim.quote}"`, "");
    out.push(
      [
        claim.subject ? `About: ${claim.subject}` : "",
        claim.aboutAi ? "AI claim" : "",
        `Type: ${claim.type}`,
        claim.unit ? `Unit: ${claim.unit}` : "",
        `Where: ${paragraphLabel(claim.paragraphs)}`,
      ]
        .filter((x) => x.length > 0)
        .join(" · "),
      "",
    );
    for (const t of claim.tests) {
      const note = t.reason
        ? ` (model said "${t.modelVerdict}"; ${DOWNGRADE_TEXT[t.reason]})`
        : "";
      out.push(`- **${t.name}** ${t.verdict}${note}`);
      for (const e of t.evidence) {
        out.push(
          e.found
            ? `  - Quote (${paragraphLabel(e.paragraphs)}): "${e.quote}"`
            : `  - Not found in text: "${e.quote}"`,
        );
      }
      if (t.missing.length > 0) {
        out.push(`  - Not stated: ${t.missing.join("; ")}`);
      }
    }
    if (claim.questions.length > 0) {
      out.push("", "Questions to ask:");
      for (const q of claim.questions) out.push(`- ${q}`);
    }
    out.push("");
  });

  out.push("---", "", `Checks: ${checksLine(receipt)}`, "");
  out.push(
    `Model: ${s.model} (self-reported, via ${s.via}) · Rubric v${s.rubricVersion} · Prompt v${s.promptVersion} · ${s.createdAt}`,
    "",
    `Input SHA-256: \`${s.inputSha256}\``,
    "",
    "Verdicts describe whether a number is defined and checkable in the text, not whether it is true.",
    "",
  );
  return out.join("\n");
}
