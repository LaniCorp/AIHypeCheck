import template from "../prompts/check.v2.md?raw";
import { inputHash } from "./hash.ts";
import { libraryEntries, libraryGroups } from "./library.ts";
import type { LibraryGroup } from "./library.ts";
import { count, receiptToMarkdown } from "./markdown.ts";
import { makeReceipt, slugify, toLibraryEntry } from "./pipeline.ts";
import { fillPrompt, rewordPrompt } from "./prompt.ts";
import { rubric } from "./rubric.ts";
import { SOURCE_KINDS } from "./types.ts";
import type { LibraryEntry, Receipt, Tone } from "./types.ts";
import { openScore, topClaims } from "./rank.ts";
import { rate, ratingLine } from "./rating.ts";
import { renderCard } from "./ui/card.ts";
import { copyText, download, h } from "./ui/dom.ts";
import { receiptToPng } from "./ui/png.ts";

const groups = libraryGroups();

// ---------- shared pieces ----------

function field(label: string, control: HTMLElement, hint?: string): HTMLElement {
  return h(
    "label",
    { class: "field" },
    h("span", { class: "field-label" }, label),
    control,
    hint ? h("span", { class: "hint" }, hint) : null,
  );
}

function exportBar(
  receipt: Receipt,
  replyJson: unknown,
  text: string | undefined,
  allowTextChoice: boolean,
): HTMLElement {
  const base = `claim-review-${slugify(receipt.source.title)}`;
  const status = h("span", { class: "hint", role: "status" });
  const includeText = h("input", { type: "checkbox" });

  const png = h("button", { type: "button" }, "PNG");
  png.addEventListener("click", async () => {
    try {
      download(`${base}.png`, await receiptToPng(receipt));
    } catch (e) {
      status.textContent = e instanceof Error ? e.message : String(e);
    }
  });
  const md = h("button", { type: "button" }, "Markdown");
  md.addEventListener("click", () =>
    download(`${base}.md`, new Blob([receiptToMarkdown(receipt)], { type: "text/markdown" })),
  );
  const json = h("button", { type: "button" }, "JSON");
  json.addEventListener("click", () =>
    download(
      `${base}.json`,
      new Blob([JSON.stringify(receipt, null, 2) + "\n"], { type: "application/json" }),
    ),
  );
  const lib = h("button", { type: "button" }, "Library file");
  lib.addEventListener("click", () => {
    const entry = toLibraryEntry(receipt, replyJson, {
      fictional: false,
      ...(includeText.checked && text !== undefined ? { text } : {}),
    });
    download(
      `${entry.id}.json`,
      new Blob([JSON.stringify(entry, null, 2) + "\n"], { type: "application/json" }),
    );
    status.textContent = "Saved. See the README for how to add it to the library.";
  });

  return h(
    "div",
    { class: "exports" },
    h("span", { class: "field-label" }, "Save as"),
    png,
    md,
    json,
    allowTextChoice ? lib : null,
    allowTextChoice
      ? h(
          "label",
          { class: "check" },
          includeText,
          "Include the full text in the library file (only if you wrote it or it is fictional)",
        )
      : null,
    status,
  );
}

// ---------- the checker ----------

interface Checker {
  root: HTMLElement;
  load(g: LibraryGroup): void;
}

function buildChecker(): Checker {
  const text = h("textarea", {
    rows: "10",
    placeholder: "Paste the announcement, press release or earnings text here.",
  });
  const title = h("input", { type: "text", placeholder: "e.g. Quillon Q3 results" });
  const url = h("input", { type: "url", placeholder: "https://…" });
  const publisher = h("input", { type: "text", placeholder: "e.g. Quillon Labs" });
  const product = h("input", { type: "text", placeholder: "e.g. Quillon Assist" });
  const kind = h(
    "select",
    null,
    h("option", { value: "" }, "Not stated"),
    ...SOURCE_KINDS.map((k) => h("option", { value: k }, k)),
  );
  const published = h("input", { type: "date" });
  const match = h("p", { class: "notice", hidden: "" });

  const promptBox = h("textarea", { rows: "8", readonly: "" });
  const copyBtn = h("button", { type: "button", class: "primary" }, "Copy prompt");
  const copyStatus = h("span", { class: "hint", role: "status" });

  const reply = h("textarea", {
    rows: "8",
    placeholder: "Paste the model's whole reply here.",
  });
  const model = h("input", { type: "text", placeholder: "e.g. the model name shown in your chat app" });
  const errors = h("div", { class: "errors", role: "alert", hidden: "" });
  const result = h("div", { class: "result" });

  const step2 = h("section", { class: "step", hidden: "" });
  const step3 = h("section", { class: "step", hidden: "" });

  const buildBtn = h("button", { type: "button", class: "primary" }, "Build prompt");
  const makeBtn = h("button", { type: "button", class: "primary" }, "Make the claim review");

  const showError = (messages: string[]): void => {
    errors.replaceChildren(
      h("p", null, "This reply can't be turned into a claim review yet:"),
      h("ul", null, ...messages.map((m) => h("li", null, m))),
    );
    errors.hidden = false;
  };

  let matchTimer: number | undefined;
  const checkMatch = (): void => {
    window.clearTimeout(matchTimer);
    matchTimer = window.setTimeout(async () => {
      if (text.value.trim().length === 0) {
        match.hidden = true;
        return;
      }
      const sha = await inputHash(text.value);
      const g = groups.find((x) => x.sha256 === sha);
      match.hidden = !g;
      if (g) {
        match.textContent = `This text matches "${g.title}" in the library (${g.runs.length} ${g.runs.length === 1 ? "run" : "runs"}). Your claim review can be compared with those.`;
      }
    }, 300);
  };
  text.addEventListener("input", checkMatch);

  buildBtn.addEventListener("click", () => {
    if (text.value.trim().length === 0) {
      text.focus();
      return;
    }
    promptBox.value = fillPrompt(template, rubric, text.value);
    step2.hidden = false;
    step3.hidden = false;
    copyStatus.textContent = "";
    step2.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  copyBtn.addEventListener("click", async () => {
    const ok = await copyText(promptBox.value, promptBox);
    copyStatus.textContent = ok
      ? "Copied. Paste it into your AI chat."
      : "Selected. Press Ctrl+C (or Cmd+C) to copy.";
  });

  makeBtn.addEventListener("click", async () => {
    errors.hidden = true;
    result.replaceChildren();
    const made = await makeReceipt(text.value, reply.value, {
      publisher: publisher.value,
      product: product.value,
      kind: kind.value,
      publishedAt: published.value,
      title: title.value || "Untitled announcement",
      url: url.value,
      capturedAt: new Date().toISOString().slice(0, 10),
      model: model.value,
      via: "copy-paste",
    });
    if (!made.ok) {
      showError(made.errors);
      return;
    }
    if (made.deniedWords.length > 0) {
      const follow = rewordPrompt(made.deniedWords);
      const btn = h("button", { type: "button" }, "Copy follow-up");
      const st = h("span", { class: "hint", role: "status" });
      btn.addEventListener("click", async () => {
        st.textContent = (await copyText(follow)) ? "Copied." : follow;
      });
      result.append(
        h(
          "div",
          { class: "notice" },
          h(
            "p",
            null,
            `${count(made.receipt.checks.wordingReplaced, "phrase")} in the reply used wording that assigns intent. The review shows a neutral placeholder for each. To get them reworded by the model, send this follow-up in the same chat and paste the new reply above.`,
          ),
          btn,
          st,
        ),
      );
    }
    result.append(
      renderCard(made.receipt),
      exportBar(made.receipt, made.replyJson, text.value, true),
    );
    result.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  step2.append(
    h("h2", null, "2. Copy this into your AI chat"),
    h(
      "p",
      { class: "hint" },
      "Any chat assistant works. Start a new conversation, paste the prompt, and wait for the JSON reply. The prompt already contains your text.",
    ),
    promptBox,
    h("div", { class: "row" }, copyBtn, copyStatus),
  );
  step3.append(
    h("h2", null, "3. Paste the reply back"),
    field("The model's reply", reply),
    field(
      "Which model answered?",
      model,
      "Shown on the review as self-reported. This page can't confirm it.",
    ),
    h("div", { class: "row" }, makeBtn),
    errors,
  );

  const root = h(
    "div",
    { class: "view" },
    h(
      "section",
      { class: "step" },
      h("h2", null, "1. Paste the announcement"),
      field("Text", text),
      match,
      h(
        "div",
        { class: "two" },
        field("Title (optional)", title),
        field("Link to the original (optional)", url),
      ),
      h(
        "div",
        { class: "four" },
        field("Company or publisher", publisher),
        field("Product or subject", product),
        field("Kind of document", kind),
        field("Date published", published),
      ),
      h(
        "p",
        { class: "hint" },
        "These details are printed on the review so a reader can tell whose announcement it is. They are what you type; the page does not check them.",
      ),
      h("div", { class: "row" }, buildBtn),
    ),
    step2,
    step3,
    result,
  );

  return {
    root,
    load(g) {
      text.value = g.text ?? "";
      title.value = g.title;
      url.value = g.url;
      publisher.value = g.publisher;
      product.value = g.product;
      kind.value = g.kind;
      published.value = g.publishedAt;
      reply.value = "";
      result.replaceChildren();
      errors.hidden = true;
      step2.hidden = true;
      step3.hidden = true;
      checkMatch();
    },
  };
}

// ---------- the library ----------

function buildLibrary(
  onRerun: (g: LibraryGroup) => void,
  underChart: HTMLElement[] = [],
): HTMLElement {
  const root = h("div", { class: "view" });
  if (groups.length === 0) {
    root.append(h("p", { class: "hint" }, "The library is empty."));
    return root;
  }
  // Search and filters. Everything is already in the page, so this only
  // hides and shows entries.
  const uniq = (xs: string[]): string[] => [...new Set(xs)].sort((a, b) => a.localeCompare(b));
  const pick = (all: string, values: string[]): HTMLSelectElement =>
    h("select", null, h("option", { value: "" }, all), ...values.map((v) => h("option", { value: v }, v)));
  const search = h("input", { type: "search", placeholder: "Search titles, products and claims" });
  const company = pick("All companies", uniq(groups.map((g) => g.publisher)));
  const model = pick("All models", uniq(libraryEntries.map((e) => e.receipt.stamp.model)));
  const kind = pick("All kinds", uniq(groups.map((g) => g.kind).filter((k) => k.length > 0)));
  const shownCount = h("p", { class: "hint", role: "status" });
  const items: { g: LibraryGroup; block: HTMLElement; haystack: string; open: () => void }[] = [];
  const glance = h("section", { class: "glance" });
  const apply = (): void => {
    const q = search.value.trim().toLowerCase();
    let n = 0;
    for (const it of items) {
      const ok =
        (!company.value || it.g.publisher === company.value) &&
        (!kind.value || it.g.kind === kind.value) &&
        (!model.value || it.g.runs.some((e) => e.receipt.stamp.model === model.value)) &&
        (!q || it.haystack.includes(q));
      it.block.hidden = !ok;
      if (ok) n += 1;
    }
    shownCount.textContent =
      n === items.length ? "" : n === 0 ? "Nothing matches." : `Showing ${n} of ${items.length}.`;
  };
  for (const c of [search, company, model, kind]) c.addEventListener("input", apply);
  root.append(
    glance,
    ...underChart,
    h("h2", { class: "reviews-head" }, "Every review"),
    h(
      "div",
      { class: "filters" },
      field("Search", search),
      field("Company", company),
      field("Model", model),
      field("Kind", kind),
    ),
    shownCount,
  );

  for (const g of groups) {
    const detail = h("div", { class: "result" });
    const buttons: HTMLButtonElement[] = [];

    let open: LibraryEntry | undefined;
    const label = (entry: LibraryEntry, isOpen: boolean): string => {
      const who = entry.receipt.stamp.model.replace(/^Claude\s+/, "");
      return isOpen ? `Hide ${who}'s review` : `See ${who}'s review of the claims`;
    };
    const show = (entry: LibraryEntry, btn: HTMLButtonElement): void => {
      const closing = open === entry;
      open = closing ? undefined : entry;
      buttons.forEach((b, i) => {
        const e = g.runs[i];
        b.classList.toggle("active", b === btn && !closing);
        if (e) b.textContent = label(e, b === btn && !closing);
      });
      if (closing) {
        detail.replaceChildren();
        return;
      }
      detail.replaceChildren(
        renderCard(entry.receipt),
        exportBar(entry.receipt, entry.reply, entry.text, false),
        h(
          "details",
          null,
          h("summary", null, "The model's reply, as received"),
          h("pre", null, JSON.stringify(entry.reply, null, 2)),
        ),
      );
    };

    const block = h(
      "section",
      { class: "step" },
      h(
        "h2",
        null,
        g.title,
        g.reference
          ? h("span", { class: "badge" }, "model example, written by us")
          : g.fictional
            ? h("span", { class: "badge" }, "fictional example")
            : null,
      ),
    );
    block.append(
      h(
        "p",
        { class: "card-from" },
        [
          g.publisher,
          g.product,
          g.kind,
          g.publishedAt ? `published ${g.publishedAt}` : "",
          `${g.paragraphCount} ${g.paragraphCount === 1 ? "paragraph" : "paragraphs"}`,
        ]
          .filter((x) => x.length > 0)
          .join(" · "),
      ),
    );
    const runRow = h("div", { class: "row" });
    const first = g.runs[0];
    if (first) {
      const n = first.receipt.claims.length;
      const open = first.receipt.claims.filter((c) => c.tests.some((t) => t.tone === "absent")).length;
      block.append(
        h(
          "p",
          { class: "teaser" },
          `${count(n, "number")} and comparison${n === 1 ? "" : "s"} checked. ${open} of them ${open === 1 ? "leaves" : "leave"} something a reader needs undefined.`,
        ),
      );
    }
    for (const entry of g.runs) {
      const btn = h("button", { type: "button", class: "primary" }, label(entry, false));
      btn.addEventListener("click", () => show(entry, btn));
      buttons.push(btn);
      runRow.append(btn);
    }

    if (g.url) {
      block.append(
        h(
          "p",
          { class: "hint" },
          "Source: ",
          h("a", { href: g.url, target: "_blank", rel: "noopener noreferrer" }, g.url),
          g.capturedAt ? ` (text captured ${g.capturedAt})` : "",
        ),
      );
    }
    if (g.text !== undefined) {
      const rerun = h("button", { type: "button" }, "Check this text yourself");
      rerun.addEventListener("click", () => onRerun(g));
      block.append(
        h(
          "details",
          null,
          h("summary", null, "The announcement text"),
          h("pre", { class: "wrap" }, g.text),
        ),
        h("div", { class: "row" }, rerun),
      );
    }
    block.append(runRow, detail);
    root.append(block);
    items.push({
      g,
      block,
      open: () => {
        const e = g.runs[0];
        const b = buttons[0];
        if (e && b && open !== e) show(e, b);
        block.scrollIntoView({ behavior: "smooth", block: "start" });
      },
      haystack: [
        g.title,
        g.publisher,
        g.product,
        g.kind,
        ...g.runs.flatMap((e) => [
          e.receipt.stamp.model,
          ...e.receipt.claims.flatMap((c) => [c.quote, c.subject]),
        ]),
      ]
        .join(" | ")
        .toLowerCase(),
    });
  }
  buildGlance(glance, items);
  return root;
}

const GLANCE_TONES: { tone: Tone; label: string }[] = [
  { tone: "stated", label: "defined" },
  { tone: "partial", label: "partly defined" },
  { tone: "absent", label: "not defined" },
  { tone: "unverified", label: "can't tell from the text" },
];

/**
 * One row per real announcement: how its checked numbers split. Sorted with
 * the smallest "not defined" share first.
 */
/** The first question a reader could put to the company about an AI claim. */
function firstQuestion(receipt: Receipt): string {
  for (const { claim } of topClaims(receipt, receipt.claims.length)) {
    if (claim.aboutAi && openScore(claim) > 0 && claim.questions[0]) return claim.questions[0];
  }
  return "";
}

function buildGlance(
  root: HTMLElement,
  items: { g: LibraryGroup; open: () => void }[],
): void {
  const rated = items
    .filter((it) => (!it.g.fictional || it.g.reference) && it.g.runs[0])
    .map((it) => {
      const rating = rate(it.g.runs[0]!.receipt, rubric);
      return { it, rating, counts: rating.counts };
    })
    .sort(
      (a, b) =>
        (b.rating.score ?? -1) - (a.rating.score ?? -1) ||
        a.it.g.title.localeCompare(b.it.g.title),
    );
  const rows = rated.filter((r) => !r.it.g.reference);
  const refs = rated.filter((r) => r.it.g.reference);
  if (rows.length === 0) {
    root.hidden = true;
    return;
  }
  const models = [...new Set(rows.map((r) => r.it.g.runs[0]!.receipt.stamp.model))];
  root.append(
    h("h2", null, "AI Claim Rating"),
    h(
      "p",
      { class: "hint" },
      "0 to 100: how well each announcement defines its own AI numbers. Click a row for the detail.",
    ),
    h(
      "div",
      { class: "tone-legend" },
      ...GLANCE_TONES.map((t) =>
        h("span", { class: "key" }, h("span", { class: `swatch tone-${t.tone}` }), t.label),
      ),
    ),
  );
  const makeRow = (r: (typeof rated)[number]): HTMLElement => {
    const g = r.it.g;
    const score = r.rating.score;
    const bar = h("span", { class: "tone-bar" });
    for (const t of GLANCE_TONES) {
      const n = r.counts[t.tone];
      if (n === 0) continue;
      const seg = h("span", { class: `seg tone-${t.tone}`, title: `${n} ${t.label}` });
      seg.style.flexGrow = String(n);
      bar.append(seg);
    }
    const ask = g.reference ? "" : firstQuestion(g.runs[0]!.receipt);
    const row = h(
      "button",
      {
        type: "button",
        class: g.reference ? "glance-row reference" : "glance-row",
        "aria-label": `${g.publisher}, ${g.product || g.title}: ${ratingLine(r.rating)}. ${GLANCE_TONES.map((t) => `${r.counts[t.tone]} ${t.label}`).join(", ")}.${ask ? ` A question to ask: ${ask}` : ""}`,
      },
      h(
        "span",
        { class: "glance-name" },
        h("strong", null, g.reference ? "Our model example" : g.publisher),
        h("span", { class: "glance-what" }, g.reference ? "Made up, written to pass" : g.product || g.title),
      ),
      bar,
      h(
        "span",
        { class: "glance-score" },
        h("strong", null, score === null ? "–" : String(score)),
        h("span", { class: `chip tone-${r.rating.bandTone}` }, r.rating.band),
      ),
      ask ? h("span", { class: "glance-ask" }, h("span", { class: "label" }, "Ask: "), ask) : null,
    );
    row.addEventListener("click", r.it.open);
    return h("li", null, row);
  };
  if (refs.length > 0) {
    root.append(
      h("p", { class: "glance-label" }, "What a pass looks like"),
      h("ol", { class: "glance-rows" }, ...refs.map(makeRow)),
      h(
        "p",
        { class: "hint" },
        "Made up: a company that does not exist, with every number defined. Same prompt and checks as the rest.",
      ),
      h("p", { class: "glance-label" }, "Recent announcements"),
    );
  }
  root.append(
    h("ol", { class: "glance-rows" }, ...rows.map(makeRow)),
    h(
      "p",
      { class: "hint" },
      `How it is scored: only claims about AI count. Each test on a claim earns 1 point if the answer is defined in the text, half if partly, none if not; tests the text gives no way to answer are left out. A claim's score is the average of its tests, and the rating is the average of the claims. Each row is one document as read by ${models.join(" and ")}, not a verdict on the company, and says nothing about whether the numbers are true. Another model may score the same text a few points differently. The question under each row is one a reader could put to the company; it comes from the claim with the most left undefined.`,
    ),
  );
}

// ---------- the worked example ----------

const FILING_URL =
  "https://www.sec.gov/Archives/edgar/data/1326801/000162828026003942/meta-20251231.htm";

/** One invented claim, shown as announced and as it would read if defined. */
function buildExample(): HTMLElement {
  const name = (i: number): string => rubric.tests[i]?.name ?? "";
  const chip = (verdict: string, tone: "stated" | "absent" | "unverified"): HTMLElement =>
    h("span", { class: `chip tone-${tone}` }, verdict);
  const row = (test: string, before: HTMLElement, after: HTMLElement): HTMLElement =>
    h("tr", null, h("th", { scope: "row" }, test), h("td", null, before), h("td", null, after));
  const table = h(
    "table",
    { class: "example-table" },
    h(
      "thead",
      null,
      h(
        "tr",
        null,
        h("td", null),
        h("th", { scope: "col" }, "As announced"),
        h("th", { scope: "col" }, "As it should be"),
      ),
    ),
    h(
      "tbody",
      null,
      h(
        "tr",
        { class: "example-claim" },
        h("th", { scope: "row" }, "The claim"),
        h("td", null, "\"2.4 billion AI uses per day\""),
        h(
          "td",
          null,
          "\"310 million people chose to use the assistant at least once in the week of March 3. It is off unless the account holder turns it on. Automatic runs on incoming email are not counted. Same definition as last quarter, when it was 240 million.\"",
        ),
      ),
      row(name(0), chip("Unclear", "absent"), chip("Chosen", "stated")),
      row(name(2), chip("Undefined", "absent"), chip("Defined", "stated")),
      row(name(3), chip(rubric.cannotVerify, "unverified"), chip("Same", "stated")),
    ),
  );
  return h(
    "section",
    { class: "example" },
    h("h2", null, "As announced vs. as it should be"),
    h(
      "p",
      { class: "hint" },
      "A big number can come from a feature nobody chose. If an assistant runs on every incoming email whether or not the account holder wants it, \"uses per day\" counts the email, not the interest. Here is one claim written both ways. The company and the numbers are invented.",
    ),
    table,
    h(
      "p",
      { class: "hint" },
      "The second version is not a smaller claim. It is one a reader can check, compare with last quarter and hold the company to.",
    ),
    h(
      "p",
      { class: "hint" },
      "Companies already write numbers this way where a regulator requires it. A real example, from Meta's annual report for 2025, of a user count for its apps (not an AI figure):",
    ),
    h(
      "blockquote",
      { class: "evidence" },
      "\"We define a daily active person as a registered and logged-in user of Facebook, Instagram, Messenger, and/or WhatsApp (collectively, our \"Family\" of products) who visited at least one of these Family products through a mobile device application or using a web or mobile browser on a given day.\"",
    ),
    h(
      "p",
      { class: "hint" },
      "The same report says how far off the count may be: \"we estimate that such margin generally will be approximately 3% of our worldwide DAP.\" ",
      h("a", { href: FILING_URL, target: "_blank", rel: "noopener noreferrer" }, "Source: Meta's 10-K on sec.gov"),
      ".",
    ),
  );
}

/** Under the chart: a high score costs a sentence or two per number. */
function buildEasy(refScore: number | null): HTMLElement {
  return h(
    "div",
    { class: "easy" },
    h(
      "p",
      null,
      h("strong", null, "Scoring high is easy. "),
      `Our example reached ${refScore ?? "a high score"} by adding a sentence or two to each number. Companies already write definitions like these where a regulator requires it, as the Meta example above shows. So why not in the announcement? We can't see anyone's reasons, but the incentives are not hard to list:`,
    ),
    h(
      "ul",
      null,
      h("li", null, "A bigger, looser number makes a better headline."),
      h("li", null, "A defined number can be compared with last quarter and with competitors."),
      h("li", null, "A defined number is a commitment that can later be checked."),
      h("li", null, "No rule requires definitions in a press release, and few others provide them."),
    ),
    h(
      "p",
      null,
      "One fair caveat: writing the definition is easy, measuring is not always. A company may not have a clean count of who chose a feature. Saying so would also be a definition.",
    ),
  );
}

// ---------- page ----------

const REPO_URL = "https://github.com/LaniCorp/AIHypeCheck";

function start(root: HTMLElement): void {
  const tabLib = h("button", { type: "button", class: "tab active" }, `Library (${groups.length})`);
  const tabCheck = h("button", { type: "button", class: "tab" }, "Run your own");

  const real = groups.filter((g) => !g.fictional).length;
  const made = groups.filter((g) => g.fictional && !g.reference).length;
  const refCount = groups.filter((g) => g.reference).length;
  const models = [...new Set(libraryEntries.map((e) => e.receipt.stamp.model.replace(/^Claude\s+/, "")))];
  const intro =
    groups.length === 0
      ? "Paste an AI announcement, run it through your own AI chat, and get a claim review."
      : `We ran ${real} recent AI ${real === 1 ? "announcement" : "announcements"}` +
        (made > 0 ? ` and ${made} made-up ${made === 1 ? "example" : "examples"}` : "") +
        ` through ${models.join(" and ")}, using the prompt this page generates. ` +
        "We look only at AI claims: the numbers and comparisons about AI products, usage, performance and money. " +
        (refCount > 0 ? "We also wrote one announcement ourselves to show what a pass looks like. " : "") +
        "Yes, an AI writes these reviews. That is why code in this page checks every quote against the announcement's text before anything is shown. " +
        "You can run your own with the prompt tool in the other tab. " +
        "We encourage you to do that and share what you get: ";
  const invite =
    groups.length === 0
      ? []
      : [
          h("a", { href: `${REPO_URL}/blob/main/CONTRIBUTING.md`, target: "_blank", rel: "noopener noreferrer" }, "send a pull request"),
          " and your run is added to the library.",
        ];

  const checker = buildChecker();
  const select = (which: "check" | "library"): void => {
    tabCheck.classList.toggle("active", which === "check");
    tabLib.classList.toggle("active", which === "library");
    checker.root.hidden = which !== "check";
    library.hidden = which !== "library";
  };
  const scores = (ref: boolean): number[] =>
    groups
      .filter((g) => (ref ? g.reference : !g.fictional) && g.runs[0])
      .map((g) => rate(g.runs[0]!.receipt, rubric).score)
      .filter((n): n is number => n !== null);
  const topReal = Math.max(-1, ...scores(false));
  const topRef = Math.max(-1, ...scores(true));
  const tease =
    topReal < 0
      ? "Which numbers in an AI announcement are defined, which aren't, and which can't be checked."
      : `Can a reader check the numbers in an AI announcement? We scored ${real} recent ones on how well they define their own. The best reached ${topReal} of 100.` +
        (topRef >= 0 ? ` An example we wrote ourselves reached ${topRef}.` : "");
  const tests = h(
    "details",
    { class: "tests" },
    h("summary", null, `The five tests (rubric v${rubric.version})`),
    h(
      "ol",
      null,
      ...rubric.tests.map((t) =>
        h(
          "li",
          null,
          h("strong", null, t.name),
          ` ${t.question} `,
          h(
            "span",
            { class: "verdicts" },
            [...t.verdicts.map((v) => v.label), rubric.cannotVerify].join(" · "),
          ),
        ),
      ),
    ),
  );
  const library = buildLibrary(
    (g) => {
      checker.load(g);
      select("check");
      window.scrollTo({ top: 0 });
    },
    [
      buildExample(),
      ...(topRef >= 0 ? [buildEasy(topRef)] : []),
      h("h2", { class: "reviews-head" }, "How this was made"),
      h("p", { class: "intro" }, intro, ...invite),
      tests,
    ],
  );
  checker.root.hidden = true;

  tabCheck.addEventListener("click", () => select("check"));
  tabLib.addEventListener("click", () => select("library"));

  root.append(
    h("h1", null, "AI Hype Check"),
    h("p", { class: "lede" }, tease),
    h("nav", { class: "tabs" }, tabLib, tabCheck),
    library,
    checker.root,
  );
}

const app = document.getElementById("app");
if (app) start(app);
