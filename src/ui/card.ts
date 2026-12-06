import { checksLine, summaryLine } from "../markdown.ts";
import { CARD_LIMIT, allClaims, topClaims } from "../rank.ts";
import type { RankedClaim } from "../rank.ts";
import { rate } from "../rating.ts";
import { rubric } from "../rubric.ts";
import { DOWNGRADE_TEXT, paragraphLabel, sourceLine, toneCounts } from "../verify.ts";
import type { Receipt, ReceiptTest, Tone } from "../types.ts";
import { h, safeLink } from "./dom.ts";

function testRow(t: ReceiptTest): HTMLElement {
  const row = h(
    "div",
    { class: "test" },
    h(
      "div",
      { class: "test-head" },
      h("span", { class: "test-name" }, t.name),
      h("span", { class: `chip tone-${t.tone}` }, t.verdict),
    ),
  );
  if (t.reason) {
    row.append(
      h(
        "p",
        { class: "note" },
        `Model said "${t.modelVerdict}"; changed because ${DOWNGRADE_TEXT[t.reason]}.`,
      ),
    );
  }
  for (const e of t.evidence) {
    row.append(
      h(
        "blockquote",
        { class: e.found ? "evidence" : "evidence not-found" },
        e.found ? null : h("span", { class: "flag" }, "Not found in the text: "),
        `"${e.quote}"`,
        e.found ? h("span", { class: "where" }, ` ${paragraphLabel(e.paragraphs)}`) : null,
      ),
    );
  }
  if (t.missing.length > 0) {
    row.append(
      h(
        "p",
        { class: "missing" },
        h("span", { class: "label" }, "Not stated: "),
        t.missing.join("; "),
      ),
    );
  }
  return row;
}

function claimBlock({ claim, number }: RankedClaim): HTMLElement {
  const block = h(
    "section",
    { class: "claim" },
    h(
      "div",
      { class: "claim-head" },
      h("span", { class: "claim-no" }, String(number).padStart(2, "0")),
      h("span", { class: "claim-type" }, claim.type),
      claim.subject ? h("span", { class: "claim-subject" }, claim.subject) : null,
      claim.aboutAi ? h("span", { class: "ai-tag" }, "AI") : null,
      h("span", { class: "where" }, paragraphLabel(claim.paragraphs)),
    ),
    h("p", { class: "claim-quote" }, `"${claim.quote}"`),
  );
  if (claim.tests.length === 0) {
    block.append(h("p", { class: "note" }, "No test applied to this claim."));
  }
  for (const t of claim.tests) block.append(testRow(t));
  if (claim.questions.length > 0) {
    block.append(
      h(
        "div",
        { class: "questions" },
        h("p", { class: "label" }, "Questions to ask"),
        h("ul", null, ...claim.questions.map((q) => h("li", null, q))),
      ),
    );
  }
  return block;
}

const TONE_LABEL: Record<Tone, string> = {
  stated: "stated",
  partial: "partly",
  absent: "not stated",
  unverified: "can't verify",
};
const TONE_ORDER: Tone[] = ["stated", "partial", "absent", "unverified"];

function ratingBlock(receipt: Receipt): HTMLElement {
  const r = rate(receipt, rubric);
  return h(
    "div",
    { class: "rating" },
    h(
      "div",
      { class: "rating-main" },
      h("span", { class: "rating-label" }, "AI CLAIM RATING"),
      h("span", { class: "rating-score" }, r.score === null ? "–" : String(r.score)),
      r.score === null ? null : h("span", { class: "rating-of" }, "of 100"),
      h("span", { class: `chip tone-${r.bandTone}` }, r.band),
    ),
    h(
      "p",
      { class: "rating-note" },
      r.score === null
        ? r.aiClaims === 0
          ? "No claim in this review was labelled as about AI, so there is nothing to rate."
          : "None of the AI claims could be scored from the text alone."
        : `How well the announcement defines its AI numbers. From ${r.scoredClaims} AI ${r.scoredClaims === 1 ? "claim" : "claims"} of ${r.totalClaims} listed; ${r.coverage}% of the test results could be scored from the text.`,
    ),
  );
}

/** One bar for the whole receipt: how the test results split. */
function toneBar(receipt: Receipt): HTMLElement {
  const counts = toneCounts(receipt);
  const total = TONE_ORDER.reduce((n, t) => n + counts[t], 0);
  const bar = h("div", {
    class: "tone-bar",
    role: "img",
    "aria-label": TONE_ORDER.map((t) => `${counts[t]} ${TONE_LABEL[t]}`).join(", "),
  });
  const legend = h("div", { class: "tone-legend" });
  for (const t of TONE_ORDER) {
    if (counts[t] > 0) {
      const seg = h("span", { class: `seg tone-${t}` }, String(counts[t]));
      // Set through the style object, which the page's content policy allows.
      seg.style.flexGrow = String(counts[t]);
      bar.append(seg);
    }
    legend.append(
      h("span", { class: "key" }, h("span", { class: `swatch tone-${t}` }), TONE_LABEL[t]),
    );
  }
  return h("div", { class: "tone-block" }, total > 0 ? bar : null, legend);
}

/** The receipt card. Also the visual reference for the PNG export. */
export function renderCard(receipt: Receipt): HTMLElement {
  const s = receipt.stamp;
  const card = h(
    "article",
    { class: "card" },
    h("p", { class: "card-kicker" }, "AI HYPE CHECK · CLAIM REVIEW"),
    h("h2", { class: "card-title" }, receipt.source.title || "Untitled announcement"),
  );
  card.append(h("p", { class: "card-from" }, sourceLine(receipt)));
  if (receipt.source.url) {
    card.append(h("p", { class: "card-source" }, safeLink(receipt.source.url)));
  }
  card.append(h("p", { class: "card-summary" }, summaryLine(receipt)));

  if (receipt.claims.length === 0) {
    card.append(
      h("p", { class: "note" }, "No numeric or comparative claims were listed for this text."),
    );
  }
  card.append(ratingBlock(receipt), toneBar(receipt));

  const list = h("div", { class: "claims" });
  const total = receipt.claims.length;
  if (total > CARD_LIMIT) {
    const note = h("p", { class: "note shown-note" });
    const toggle = h("button", { type: "button", class: "show-all" });
    let showingAll = false;
    const draw = (): void => {
      const shown = showingAll ? allClaims(receipt) : topClaims(receipt, CARD_LIMIT);
      list.replaceChildren(...shown.map(claimBlock));
      note.textContent = showingAll
        ? `All ${total} claims, in the order of the announcement.`
        : `The ${CARD_LIMIT} claims with the most left undefined, of ${total}.`;
      toggle.textContent = showingAll ? `Show the top ${CARD_LIMIT}` : `Show all ${total} claims`;
    };
    toggle.addEventListener("click", () => {
      showingAll = !showingAll;
      draw();
    });
    draw();
    card.append(h("div", { class: "shown" }, note, toggle), list);
  } else {
    list.append(...allClaims(receipt).map(claimBlock));
    card.append(list);
  }

  card.append(
    h(
      "footer",
      { class: "card-stamp" },
      h("p", null, `Checked by code: ${checksLine(receipt)}`),
      h(
        "p",
        null,
        `Model: ${s.model} (self-reported, via ${s.via}) · rubric v${s.rubricVersion} · prompt v${s.promptVersion}`,
      ),
      h("p", null, `${s.createdAt} · ${s.tool}`),
      h("p", { class: "hash" }, `input sha-256 ${s.inputSha256}`),
      h(
        "p",
        { class: "disclaimer" },
        "Verdicts describe whether a number is defined and checkable in the text, not whether it is true.",
      ),
    ),
  );
  return card;
}
