// PNG export, drawn by hand on a canvas so the tool needs no screenshot
// library. Layout is one column: each block is measured, wrapped and stacked.
// The image is a summary sized for sharing; Markdown and JSON hold everything.

import { checksLine, summaryLine } from "../markdown.ts";
import { IMAGE_LIMIT, allClaims, topClaims } from "../rank.ts";
import { rate } from "../rating.ts";
import { rubric } from "../rubric.ts";
import { DOWNGRADE_TEXT, paragraphLabel, sourceLine, toneCounts } from "../verify.ts";
import type { Receipt, Tone } from "../types.ts";

const W = 1200;
const PAD = 72;
const INNER = W - PAD * 2;
const SANS = '"Segoe UI", system-ui, -apple-system, Helvetica, Arial, sans-serif';
const MONO = '"Cascadia Mono", ui-monospace, Menlo, Consolas, monospace';

const INK = "#1c1b19";
const MUTED = "#6b6860";
const RULE = "#d8d4c8";
const PAPER = "#fffdf8";

const TONE: Record<Tone, { fg: string; bg: string }> = {
  stated: { fg: "#1d5a3a", bg: "#e2f0e7" },
  partial: { fg: "#735400", bg: "#f6ebc6" },
  absent: { fg: "#8a2f1e", bg: "#f5ddd6" },
  unverified: { fg: "#4a4842", bg: "#e7e4dc" },
};

const TONE_LABEL: Record<Tone, string> = {
  stated: "stated",
  partial: "partly",
  absent: "not stated",
  unverified: "can't verify",
};

type Op =
  | { kind: "text"; text: string; x: number; y: number; font: string; color: string }
  | { kind: "rect"; x: number; y: number; w: number; h: number; color: string; radius: number }
  | { kind: "rule"; y: number; dashed: boolean };

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth || !line) {
        // A single word wider than the line (a hash, a URL) is broken by letters.
        if (!line && ctx.measureText(word).width > maxWidth) {
          let piece = "";
          for (const ch of word) {
            if (ctx.measureText(piece + ch).width > maxWidth) {
              lines.push(piece);
              piece = ch;
            } else piece += ch;
          }
          line = piece;
        } else line = next;
      } else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

export function drawReceipt(receipt: Receipt): HTMLCanvasElement {
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("Canvas is not available in this browser.");
  const ops: Op[] = [];
  let y = PAD;

  const para = (
    text: string,
    font: string,
    color: string,
    lineHeight: number,
    indent = 0,
    gapAfter = 0,
  ): void => {
    measure.font = font;
    for (const line of wrap(measure, text, INNER - indent)) {
      ops.push({ kind: "text", text: line, x: PAD + indent, y, font, color });
      y += lineHeight;
    }
    y += gapAfter;
  };
  const rule = (dashed: boolean, gap = 28): void => {
    y += gap / 2;
    ops.push({ kind: "rule", y, dashed });
    y += gap;
  };

  const s = receipt.stamp;
  para("AI HYPE CHECK · CLAIM REVIEW", `600 22px ${MONO}`, MUTED, 34, 0, 8);
  para(receipt.source.title || "Untitled announcement", `700 46px ${SANS}`, INK, 58, 0, 6);
  para(sourceLine(receipt), `600 22px ${SANS}`, INK, 32, 0, 4);
  if (receipt.source.url) para(receipt.source.url, `22px ${MONO}`, MUTED, 32, 0, 6);
  para(summaryLine(receipt), `600 24px ${MONO}`, INK, 36);
  rule(false);

  if (receipt.claims.length === 0) {
    para("No numeric or comparative claims were listed for this text.", `26px ${SANS}`, MUTED, 38);
  }

  // The rating, large.
  const rating = rate(receipt, rubric);
  para("AI CLAIM RATING", `600 20px ${MONO}`, MUTED, 30, 0, 2);
  {
    const big = rating.score === null ? "–" : String(rating.score);
    const bigFont = `700 96px ${SANS}`;
    measure.font = bigFont;
    const bigW = measure.measureText(big).width;
    ops.push({ kind: "text", text: big, x: PAD, y, font: bigFont, color: INK });
    let x = PAD + bigW + 16;
    if (rating.score !== null) {
      measure.font = `26px ${SANS}`;
      ops.push({ kind: "text", text: "of 100", x, y: y + 58, font: `26px ${SANS}`, color: MUTED });
      x += measure.measureText("of 100").width + 24;
    }
    const chipFont = `600 26px ${MONO}`;
    measure.font = chipFont;
    const chipW = measure.measureText(rating.band).width + 32;
    ops.push({ kind: "rect", x, y: y + 48, w: chipW, h: 44, color: TONE[rating.bandTone].bg, radius: 8 });
    ops.push({ kind: "text", text: rating.band, x: x + 16, y: y + 56, font: chipFont, color: TONE[rating.bandTone].fg });
    y += 116;
  }
  para(
    rating.score === null
      ? "No AI claim in this review could be scored from the text."
      : `How well the announcement defines its AI numbers. From ${rating.scoredClaims} AI ${rating.scoredClaims === 1 ? "claim" : "claims"} of ${rating.totalClaims} listed; ${rating.coverage}% of results could be scored.`,
    `22px ${SANS}`,
    MUTED,
    32,
    0,
    14,
  );

  // The split of all test results, as one bar.
  const counts = toneCounts(receipt);
  const order: Tone[] = ["stated", "partial", "absent", "unverified"];
  const totalTests = order.reduce((n, t) => n + counts[t], 0);
  if (totalTests > 0) {
    const GAP = 4;
    const MIN = 56;
    const present = order.filter((t) => counts[t] > 0);
    const free = INNER - GAP * (present.length - 1) - MIN * present.length;
    let x = PAD;
    for (const t of present) {
      const w = MIN + (free * counts[t]) / totalTests;
      ops.push({ kind: "rect", x, y, w, h: 56, color: TONE[t].bg, radius: 6 });
      const label = String(counts[t]);
      measure.font = `700 26px ${MONO}`;
      ops.push({
        kind: "text",
        text: label,
        x: x + (w - measure.measureText(label).width) / 2,
        y: y + 14,
        font: `700 26px ${MONO}`,
        color: TONE[t].fg,
      });
      x += w + GAP;
    }
    y += 56 + 12;
    para(
      order.map((t) => `${counts[t]} ${TONE_LABEL[t]}`).join("   ·   "),
      `20px ${MONO}`,
      MUTED,
      30,
      0,
      4,
    );
    rule(false);
  }

  // A short image: the claims with the most left open. The full receipt is
  // in the Markdown and JSON exports.
  const total = receipt.claims.length;
  const shown = total > IMAGE_LIMIT ? topClaims(receipt, IMAGE_LIMIT) : allClaims(receipt);
  if (total > IMAGE_LIMIT) {
    para(
      `THE ${IMAGE_LIMIT} CLAIMS WITH THE MOST LEFT OPEN, OF ${total}`,
      `600 20px ${MONO}`,
      MUTED,
      32,
      0,
      10,
    );
  }

  shown.forEach(({ claim, number }, i) => {
    if (i > 0) rule(true);
    para(
      [
        `${String(number).padStart(2, "0")}  ${claim.type.toUpperCase()}`,
        claim.subject,
        paragraphLabel(claim.paragraphs),
      ]
        .filter((x) => x.length > 0)
        .join(" · "),
      `600 20px ${MONO}`,
      MUTED,
      32,
      0,
      4,
    );
    para(`"${claim.quote}"`, `600 32px ${SANS}`, INK, 44, 0, 14);

    for (const t of claim.tests) {
      const chipFont = `600 22px ${MONO}`;
      measure.font = chipFont;
      const chipW = measure.measureText(t.verdict).width + 28;
      ops.push({
        kind: "rect",
        x: W - PAD - chipW,
        y: y - 4,
        w: chipW,
        h: 36,
        color: TONE[t.tone].bg,
        radius: 6,
      });
      ops.push({
        kind: "text",
        text: t.verdict,
        x: W - PAD - chipW + 14,
        y: y + 3,
        font: chipFont,
        color: TONE[t.tone].fg,
      });
      ops.push({ kind: "text", text: t.name, x: PAD, y: y + 2, font: `600 24px ${SANS}`, color: INK });
      y += 44;
      if (t.reason) {
        para(
          `Model said "${t.modelVerdict}"; changed because ${DOWNGRADE_TEXT[t.reason]}.`,
          `italic 21px ${SANS}`,
          MUTED,
          30,
          24,
        );
      }
    }
    const question = claim.questions[0];
    if (question) {
      y += 6;
      para(`Ask:  ${question}`, `24px ${SANS}`, INK, 34, 0, 4);
    }
  });

  if (total > shown.length) {
    rule(true);
    para(
      `+ ${total - shown.length} more ${total - shown.length === 1 ? "claim" : "claims"}, with every quote and its location, in the full review.`,
      `22px ${SANS}`,
      MUTED,
      32,
    );
  }

  rule(false);
  para(`Checked by code: ${checksLine(receipt)}`, `20px ${MONO}`, INK, 30, 0, 6);
  para(
    `Model: ${s.model} (self-reported, via ${s.via}) · rubric v${s.rubricVersion} · prompt v${s.promptVersion}`,
    `20px ${MONO}`,
    MUTED,
    30,
  );
  para(`${s.createdAt} · ${s.tool}`, `20px ${MONO}`, MUTED, 30);
  para(`input sha-256 ${s.inputSha256}`, `20px ${MONO}`, MUTED, 30, 0, 10);
  para(
    "Verdicts describe whether a number is defined and checkable in the text, not whether it is true.",
    `italic 21px ${SANS}`,
    MUTED,
    30,
  );

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = Math.ceil(y + PAD);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser.");
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = "top";
  for (const op of ops) {
    if (op.kind === "text") {
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      ctx.fillText(op.text, op.x, op.y);
    } else if (op.kind === "rect") {
      ctx.fillStyle = op.color;
      ctx.beginPath();
      ctx.roundRect(op.x, op.y, op.w, op.h, op.radius);
      ctx.fill();
    } else {
      ctx.strokeStyle = RULE;
      ctx.lineWidth = 2;
      ctx.setLineDash(op.dashed ? [8, 8] : []);
      ctx.beginPath();
      ctx.moveTo(PAD, op.y);
      ctx.lineTo(W - PAD, op.y);
      ctx.stroke();
    }
  }
  return canvas;
}

export function receiptToPng(receipt: Receipt): Promise<Blob> {
  const canvas = drawReceipt(receipt);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not create the image."))),
      "image/png",
    );
  });
}
